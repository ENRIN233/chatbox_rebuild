import type { CharacterCard } from './types'
import type { Message } from '@shared/types'
import { replaceMacros } from './macros'

export interface CharacterContextOptions {
  userName?: string
  isNewConversation?: boolean
}

/**
 * Build the 6-layer context for a character-bound session.
 *
 * Layer structure:
 *   1. System Prompt        — character.system_prompt
 *   2. World Info Top       — RESERVED (Phase 1)
 *   3. Character Definition — description + personality + scenario
 *   3b. Dialogue Examples   — mes_example (macro-replaced)
 *   4. Lorebooks Depth      — RESERVED (Phase 1)
 *   5. Chat History         — passthrough of buildContext() output
 *   6. Author's Note        — post_history_instructions before last user
 *   Greeting                — first_mes as assistant msg (new conv only)
 */
export function buildCharacterContext(
  messages: Message[],
  character: CharacterCard,
  options: CharacterContextOptions = {},
): Message[] {
  const userName = options.userName || 'User'
  const now = Date.now()
  let idCounter = 0
  const genId = () => `char-ctx-${now}-${++idCounter}`

  let result: Message[] = []

  // Layer 1: System Prompt
  if (character.system_prompt) {
    result.push(ctxMsg('system', character.system_prompt, genId(), now))
  }

  // Layer 3: Character Definition
  result.push(ctxMsg('system', buildCharacterDef(character), genId(), now))

  // Layer 3b: Dialogue Examples
  if (character.mes_example) {
    result.push(ctxMsg(
      'system',
      `[对话示例]\n${replaceMacros(character.mes_example, character.name, userName)}`,
      genId(), now,
    ))
  }

  // Layer 5: Chat History (passthrough)
  result.push(...messages)

  // Layer 6: Author's Note (before last user message)
  if (character.post_history_instructions) {
    result = injectAuthorNote(result, replaceMacros(character.post_history_instructions, character.name, userName))
  }

  // Greeting (only for new conversation; skipped if greeting was pre-seeded via the greeting picker)
  if (character.first_mes) {
    result = injectFirstMessage(result, character.first_mes, character.name, userName)
  }

  return result
}

function ctxMsg(role: 'system' | 'assistant' | 'user', text: string, id: string, ts: number): Message {
  return { id, role, contentParts: [{ type: 'text', text }], timestamp: ts } as Message
}

/**
 * Build the character definition block (Layer 3).
 */
export function buildCharacterDef(character: CharacterCard): string {
  const parts: string[] = [`你扮演 ${character.name}。\n`]
  if (character.description) parts.push(`[角色设定]\n${character.description}`)
  if (character.personality) parts.push(`[性格特点]\n${character.personality}`)
  if (character.scenario) parts.push(`[当前场景]\n${character.scenario}`)
  return parts.join('\n\n')
}

/**
 * Inject Author's Note (Layer 6) right before the last user message.
 */
export function injectAuthorNote(messages: Message[], note: string): Message[] {
  if (!note) return messages
  const lastUserIdx = findLastIndex(messages, (m) => m.role === 'user')
  if (lastUserIdx === -1) return messages
  const noteMsg: Message = {
    id: `author-note-${Date.now()}`,
    role: 'system',
    contentParts: [{ type: 'text', text: `[作者注释]\n${note}` }],
    timestamp: Date.now(),
  } as Message
  return [
    ...messages.slice(0, lastUserIdx),
    noteMsg,
    ...messages.slice(lastUserIdx),
  ]
}

/**
 * Inject first message (greeting) only when no assistant messages exist.
 */
/**
 * Inject first message (greeting) only when no assistant messages exist.
 *
 * When a greeting is pre-seeded via the Character Detail Modal's greeting picker,
 * the session already has an assistant message, so this function becomes a
 * no-op. This acts as a safety net: if the seeded message is deleted, the
 * context builder falls back to the character's first_mes.
 */
export function injectFirstMessage(
  messages: Message[],
  firstMes: string,
  charName: string,
  userName: string,
): Message[] {
  if (!firstMes) return messages
  const hasAssistant = messages.some((m) => m.role === 'assistant')
  if (hasAssistant) return messages
  return [
    ...messages,
    {
      id: `greeting-${Date.now()}`,
      role: 'assistant',
      contentParts: [{ type: 'text', text: replaceMacros(firstMes, charName, userName) }],
      timestamp: Date.now(),
    } as Message,
  ]
}

function findLastIndex<T>(arr: T[], predicate: (item: T) => boolean): number {
  for (let i = arr.length - 1; i >= 0; i--) {
    if (predicate(arr[i])) return i
  }
  return -1
}