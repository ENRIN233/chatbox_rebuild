import type { Message } from '@shared/types'
import type { ActivatedEntry } from './types'

/**
 * Inject activated world info entries into the message array
 * at their specified positions.
 *
 * Position mappings (SillyTavern → Chatbox message array):
 *   before_char_defs  — prepended at position 0 (before character system messages)
 *   after_char_defs   — inserted after character def, before chat history
 *   top_an            — before the last user message (top of author's note)
 *   bottom_an         — after the last user message (bottom of author's note)
 *   at_depth          — at a specific message depth from the end
 *   before_examples   — reserved (future Phase 4 persona/mes_example support)
 *   after_examples    — reserved
 *   outlet            — reserved (resolved via {{outlet::Name}} macro, Phase 3C)
 */
export function injectWorldInfo(
  messages: Message[],
  activated: ActivatedEntry[],
  _charName: string,
  _userName: string,
): Message[] {
  const result = [...messages]
  const now = Date.now()
  let idCounter = 0
  const genId = () => `wi-${now}-${++idCounter}`

  const makeMsg = (text: string, role: 'system' | 'user' | 'assistant' = 'system'): Message => ({
    id: genId(),
    role,
    contentParts: [{ type: 'text', text }],
    timestamp: now,
  })

  // Helper: get effective sort order for an activated entry
  const sortOrder = (ae: ActivatedEntry): number =>
    ae.order ?? (ae as any).entry?.insertion_order ?? 100

  // Group activated entries by position (top-level position, with fallback to entry.position)
  const byPosition = new Map<string, ActivatedEntry[]>()
  for (const ae of activated) {
    const pos: string = ae.position || (ae as any).entry?.position || 'after_char_defs'
    if (!byPosition.has(pos)) byPosition.set(pos, [])
    byPosition.get(pos)!.push(ae)
  }

  // before_char_defs → prepend at the very beginning
  const before = byPosition.get('before_char_defs')
  if (before) {
    // Sort ascending, then reverse before unshift so lower orders end up first
    const sorted = [...before].sort((a, b) => sortOrder(a) - sortOrder(b))
    for (let i = sorted.length - 1; i >= 0; i--) {
      result.unshift(makeMsg(sorted[i].entry.content))
    }
  }

  // after_char_defs → insert after any before_char entries and existing system messages
  const after = byPosition.get('after_char_defs')
  if (after) {
    const beforeLen = before?.length ?? 0
    // Skip past before_char_defs AND any existing system/char-def messages at the start
    let insertIdx = beforeLen
    while (insertIdx < result.length && result[insertIdx].role === 'system') {
      insertIdx++
    }
    const sortedAfter = [...after].sort((a, b) => sortOrder(a) - sortOrder(b))
    for (const ae of sortedAfter) {
      result.splice(insertIdx, 0, makeMsg(ae.entry.content))
      insertIdx++
    }
  }

  // at_depth → before message at specified depth from end of result
  const atDepth = byPosition.get('at_depth')
  if (atDepth) {
    for (const ae of atDepth) {
      const depth = ae.entry.depth || 0
      const idx = Math.max(0, result.length - depth)
      result.splice(idx, 0, makeMsg(ae.entry.content, ae.entry.role || 'system'))
    }
  }

  // top_an / bottom_an → around author's note position (before/after last user msg)
  const topAN = byPosition.get('top_an')
  const bottomAN = byPosition.get('bottom_an')
  if (topAN || bottomAN) {
    const lastUserIdx = findLastIndex(result, (m) => m.role === 'user')
    const insertIdx = lastUserIdx >= 0 ? lastUserIdx : result.length

    // bottom_an: after last user message (insert in reverse order so lower orders end up first)
    if (bottomAN) {
      const sorted = [...bottomAN].sort((a, b) => sortOrder(b) - sortOrder(a))
      for (const ae of sorted) {
        result.splice(insertIdx + 1, 0, makeMsg(ae.entry.content))
      }
    }

    // top_an: before last user message (insert in reverse order so lower orders end up first)
    if (topAN) {
      const sorted = [...topAN].sort((a, b) => sortOrder(b) - sortOrder(a))
      for (const ae of sorted) {
        result.splice(insertIdx, 0, makeMsg(ae.entry.content))
      }
    }
  }

  return result
}

function findLastIndex<T>(arr: T[], predicate: (item: T) => boolean): number {
  for (let i = arr.length - 1; i >= 0; i--) {
    if (predicate(arr[i])) return i
  }
  return -1
}