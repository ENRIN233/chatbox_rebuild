import type { Message } from '@shared/types'
import type { PresetData, PresetPrompt } from './types'
import type { CharacterCard } from '../types'
import { replacePresetMacros, type MacroReplacementContext } from './macro-replacer'

export interface AssemblerContext {
  char: CharacterCard
  userName: string
  messages: Message[]
  worldInfoBefore?: string
  worldInfoAfter?: string
  modelName?: string
}

/**
 * Assembles the final Chat Completion messages array from a SillyTavern preset.
 * Pure function — takes preset + context, returns Message[] ready for LLM.
 *
 * Output order (first in array = first in LLM context):
 *   System: Main Prompt
 *   System: World Info Before (via {0} format template)
 *   System: Character Definition (description + personality + scenario)
 *   System: World Info After
 *   System: Auxiliary Prompt
 *   System: Dialogue Examples (mes_example)
 *   [Custom relative-position prompts, sorted by order ASC]
 *   [Chat history with in-chat prompts injected at depth]
 *   System: Post-History Instructions (highest priority)
 */
export function assemblePresetMessages(
  preset: PresetData,
  ctx: AssemblerContext,
): Message[] {
  const result: Message[] = []
  const now = Date.now()
  let idCounter = 0
  const genId = () => `preset-${now}-${++idCounter}`

  const macroCtx: MacroReplacementContext = {
    char: ctx.char,
    userName: ctx.userName,
    modelName: ctx.modelName,
    worldInfoBefore: ctx.worldInfoBefore,
    worldInfoAfter: ctx.worldInfoAfter,
  }

  function systemMsg(text: string): Message {
    return {
      id: genId(),
      role: 'system',
      contentParts: [{ type: 'text', text }],
      timestamp: now,
    }
  }

  // 1. Main Prompt (system prompt)
  if (preset.main_prompt) {
    result.push(systemMsg(replacePresetMacros(preset.main_prompt, macroCtx)))
  }

  // 2. World Info Before (with {0} format template for wrapping)
  if (ctx.worldInfoBefore) {
    const template = preset.format_templates?.world_info || ''
    const wiText = template
      ? template.replace(/\{0\}/g, ctx.worldInfoBefore)
      : ctx.worldInfoBefore
    result.push(systemMsg(wiText))
  }

  // 3. Character Definition (description + personality + scenario)
  const defParts: string[] = []
  if (ctx.char.description) {
    defParts.push(`[Character]\n${ctx.char.description}`)
  }
  if (ctx.char.personality) {
    defParts.push(`[Personality]\n${ctx.char.personality}`)
  }
  if (ctx.char.scenario) {
    defParts.push(`[Scenario]\n${ctx.char.scenario}`)
  }
  if (defParts.length > 0) {
    result.push(systemMsg(defParts.join('\n\n')))
  }

  // 4. World Info After
  if (ctx.worldInfoAfter) {
    const template = preset.format_templates?.world_info || ''
    const wiText = template
      ? template.replace(/\{0\}/g, ctx.worldInfoAfter)
      : ctx.worldInfoAfter
    result.push(systemMsg(wiText))
  }

  // 5. Auxiliary Prompt
  if (preset.auxiliary_prompt) {
    result.push(systemMsg(replacePresetMacros(preset.auxiliary_prompt, macroCtx)))
  }

  // 6. Dialogue Examples
  if (ctx.char.mes_example) {
    result.push(
      systemMsg(
        `[Dialogue Examples]\n${replacePresetMacros(ctx.char.mes_example, macroCtx)}`,
      ),
    )
  }

  // 7. Custom relative-position prompts (sorted by order ASC)
  const allPrompts = preset.prompts || []
  const relativePrompts = allPrompts
    .filter((p: PresetPrompt) => p.enabled && p.position === 'relative' && !p.marker)
    .sort((a, b) => a.order - b.order)
  for (const p of relativePrompts) {
    const processed = replacePresetMacros(p.content, macroCtx)
    result.push({
      id: genId(),
      role: p.role,
      contentParts: [{ type: 'text', text: processed }],
      timestamp: now,
    })
  }

  // 8. Inject in-chat prompts at depth, then append chat history
  const inChatPrompts = allPrompts
    .filter((p: PresetPrompt) => p.enabled && p.position === 'in_chat' && !p.marker)
    .sort((a, b) => a.order - b.order)

  const historyMessages = [...ctx.messages]
  for (const p of inChatPrompts) {
    const processed = replacePresetMacros(p.content, macroCtx)
    const depth = p.depth || 0
    const insertIdx = Math.max(0, historyMessages.length - depth)
    historyMessages.splice(insertIdx, 0, {
      id: genId(),
      role: p.role,
      contentParts: [{ type: 'text', text: processed }],
      timestamp: now,
    })
  }
  result.push(...historyMessages)

  // 9. New Chat Marker (optional)
  if (preset.new_chat_marker) {
    result.push(systemMsg(replacePresetMacros(preset.new_chat_marker, macroCtx)))
  }

  // 10. Post-History Instructions (highest priority, last)
  if (preset.post_history_instructions) {
    result.push(
      systemMsg(
        replacePresetMacros(preset.post_history_instructions, macroCtx),
      ),
    )
  }

  return result
}