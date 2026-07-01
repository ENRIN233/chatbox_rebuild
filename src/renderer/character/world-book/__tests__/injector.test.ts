import { describe, expect, it } from 'vitest'
import { injectWorldInfo } from '../injector'
import type { ActivatedEntry } from '../types'

function makeMsg(id: string, role: 'system' | 'user' | 'assistant' = 'user', text = ''): any {
  return { id, role, contentParts: [{ type: 'text', text }], timestamp: 1000 }
}

describe('injectWorldInfo', () => {
  const getText = (msg: any): string => msg.contentParts?.[0]?.text || ''
  // ── Basic: no activated entries → messages unchanged ──
  it('returns messages unchanged when activated is empty', () => {
    const messages = [makeMsg('m1', 'user', 'Hello')]
    const result = injectWorldInfo(messages, [], 'Char', 'User')
    expect(result).toHaveLength(1)
    expect(result[0].id).toBe('m1')
  })

  // ── before_char_defs → prepended ──
  it('prepends before_char_defs entries', () => {
    const messages = [
      makeMsg('m1', 'system', 'Character def'),
      makeMsg('m2', 'user', 'Hello'),
    ]
    const activated: ActivatedEntry[] = [
      { entry: { id: 'e1', content: 'World lore', position: 'before_char_defs', insertion_order: 1 } } as any,
    ]
    const result = injectWorldInfo(messages, activated, 'Char', 'User')
    expect(result).toHaveLength(3)
    expect((result[0].contentParts[0] as any).text).toBe('World lore')
    expect(result[1].id).toBe('m1')
  })

  // ── after_char_defs → inserted after char def, before chat history ──
  it('inserts after_char_defs entries after character definitions', () => {
    const messages = [
      makeMsg('m1', 'system', 'Character def'),
      makeMsg('m2', 'user', 'Message 1'),
      makeMsg('m3', 'assistant', 'Reply'),
    ]
    const activated: ActivatedEntry[] = [
      { entry: { id: 'e1', content: 'WI after char', position: 'after_char_defs', insertion_order: 1 } } as any,
    ]
    const result = injectWorldInfo(messages, activated, 'Char', 'User')
    expect(result).toHaveLength(4)
    // Index 0: m1 (char def), Index 1: WI, Index 2: m2, Index 3: m3
    expect(result[0].id).toBe('m1')
    expect(result[1].contentParts[0].text).toBe('WI after char')
    expect(result[2].id).toBe('m2')
  })

  // ── before_char_defs + after_char_defs → both positioned correctly ──
  it('positions both before and after char defs correctly', () => {
    const messages = [
      makeMsg('m1', 'system', 'Char def'),
      makeMsg('m2', 'user', 'Hello'),
    ]
    const activated: ActivatedEntry[] = [
      { entry: { id: 'e1', content: 'Before lore', position: 'before_char_defs', insertion_order: 1 } } as any,
      { entry: { id: 'e2', content: 'After lore', position: 'after_char_defs', insertion_order: 2 } } as any,
    ]
    const result = injectWorldInfo(messages, activated, 'Char', 'User')
    expect(result).toHaveLength(4)
    expect(result[0].contentParts[0].text).toBe('Before lore')
    expect(result[1].id).toBe('m1')
    expect(result[2].contentParts[0].text).toBe('After lore')
    expect(result[3].id).toBe('m2')
  })

  // ── at_depth → inserts at correct depth from end ──
  it('inserts at_depth entries at correct depth from end', () => {
    const messages = [
      makeMsg('m1', 'user', 'First'),
      makeMsg('m2', 'assistant', 'Second'),
      makeMsg('m3', 'user', 'Third'),
    ]
    const activated: ActivatedEntry[] = [
      { entry: { id: 'e1', content: 'Depth lore', position: 'at_depth', depth: 2, insertion_order: 1 } } as any,
    ]
    const result = injectWorldInfo(messages, activated, 'Char', 'User')
    expect(result).toHaveLength(4)
    // depth 2 from end = index 2 (since length=3, 3-2=1, then after insert...
    // Actually: depth=2, result.length=3, idx = max(0, 3-2) = 1
    expect(result[1].contentParts[0].text).toBe('Depth lore')
  })

  // ── at_depth with role override ──
  it('at_depth entries use their role for the injected message', () => {
    const messages = [
      makeMsg('m1', 'user', 'Hi'),
    ]
    const activated: ActivatedEntry[] = [
      { entry: { id: 'e1', content: 'User lore', position: 'at_depth', role: 'user', depth: 1 } } as any,
    ]
    const result = injectWorldInfo(messages, activated, 'Char', 'User')
    expect(result[0].role).toBe('user')
  })

  // ── bottom_an → after last user message ──
  it('inserts bottom_an entries after the last user message', () => {
    const messages = [
      makeMsg('m1', 'user', 'First user'),
      makeMsg('m2', 'assistant', 'Reply'),
      makeMsg('m3', 'user', 'Last user'),
    ]
    const activated: ActivatedEntry[] = [
      { entry: { id: 'e1', content: 'Bottom AN', position: 'bottom_an', insertion_order: 1 } } as any,
    ]
    const result = injectWorldInfo(messages, activated, 'Char', 'User')
    expect(result).toHaveLength(4)
    // last user is m3 at index 2 → insert after it at index 3
    expect(result[3].contentParts[0].text).toBe('Bottom AN')
  })

  // ── top_an → before last user message ──
  it('inserts top_an entries before the last user message', () => {
    const messages = [
      makeMsg('m1', 'user', 'First'),
      makeMsg('m2', 'assistant', 'Reply'),
      makeMsg('m3', 'user', 'Last'),
    ]
    const activated: ActivatedEntry[] = [
      { entry: { id: 'e1', content: 'Top AN', position: 'top_an', insertion_order: 1 } } as any,
    ]
    const result = injectWorldInfo(messages, activated, 'Char', 'User')
    expect(result).toHaveLength(4)
    // last user is m3 at index 2 → insert before it at index 2
    expect(result[2].contentParts[0].text).toBe('Top AN')
  })

  // ── top_an + bottom_an together ──
  it('positions both top_an and bottom_an around the last user message', () => {
    const messages = [
      makeMsg('m1', 'user', 'First'),
      makeMsg('m2', 'user', 'Last'),
    ]
    const activated: ActivatedEntry[] = [
      { entry: { id: 'e1', content: 'Top AN', position: 'top_an', insertion_order: 1 } } as any,
      { entry: { id: 'e2', content: 'Bottom AN', position: 'bottom_an', insertion_order: 2 } } as any,
    ]
    const result = injectWorldInfo(messages, activated, 'Char', 'User')
    expect(result).toHaveLength(4)
    // last user is m2 at index 1
    // bottom_an: inserted after index 1 → result [m1, m2, bottom_an]
    // top_an: inserted before index 1 → result [m1, top_an, m2, bottom_an]
    expect(result[1].contentParts[0].text).toBe('Top AN')
    expect(result[3].contentParts[0].text).toBe('Bottom AN')
  })

  // ── Entries sorted by insertion_order within same position ──
  it('sorts entries within the same position by insertion_order', () => {
    const messages = [makeMsg('m1', 'user', 'Hello')]
    const activated: ActivatedEntry[] = [
      { entry: { id: 'e2', content: 'Second', position: 'before_char_defs', insertion_order: 2 } } as any,
      { entry: { id: 'e1', content: 'First', position: 'before_char_defs', insertion_order: 1 } } as any,
    ]
    const result = injectWorldInfo(messages, activated, 'Char', 'User')
    expect(result[0].contentParts[0].text).toBe('First')
    expect(result[1].contentParts[0].text).toBe('Second')
  })

  // ── No user message → bottom_an/top_an append at end ──
  it('appends bottom_an at end when there is no user message', () => {
    const messages = [
      makeMsg('m1', 'system', 'System'),
    ]
    const activated: ActivatedEntry[] = [
      { entry: { id: 'e1', content: 'AN fallback', position: 'bottom_an' } } as any,
    ]
    const result = injectWorldInfo(messages, activated, 'Char', 'User')
    expect(result).toHaveLength(2)
    expect(result[1].contentParts[0].text).toBe('AN fallback')
  })

  // ── Multiple entries at same position ──
  it('injects multiple entries at before_char_defs', () => {
    const messages = [makeMsg('m1', 'user', 'Hello')]
    const activated: ActivatedEntry[] = [
      { entry: { id: 'e1', content: 'First', position: 'before_char_defs' } } as any,
      { entry: { id: 'e2', content: 'Second', position: 'before_char_defs' } } as any,
    ]
    const result = injectWorldInfo(messages, activated, 'Char', 'User')
    expect(result).toHaveLength(3)
    expect(result[0].contentParts[0].text).toBe('First')
    expect(result[1].contentParts[0].text).toBe('Second')
    expect(result[2].id).toBe('m1')
  })

  // ── Original messages are not mutated ──
  it('does not mutate the original messages array', () => {
    const messages = [makeMsg('m1', 'user', 'Hello')]
    const activated: ActivatedEntry[] = [
      { entry: { id: 'e1', content: 'Lore', position: 'before_char_defs' } } as any,
    ]
    const result = injectWorldInfo(messages, activated, 'Char', 'User')
    expect(result).toHaveLength(2)
    expect(messages).toHaveLength(1)
  })
})
