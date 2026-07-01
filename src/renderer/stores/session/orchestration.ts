import { buildContext } from '@shared/context'
import { buildCharacterContext, estimateCharacterOverhead, CHARACTER_OVERHEAD_SAFETY_MARGIN, getCharacterStore } from '@/character'
import type { CharacterCard } from '@/character'
import { ChatboxAIAPIError, OCRError } from '@shared/models/errors'
import type { ChatStreamOptions, ModelStreamPart } from '@shared/models/types'
import { type Message, type MessageContentParts, ModelProviderEnum } from '@shared/types'
import { getMessageText, sequenceMessages } from '@shared/utils/message'
import type { ToolSet } from 'ai'
import { t } from 'i18next'
import { createModel, createModelDependencies } from '@/adapters'
import { getLogger } from '@/lib/utils'
import * as appleAppStore from '@/packages/apple_app_store'
import { convertToModelMessages, injectModelSystemPrompt } from '@/packages/model-calls/message-utils'
import { estimateTokensFromMessages } from '@/packages/token'
import platform from '@/platform'
import storage from '@/storage'
import { StorageKeyGenerator } from '@/storage/StoreStorage'
import { featureFlags } from '@/utils/feature-flags'
import { SESSION_ATTACHMENT_RAG_LOG_PREFIX } from '../../../shared/session-attachment-rag/logging'
import * as chatStore from '../chatStore'
import { settingsStore } from '../settingsStore'
import { uiStore } from '../uiStore'
import { createAttachmentResolver } from './attachment-resolver'
import { applyLegacyToolFallback } from './legacy-tool-fallback'
import { persistStreamingMessage, updateStreamingCache } from './messages'
import { getOCRModel, ocrImagesInMessages } from './ocr-helper'
import { createInitialState, processStreamChunk } from './stream-chunk-processor'
import { buildToolsForSession } from './tools-builder'
import {
  findTargetMessageIndex,
  getSessionWebBrowsing,
  handleGenerationError,
  initializeTargetMessage,
  trackGenerateEvent,
} from './utils'

const log = getLogger('session-orchestration')

async function refreshSessionAttachmentStatuses(messages: Message[]): Promise<Message[]> {
  if (platform.type !== 'desktop') {
    return messages
  }

  const ids = Array.from(
    new Set(
      messages.flatMap((message) =>
        (message.files ?? [])
          .filter((file) => file.sessionAttachmentId)
          .map((file) => file.sessionAttachmentId as number)
      )
    )
  )

  if (ids.length === 0) {
    return messages
  }

  const controller = platform.getSessionAttachmentRagController()
  const attachments = await controller.getAttachments(ids)
  log.debug(
    `${SESSION_ATTACHMENT_RAG_LOG_PREFIX} Refreshed attachment statuses: count=${attachments.length}, statuses=${attachments
      .map((attachment) => `${attachment.id}:${attachment.indexStatus ?? attachment.status}`)
      .join(',')}`
  )
  const availabilityMap = new Map(attachments.map((attachment) => [attachment.id, attachment.availability]))
  const indexStatusMap = new Map(attachments.map((attachment) => [attachment.id, attachment.indexStatus]))
  const chunkCountMap = new Map(attachments.map((attachment) => [attachment.id, attachment.chunkCount]))
  const totalChunksMap = new Map(attachments.map((attachment) => [attachment.id, attachment.totalChunks]))
  const embeddedChunksMap = new Map(attachments.map((attachment) => [attachment.id, attachment.embeddedChunks]))
  const indexingStageMap = new Map(attachments.map((attachment) => [attachment.id, attachment.indexingStage]))

  return messages.map((message) => {
    if (!message.files?.length) {
      return message
    }

    const files = message.files.map((file) => {
      if (!file.sessionAttachmentId) {
        return file
      }
      return {
        ...file,
        sessionAttachmentAvailability:
          availabilityMap.get(file.sessionAttachmentId) ?? file.sessionAttachmentAvailability,
        sessionAttachmentIndexStatus: indexStatusMap.get(file.sessionAttachmentId) ?? file.sessionAttachmentIndexStatus,
        sessionAttachmentStatus: indexStatusMap.get(file.sessionAttachmentId) ?? file.sessionAttachmentStatus,
        sessionAttachmentChunkCount: chunkCountMap.get(file.sessionAttachmentId) ?? file.sessionAttachmentChunkCount,
        sessionAttachmentTotalChunks: totalChunksMap.get(file.sessionAttachmentId) ?? file.sessionAttachmentTotalChunks,
        sessionAttachmentEmbeddedChunks:
          embeddedChunksMap.get(file.sessionAttachmentId) ?? file.sessionAttachmentEmbeddedChunks,
        sessionAttachmentIndexingStage:
          indexingStageMap.get(file.sessionAttachmentId) ?? file.sessionAttachmentIndexingStage,
      }
    })

    return { ...message, files }
  })
}

