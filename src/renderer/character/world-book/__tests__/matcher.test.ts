import { describe, expect, it } from 'vitest'
import { matchWorldEntries } from '../matcher'
import type { MatchContext } from '../matcher'
import { DEFAULT_WORLD_BOOK_SETTINGS } from '../types'
import type { WorldEntry, WorldBookSettings } from '../types'

function baseCtx(overrides?: Partial<MatchContext>): MatchContext {
  return {
    messages: 'I have a sword and shield.',
    charName: 'Hero',
    extraSources: [],
    generationType: 'normal',
    ...overrides,
  }
}

describe('matchWorldEntries', () => {
  // ── Test 1: Constant entry always activates regardless of keywords ──
  it('constant entry always activates regardless of keywords', () => {
    const entries: WorldEntry[] = [
      { id: 'e1', constant: true, content: 'Constant lore' } as WorldEntry,
    ]
    const ctx = baseCtx({ messages: 'Nothing relevant here.' })
    const result = matchWorldEntries(entries, ctx)
    expect(result).toHaveLength(1)
    expect(result[0].entry.id).toBe('e1')
  })

  // ── Test 2: Disabled entry never activates ──
  it('disabled entry never activates', () => {
    const entries: WorldEntry[] = [
      { id: 'e1', enabled: false, keys: ['sword'], content: 'Sword info' } as WorldEntry,
    ]
    const result = matchWorldEntries(entries, baseCtx())
    expect(result).toHaveLength(0)
  })

  // ── Test 3: Keyword entry activates when key is present in scan buffer ──
  it('keyword entry activates when key is present in scan buffer', () => {
    const entries: WorldEntry[] = [
      { id: 'e1', keys: ['sword'], content: 'Sword info' } as WorldEntry,
    ]
    const result = matchWorldEntries(entries, baseCtx({ messages: 'I have a sword.' }))
    expect(result).toHaveLength(1)
    expect(result[0].entry.id).toBe('e1')
  })

  // ── Test 4: Keyword entry does NOT activate when key is absent ──
  it('keyword entry does NOT activate when key is absent', () => {
    const entries: WorldEntry[] = [
      { id: 'e1', keys: ['dragon'], content: 'Dragon info' } as WorldEntry,
    ]
    const result = matchWorldEntries(entries, baseCtx({ messages: 'I have a sword.' }))
    expect(result).toHaveLength(0)
  })

  // ── Test 5: Regex-pattern key matches (e.g. /rainy|cloudy/i) ──
  it('regex-pattern key matches', () => {
    const entries: WorldEntry[] = [
      { id: 'e1', keys: ['/rainy|cloudy/i'], content: 'Weather info' } as WorldEntry,
    ]
    let result = matchWorldEntries(entries, baseCtx({ messages: 'It is a rainy day today.' }))
    expect(result).toHaveLength(1)

    result = matchWorldEntries(entries, baseCtx({ messages: 'It is a cloudy day today.' }))
    expect(result).toHaveLength(1)

    result = matchWorldEntries(entries, baseCtx({ messages: 'It is a sunny day today.' }))
    expect(result).toHaveLength(0)
  })

  // ── Test 6: caseSensitive true — "Sword" matches "Sword" but not "sword" ──
  it('caseSensitive: true — "Sword" matches "Sword" but not "sword"', () => {
    const entries: WorldEntry[] = [
      { id: 'e1', keys: ['Sword'], caseSensitive: true, content: 'Sword info' } as WorldEntry,
    ]
    // "sword" should NOT match
    let result = matchWorldEntries(entries, baseCtx({ messages: 'I wield a sword.' }))
    expect(result).toHaveLength(0)

    // "Sword" should match
    result = matchWorldEntries(entries, baseCtx({ messages: 'I wield a Sword.' }))
    expect(result).toHaveLength(1)
  })

  // ── Test 7: wholeWord true — "cat" matches "a cat sat" but NOT "catch" ──
  it('wholeWord: true — "cat" matches "a cat sat" but NOT "catch"', () => {
    const entries: WorldEntry[] = [
      { id: 'e1', keys: ['cat'], matchWholeWords: true, content: 'Cat info' } as WorldEntry,
    ]
    // "cat" as standalone word should match
    let result = matchWorldEntries(entries, baseCtx({ messages: 'a cat sat on the mat.' }))
    expect(result).toHaveLength(1)

    // "catch" is not a whole-word match for "cat"
    result = matchWorldEntries(entries, baseCtx({ messages: 'catch the ball.' }))
    expect(result).toHaveLength(0)
  })

  // ── Test 8: probability=0 → entry never activates ──
  it('probability=0 → entry never activates', () => {
    const entries: WorldEntry[] = [
      { id: 'e1', keys: ['sword'], probability: 0, content: 'Sword info' } as WorldEntry,
    ]
    const ctx = baseCtx({ messages: 'I have a sword.' })
    // Run many times to verify probability=0 never activates
    for (let i = 0; i < 100; i++) {
      const result = matchWorldEntries(entries, ctx)
      expect(result).toHaveLength(0)
    }
  })

  // ── Test 9: probability=100 → entry always activates when key matches ──
  it('probability=100 → always activates when key matches', () => {
    const entries: WorldEntry[] = [
      { id: 'e1', keys: ['sword'], probability: 100, content: 'Sword info' } as WorldEntry,
    ]
    const ctx = baseCtx({ messages: 'I have a sword.' })
    for (let i = 0; i < 50; i++) {
      const result = matchWorldEntries(entries, ctx)
      expect(result).toHaveLength(1)
    }
  })

  // ── Test 10: Inclusion group with useGroupScoring → highest-match entry wins ──
  it('inclusion group with useGroupScoring → highest-match entry wins', () => {
    const entries: WorldEntry[] = [
      {
        id: 'e1',
        keys: ['sword'],
        group: 'weapons',
        useGroupScoring: true,
        content: 'Basic sword',
      } as WorldEntry,
      {
        id: 'e2',
        keys: ['sword', 'blade', 'steel'],
        group: 'weapons',
        useGroupScoring: true,
        content: 'All blades',
      } as WorldEntry,
    ]
    const ctx = baseCtx({ messages: 'I have a sword and a blade made of steel.' })
    const result = matchWorldEntries(entries, ctx)
    // Only one from the group should activate
    expect(result).toHaveLength(1)
    // e2 has 3 matches (sword, blade, steel) vs e1's 1 match (sword)
    expect(result[0].entry.id).toBe('e2')
  })

  // ── Test 11: Inclusion group with weighted random → only one from group ──
  it('inclusion group with weighted random → only one entry from group', () => {
    const entries: WorldEntry[] = [
      { id: 'e1', keys: ['sword'], group: 'weapons', content: 'Sword info' } as WorldEntry,
      { id: 'e2', keys: ['sword'], group: 'weapons', content: 'Blade info' } as WorldEntry,
    ]
    const ctx = baseCtx({ messages: 'I have a sword.' })
    // Run multiple times — each run should produce exactly one entry from the group
    for (let i = 0; i < 30; i++) {
      const result = matchWorldEntries(entries, ctx)
      expect(result).toHaveLength(1)
      expect(['e1', 'e2']).toContain(result[0].entry.id)
    }
  })

  // ── Test 12: selectiveLogic AND_ALL — both secondary keys must match ──
  it('selectiveLogic AND_ALL — both secondary keys must match', () => {
    const entries: WorldEntry[] = [
      {
        id: 'e1',
        keys: ['sword'],
        secondary_keys: ['magic', 'ancient'],
        selective_logic: 'AND_ALL',
        content: 'Magic ancient sword',
      } as WorldEntry,
    ]
    // Both secondary keys present → activated
    let ctx = baseCtx({ messages: 'I have a sword with magic ancient powers.' })
    let result = matchWorldEntries(entries, ctx)
    expect(result).toHaveLength(1)

    // Only one secondary key present → NOT activated
    ctx = baseCtx({ messages: 'I have a sword with magic powers.' })
    result = matchWorldEntries(entries, ctx)
    expect(result).toHaveLength(0)
  })

  // ── Test 13: selectiveLogic NOT_ANY — entry blocked when secondary key is present ──
  it('selectiveLogic NOT_ANY — entry blocked when secondary key is present', () => {
    const entries: WorldEntry[] = [
      {
        id: 'e1',
        keys: ['sword'],
        secondary_keys: ['cursed'],
        selective_logic: 'NOT_ANY',
        content: 'Blessed sword',
      } as WorldEntry,
    ]
    // Secondary key NOT present → activated
    let ctx = baseCtx({ messages: 'I have a blessed sword.' })
    let result = matchWorldEntries(entries, ctx)
    expect(result).toHaveLength(1)

    // Secondary key present → blocked
    ctx = baseCtx({ messages: 'I have a cursed sword.' })
    result = matchWorldEntries(entries, ctx)
    expect(result).toHaveLength(0)
  })

  // ── Test 14: Recursion — entry A mentions key of entry B → both activate ──
  it('recursion — entry A mentions key of entry B → both activate', () => {
    const entries: WorldEntry[] = [
      { id: 'e1', keys: ['sword'], content: 'The legendary Excalibur blade.' } as WorldEntry,
      { id: 'e2', keys: ['Excalibur'], content: 'Excalibur is the sword of kings.' } as WorldEntry,
    ]
    const ctx = baseCtx({ messages: 'I wield a sword.' })
    const settings: WorldBookSettings = { ...DEFAULT_WORLD_BOOK_SETTINGS, maxRecursionSteps: 1 }
    const result = matchWorldEntries(entries, ctx, settings)
    expect(result).toHaveLength(2)
    const ids = result.map((r) => r.entry.id).sort()
    expect(ids).toEqual(['e1', 'e2'])
  })

  // ── Test 15: Budget enforcement — stops adding entries when token budget exceeded ──
  it('budget enforcement — stops adding entries when token budget exceeded', () => {
    // Each entry: 5000 chars / 4 = 1250 tokens
    const entries: WorldEntry[] = [
      { id: 'e1', keys: ['sword'], content: 'A'.repeat(5000), insertion_order: 1 } as WorldEntry,
      { id: 'e2', keys: ['sword'], content: 'B'.repeat(5000), insertion_order: 2 } as WorldEntry,
      { id: 'e3', keys: ['sword'], content: 'C'.repeat(5000), insertion_order: 3 } as WorldEntry,
    ]
    const ctx = baseCtx({ messages: 'I have a sword.' })
    const settings: WorldBookSettings = { ...DEFAULT_WORLD_BOOK_SETTINGS, budget: 2000 }
    const result = matchWorldEntries(entries, ctx, settings)
    // Budget=2000 tokens. e1 (1250 tokens) fits. e2 would make it 2500 > 2000 → skipped.
    expect(result).toHaveLength(1)
    expect(result[0].entry.id).toBe('e1')
  })
})