import { describe, expect, it } from 'vitest'
import { resolveWorldBookSources } from '../resolver'
import type { WorldBookSource } from '../resolver'
import type { ActivatedEntry, WorldBookSettings } from '../types'
import { DEFAULT_WORLD_BOOK_SETTINGS } from '../types'

const baseSettings: WorldBookSettings = { ...DEFAULT_WORLD_BOOK_SETTINGS }

const activate = (id: string, order = 100): ActivatedEntry =>
  ({
    entry: { id, content: `${id} content`, insertion_order: order },
    position: 'after_char_defs',
    order,
  }) as any

describe('resolveWorldBookSources', () => {
  // ── Single source, single entry ──
  it('returns the single activated entry from one source', () => {
    const sources: WorldBookSource[] = [
      { type: 'chat', entries: [{ id: 'e1' }] as any },
    ]
    const activated = [activate('e1')]
    const result = resolveWorldBookSources(sources, activated, baseSettings)
    expect(result).toHaveLength(1)
    expect(result[0].entry.id).toBe('e1')
  })

  // ── sorted_evenly: merge all with insertion_order ──
  it('sorted_evenly merges all entries sorted by order', () => {
    const sources: WorldBookSource[] = [
      { type: 'chat', entries: [{ id: 'chat1' }] as any },
      { type: 'character', entries: [{ id: 'char1' }] as any },
    ]
    const activated = [
      activate('chat1', 200),
      activate('char1', 100),
    ]
    const settings = { ...baseSettings, insertionStrategy: 'sorted_evenly' }
    const result = resolveWorldBookSources(sources, activated, settings)
    // chat always first, then char sorted: chat1, char1
    expect(result[0].entry.id).toBe('chat1')
    expect(result[1].entry.id).toBe('char1')
  })

  // ── character_lore_first: character before global ──
  it('character_lore_first puts character entries before global', () => {
    const sources: WorldBookSource[] = [
      { type: 'global', entries: [{ id: 'g1' }] as any },
      { type: 'character', entries: [{ id: 'c1' }] as any },
    ]
    const activated = [
      activate('g1', 50),
      activate('c1', 100),
    ]
    const settings = { ...baseSettings, insertionStrategy: 'character_lore_first' }
    const result = resolveWorldBookSources(sources, activated, settings)
    expect(result).toHaveLength(2)
    expect(result[0].entry.id).toBe('c1')
    expect(result[1].entry.id).toBe('g1')
  })

  // ── global_lore_first: global before character ──
  it('global_lore_first puts global entries before character', () => {
    const sources: WorldBookSource[] = [
      { type: 'global', entries: [{ id: 'g1' }] as any },
      { type: 'character', entries: [{ id: 'c1' }] as any },
    ]
    const activated = [
      activate('c1', 10),
      activate('g1', 20),
    ]
    const settings = { ...baseSettings, insertionStrategy: 'global_lore_first' }
    const result = resolveWorldBookSources(sources, activated, settings)
    expect(result).toHaveLength(2)
    expect(result[0].entry.id).toBe('g1')
    expect(result[1].entry.id).toBe('c1')
  })

  // ── Chat always first regardless of strategy ──
  it('chat entries always come first regardless of strategy', () => {
    const sources: WorldBookSource[] = [
      { type: 'chat', entries: [{ id: 'chat1' }] as any },
      { type: 'global', entries: [{ id: 'g1' }] as any },
      { type: 'character', entries: [{ id: 'c1' }] as any },
    ]
    const activated = [
      activate('c1', 10),
      activate('g1', 20),
      activate('chat1', 30),
    ]
    for (const strategy of ['sorted_evenly', 'character_lore_first', 'global_lore_first'] as const) {
      const settings = { ...baseSettings, insertionStrategy: strategy }
      const result = resolveWorldBookSources(sources, activated, settings)
      expect(result[0].entry.id).toBe('chat1')
    }
  })

  // ── Persona entries also always first ──
  it('persona entries always come first (after chat)', () => {
    const sources: WorldBookSource[] = [
      { type: 'persona', entries: [{ id: 'p1' }] as any },
      { type: 'character', entries: [{ id: 'c1' }] as any },
    ]
    const activated = [
      activate('c1', 1),
      activate('p1', 99),
    ]
    const result = resolveWorldBookSources(sources, activated, baseSettings)
    expect(result[0].entry.id).toBe('p1')
    expect(result[1].entry.id).toBe('c1')
  })

  // ── Empty activated → empty result ──
  it('returns empty when no entries activated', () => {
    const sources: WorldBookSource[] = [
      { type: 'global', entries: [{ id: 'g1' }] as any },
    ]
    const result = resolveWorldBookSources(sources, [], baseSettings)
    expect(result).toHaveLength(0)
  })

  // ── Entries not in any source are filtered out ──
  it('excludes activated entries that are not in any source', () => {
    const sources: WorldBookSource[] = [
      { type: 'chat', entries: [{ id: 'chat1' }] as any },
    ]
    const activated = [
      activate('chat1'),
      activate('orphan'),
    ]
    const result = resolveWorldBookSources(sources, activated, baseSettings)
    expect(result).toHaveLength(1)
    expect(result[0].entry.id).toBe('chat1')
  })
})