export async function orchestrateGeneration(
  sessionId: string,
  targetMsg: Message,
  options?: { operationType?: 'send_message' | 'regenerate' }
) {
  const session = await chatStore.getSession(sessionId)
  const settings = await chatStore.getSessionSettings(sessionId)
  const globalSettings = settingsStore.getState().getSettings()
  const configs = await platform.getConfig()

  if (!session || !settings) {
    return
  }

  trackGenerateEvent(sessionId, settings, globalSettings, session.type, options)

  const startTime = Date.now()
  let firstTokenLatency: number | undefined
  const persistInterval = 2000
  let lastPersistTimestamp = Date.now()

  targetMsg = await initializeTargetMessage(targetMsg, settings, globalSettings, session.type)

  await persistStreamingMessage(sessionId, targetMsg)

  const found = findTargetMessageIndex(session, targetMsg.id)
  if (!found) return
  const { messages, index: targetMsgIx } = found

  const controller = new AbortController()

  try {
    const dependencies = await createModelDependencies()
    const model = await createModel(settings, dependencies)
    const sessionKnowledgeBaseMap = uiStore.getState().sessionKnowledgeBaseMap
    const knowledgeBase = sessionKnowledgeBaseMap[sessionId]
    const webBrowsing = getSessionWebBrowsing(sessionId, settings.provider)

    const attachmentResolver = createAttachmentResolver()
    const messagesForPrompt = await refreshSessionAttachmentStatuses(messages.slice(0, targetMsgIx))
    let promptMsgs = await buildContext(messagesForPrompt, {
      attachmentResolver,
      compactionPoints: session.compactionPoints,
      modelSupportToolUseForFile: model.isSupportToolUse('read-file'),
      maxContextMessageCount: settings.maxContextMessageCount,
    })

    // ── Character context injection (Phase 0) ──
    let characterData: CharacterCard | undefined
    if (session.characterId) {
      try {
        const char = await getCharacterStore().get(session.characterId)
        if (char) {
          characterData = char
          const overheadTokens = estimateCharacterOverhead(char)
          const DEFAULT_CONTEXT_WINDOW = 128_000
          const maxOutput = settings.maxTokens ?? 4096
          const historyBudget = Math.max(
            1000,
            DEFAULT_CONTEXT_WINDOW - maxOutput - overheadTokens - CHARACTER_OVERHEAD_SAFETY_MARGIN,
          )
          const estimatedMessageCount = Math.max(1, Math.floor(historyBudget / 500))
          if (estimatedMessageCount < messagesForPrompt.length) {
            promptMsgs = await buildContext(messagesForPrompt, {
              attachmentResolver,
              compactionPoints: session.compactionPoints,
              modelSupportToolUseForFile: model.isSupportToolUse('read-file'),
              maxContextMessageCount: estimatedMessageCount,
            })
          }
        }
      } catch (err) {
        console.warn('[Character] Failed to load character context:', err)
      }
    }

    // ── Build 6-layer character context ──
    if (characterData) {
      promptMsgs = buildCharacterContext(promptMsgs, characterData, {
        userName: 'User',
      })
    }

    // ── Stage 1: World Info Injection (Phase 3B) ──
    if ((session as any).worldBookId && characterData) {
      try {
        const { getWorldBookStore, matchWorldEntries, injectWorldInfo, DEFAULT_WORLD_BOOK_SETTINGS } = await import(
          '@/character/world-book'
        )
        const worldBook = await getWorldBookStore().get((session as any).worldBookId)
        if (worldBook) {
          const entries = Object.values(worldBook.entries || {})
          const activated = matchWorldEntries(entries, {
            messages: messagesForPrompt.map((m) => getMessageText(m)).join('\n'),
            charName: characterData.name,
            extraSources: [characterData.description, characterData.personality, characterData.scenario].filter(Boolean),
            generationType: 'normal',
          })
          promptMsgs = injectWorldInfo(promptMsgs, activated, characterData.name, 'User')
        }
      } catch (err) {
        console.warn('[WorldBook] Failed to inject:', err)
      }
    }

    // Inject chat UI toggle instructions (e.g. eavesdropping) into context
    // (runs after world info to ensure before_char_defs inserts are ahead of it)
    if ((session as any).chatUIState && Object.keys((session as any).chatUIState).length > 0) {
      const injectionLines: string[] = []
      if ((session as any).chatUIState.eavesdropping) {
        injectionLines.push(
          '【系统通知】「偷听心声」已开启。请在回复中穿插NPC的内心独白、隐藏想法和真实感受，' +
          '以明显区别于外部描写的格式呈现。',
        )
      }
      if (injectionLines.length > 0) {
        const injectionText = injectionLines.join('\n')
        promptMsgs.unshift({
          id: `chat-ui-injection-${Date.now()}`,
          role: 'system',
          contentParts: [{ type: 'text', text: injectionText }],
          timestamp: Date.now(),
        } as Message)
      }
    }

    // ── Stage 2: Preset Formatting (Phase 3C) ──
    if ((session as any).presetId && characterData) {
      try {
        const { getPresetStore, assemblePresetMessages } = await import('@/character/presets')
        const preset = await getPresetStore().get((session as any).presetId)
        if (preset) {
          promptMsgs = assemblePresetMessages(preset, {
            char: characterData,
            userName: 'User',
            messages: promptMsgs,
          })
        }
      } catch (err) {
        console.warn('[Preset] Failed to apply preset:', err)
      }
    }

    // ── Stage 3: Script Execution (Phase 3A) ──
    if (session.characterId) {
      try {
        const { getScriptStore, executeScriptTrees } = await import('@/character')
        const globalTrees = await getScriptStore().list('global')
        const cardTrees = ((characterData?.extensions as any)?.script_trees as any[]) || []
        const allTrees = [...globalTrees, ...cardTrees]
        if (allTrees.length > 0) {
          const scriptContainer = document.getElementById('script-container')
          if (scriptContainer) {
            executeScriptTrees(allTrees, {
              session: { id: session.id, characterId: session.characterId, messages: promptMsgs as any },
              container: scriptContainer,
            } as any)
          }
        }
      } catch (err) {
        console.warn('[ScriptEngine] Failed to execute scripts:', err)
      }
    }

    const infoParts: MessageContentParts = []

    if (
      !model.isSupportVision() &&
      promptMsgs.some((m) => m.contentParts.some((c) => c.type === 'image' && !c.ocrResult))
    ) {
      const ocrResult = getOCRModel(globalSettings, configs, dependencies)
      if (!ocrResult) {
        throw ChatboxAIAPIError.fromCodeName('model_not_support_image_2', 'model_not_support_image_2')
      }
      try {
        await ocrImagesInMessages(promptMsgs, ocrResult.model)
      } catch (err) {
        throw new OCRError(ocrResult.providerName, err instanceof Error ? err : new Error(`${err}`))
      }
      infoParts.push({
        type: 'info',
        text: t('Current model {{modelName}} does not support image input, using OCR to process images', {
          modelName: model.modelId,
        }),
      })
    }

    const { promptMsgs: updatedMsgs, fallbackToolCallPart } = await applyLegacyToolFallback({
      model,
      promptMsgs,
      knowledgeBase,
      webBrowsing,
      signal: controller.signal,
    })
    promptMsgs = updatedMsgs

    const { tools, instructions } = await buildToolsForSession(model, {
      webBrowsing,
      knowledgeBase,
      messages: promptMsgs,
    })

    // ── Stage 6: ST Macro Resolution (Phase 3D) ──
    if (session.characterId) {
      try {
        const { resolveSTMacrosInMessages, getSTVariableStore } = await import(
          '@/character/st-variables'
        )
        const globalVars = await getSTVariableStore().getAllGlobal()
        const lastUserMsg = messagesForPrompt
          .slice()
          .reverse()
          .find((m) => m.role === 'user')
        promptMsgs = await resolveSTMacrosInMessages(promptMsgs, {
          globalVars,
          chatVars: (session as any).stChatVars ?? {},
          userInput: lastUserMsg ? getMessageText(lastUserMsg) : undefined,
          charName: characterData?.name,
          userName: 'User',
          chatHistory: messagesForPrompt
            .map((m) => `${m.role}: ${getMessageText(m)}`)
            .join('\n'),
        })
      } catch (err) {
        console.warn('[STMacros] Failed to resolve:', err)
      }
    }

    // ── Stage 7: Cache Breakpoints (Phase 1) ──
    if (session.characterId && characterData) {
      try {
        const { addCacheBreakpoints } = await import('@shared/models/cache-breakpoints')
        promptMsgs = addCacheBreakpoints(promptMsgs as any, {
          cachingDepth: 4,
          provider: settings.provider || '',
        }) as unknown as Message[]
      } catch (err) {
        console.warn('[Cache] Failed to add breakpoints:', err)
      }
    }

    let injectedMessages = injectModelSystemPrompt(
      model.modelId,
      promptMsgs,
      instructions,
      model.isSupportSystemMessage() ? 'system' : 'user'
    )

    if (!model.isSupportSystemMessage()) {
      injectedMessages = injectedMessages.map((m) => ({ ...m, role: m.role === 'system' ? 'user' : m.role }))
    }

    injectedMessages = sequenceMessages(injectedMessages)

    const coreMessages = await convertToModelMessages(injectedMessages, {
      modelSupportVision: model.isSupportVision(),
      preserveReasoning: settings.provider === ModelProviderEnum.DeepSeek,
    })

    targetMsg = {
      ...targetMsg,
      cancel: () => controller.abort(),
    }
    updateStreamingCache(sessionId, targetMsg)

    const chatOptions: ChatStreamOptions = {
      sessionId: session.id,
      signal: controller.signal,
      providerOptions: settings.providerOptions,
    }

    if (Object.keys(tools).length > 0) {
      chatOptions.tools = tools as ToolSet
    }

    const stream = model.chatStream(coreMessages, chatOptions) as AsyncGenerator<ModelStreamPart<ToolSet>>

    let processorState = createInitialState(fallbackToolCallPart ? [fallbackToolCallPart] : undefined)

    const streamCallbacks = {
      onFileReceived: async (mediaType: string, base64: string) => {
        const storageKey = StorageKeyGenerator.picture(`${session.id}:${targetMsg.id}`)
        await storage.setBlob(storageKey, `data:${mediaType};base64,${base64}`)
        return storageKey
      },
    }

    for await (const chunk of stream) {
      const result = await processStreamChunk(chunk, processorState, streamCallbacks)
      processorState = result.state

      if (result.skipUpdate) {
        if (result.statusChunk && result.statusChunk.type === 'status') {
          targetMsg = {
            ...targetMsg,
            status: result.statusChunk.status ? [result.statusChunk.status] : [],
          }
          updateStreamingCache(sessionId, targetMsg)
        }
        continue
      }

      const nextMsg: Message = {
        ...targetMsg,
        contentParts: [...infoParts, ...processorState.contentParts],
      }

      const textLength = getMessageText(nextMsg, true, true).length
      if (!firstTokenLatency && textLength > 0) {
        firstTokenLatency = Date.now() - startTime
      }

      targetMsg = {
        ...nextMsg,
        status: textLength > 0 ? [] : nextMsg.status,
        firstTokenLatency,
      }

      const shouldPersist = Date.now() - lastPersistTimestamp >= persistInterval
      if (shouldPersist) {
        void persistStreamingMessage(sessionId, targetMsg)
      } else {
        updateStreamingCache(sessionId, targetMsg)
      }
      if (shouldPersist) {
        lastPersistTimestamp = Date.now()
      }
    }

    for (const part of processorState.contentParts) {
      if (part.type === 'reasoning' && part.startTime && !part.duration) {
        part.duration = Date.now() - part.startTime
      }
    }

    targetMsg = {
      ...targetMsg,
      generating: false,
      cancel: undefined,
      contentParts: [...infoParts, ...processorState.contentParts],
      tokensUsed: targetMsg.tokensUsed ?? estimateTokensFromMessages([...promptMsgs, targetMsg]),
      status: [],
      finishReason: processorState.finishReason,
      usage: processorState.usage,
    }

    await persistStreamingMessage(sessionId, targetMsg, { refreshCounting: true })
    appleAppStore.tickAfterMessageGenerated()
  } catch (err: unknown) {
    if (controller.signal.aborted) {
      targetMsg = {
        ...targetMsg,
        generating: false,
        cancel: undefined,
        status: [],
      }
      await persistStreamingMessage(sessionId, targetMsg, { refreshCounting: true })
      return
    }

    targetMsg = handleGenerationError(err, targetMsg, settings)
    await persistStreamingMessage(sessionId, targetMsg, { refreshCounting: true })
  }
}
