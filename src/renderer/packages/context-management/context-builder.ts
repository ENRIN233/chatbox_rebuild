import type { CompactionPoint, Message, Session, SessionSettings, SessionThread, Settings } from '@shared/types'
import { cleanToolCalls } from './tool-cleanup'

export interface BuildContextOptions {
  messages: Message[]
  compactionPoints?: CompactionPoint[]
  keepToolCallRounds?: number
  sessionSettings?: SessionSettings
  settings?: Partial<Settings>
}

/**
 * Builds context for AI by finding the latest compaction point, including the summary
 * message at the beginning, and applying tool call cleanup for older messages.
 * Falls back to all messages if no compaction points exist.
 *
 * Note: Messages with `generating: true` are excluded from context as they are incomplete.
 */
export function buildContextForAI(options: BuildContextOptions): Message[] {
  const { messages, compactionPoints, keepToolCallRounds = 2 } = options

  const completedMessages = messages.filter((m) => !m.generating)

  if (completedMessages.length === 0) {
    return []
  }

  const compactedMessages = computeContextAfterCompaction(completedMessages, compactionPoints)
  return cleanToolCalls(compactedMessages, keepToolCallRounds)
}

export function computeContextAfterCompaction(messages: Message[], compactionPoints?: CompactionPoint[]): Message[] {
  const latestCompactionPoint = findLatestCompactionPoint(compactionPoints)

  if (!latestCompactionPoint) {
    return messages
  }

  const boundaryIndex = messages.findIndex((m) => m.id === latestCompactionPoint.boundaryMessageId)
  const summaryMessage = messages.find((m) => m.id === latestCompactionPoint.summaryMessageId)

  if (boundaryIndex === -1) {
    return messages
  }

  const messagesAfterBoundary = messages.slice(boundaryIndex + 1).filter((m) => !m.isSummary)

  let contextMessages: Message[]
  if (summaryMessage) {
    contextMessages = [summaryMessage, ...messagesAfterBoundary]
  } else {
    contextMessages = messagesAfterBoundary
  }

  const systemMessage = messages.find((m) => m.role === 'system')
  if (systemMessage && !contextMessages.some((m) => m.id === systemMessage.id)) {
    contextMessages = [systemMessage, ...contextMessages]
  }

  return contextMessages
}

export function buildContextForSession(
  session: Session,
  options?: {
    threadId?: string
    keepToolCallRounds?: number
    settings?: Partial<Settings>
  }
): Message[] {
  const { threadId, keepToolCallRounds = 2, settings } = options ?? {}

  let contextMessages: Message[]

  if (threadId && session.threads) {
    const thread = session.threads.find((t) => t.id === threadId)
    if (thread) {
      contextMessages = buildContextForThread(thread, { keepToolCallRounds, sessionSettings: session.settings, settings })
    } else {
      contextMessages = buildContextForAI({
        messages: session.messages,
        compactionPoints: session.compactionPoints,
        keepToolCallRounds,
        sessionSettings: session.settings,
        settings,
      })
    }
  } else {
    contextMessages = buildContextForAI({
      messages: session.messages,
      compactionPoints: session.compactionPoints,
      keepToolCallRounds,
      sessionSettings: session.settings,
      settings,
    })
  }

  // Inject chat UI toggle instructions
  const injection = injectChatUIInstructions(session.chatUIState)
  if (injection) {
    contextMessages.unshift({
      id: 'chat-ui-state-injection',
      role: 'system',
      content: injection,
      contentParts: [{ type: 'text', text: injection }],
      timestamp: Date.now(),
    } as Message)
  }

  return contextMessages
}

export function buildContextForThread(
  thread: SessionThread,
  options?: {
    keepToolCallRounds?: number
    sessionSettings?: SessionSettings
    settings?: Partial<Settings>
  }
): Message[] {
  const { keepToolCallRounds = 2, sessionSettings, settings } = options ?? {}

  return buildContextForAI({
    messages: thread.messages,
    compactionPoints: thread.compactionPoints,
    keepToolCallRounds,
    sessionSettings,
    settings,
  })
}

export function getContextMessageIds(session: Session, maxCount?: number): string[] {
  const contextMessages = buildContextForSession(session)
  const ids = contextMessages.map((m) => m.id)

  if (maxCount !== undefined) {
    if (maxCount <= 0) {
      return []
    }
    return ids.slice(-maxCount)
  }

  return ids
}

function findLatestCompactionPoint(compactionPoints?: CompactionPoint[]): CompactionPoint | undefined {
  if (!compactionPoints || compactionPoints.length === 0) {
    return undefined
  }

  return compactionPoints.reduce((latest, current) => {
    return current.createdAt > latest.createdAt ? current : latest
  })
}

/**
 * Generates system instruction text based on active chat UI toggles.
 * Returns null if no toggles are active.
 */
function injectChatUIInstructions(chatUIState?: Record<string, boolean>): string | null {
  if (!chatUIState) return null

  const lines: string[] = []

  if (chatUIState.eavesdropping) {
    lines.push(
      '【系统通知】「偷听心声」已开启。请在回复中穿插NPC的内心独白、隐藏想法和真实感受，' +
      '以明显区别于外部描写的格式呈现。',
    )
  }

  return lines.length > 0 ? lines.join('\n') : null
}
