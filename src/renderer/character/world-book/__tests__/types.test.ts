import { describe, expect, it } from 'vitest'
import {
  ActivatedEntrySchema,
  DEFAULT_WORLD_BOOK_SETTINGS,
  SelectiveLogicEnum,
  WorldBookFileSchema,
  WorldEntryPositionEnum,
  WorldEntrySchema,
} from '../types'

describe('WorldEntrySchema', () => {
  it('fills defaults when parsing minimal input', () => {
    const entry = WorldEntrySchema.parse({ id: 'e1' })

    expect(entry.id).toBe('e1')
    expect(entry.keys).toEqual([])
    expect(entry.secondary_keys).toEqual([])
    expect(entry.content).toBe('')
    expect(entry.enabled).toBe(true)
    expect(entry.constant).toBe(false)
    expect(entry.vectorized).toBe(false)
    expect(entry.insertion_order).toBe(100)
    expect(entry.position).toBe('after_char_defs')
    expect(entry.depth).toBe(0)
    expect(entry.role).toBe('system')
    expect(entry.probability).toBe(100)
    expect(entry.group).toBe('')
    expect(entry.groupWeight).toBe(100)
    expect(entry.selective_logic).toBe('AND_ANY')
    expect(entry.caseSensitive).toBe(false)
    expect(entry.matchWholeWords).toBe(true)
    expect(entry.delay_until_recursion).toBe(false)
    expect(entry.non_recursable).toBe(false)
    expect(entry.prevent_recursion).toBe(false)
    expect(entry.recursionLevel).toBe(1)
    expect(entry.sticky).toBe(0)
    expect(entry.cooldown).toBe(0)
    expect(entry.delay).toBe(0)
    expect(entry.character_filter).toBe('')
    expect(entry.character_exclude_filter).toBe('')
    expect(entry.scan_depth).toBeNull()
    expect(entry.outletName).toBe('')
    expect(entry.automation_id).toBe('')
    expect(entry.title).toBe('')
    expect(entry.triggerTypes).toEqual([])
    expect(entry.extraSources).toEqual({
      characterDescription: false,
      characterPersonality: false,
      scenario: false,
      personaDescription: false,
      characterNote: false,
      creatorNotes: false,
    })
  })

  it('throws on missing id', () => {
    expect(() => WorldEntrySchema.parse({})).toThrow()
  })

  it('accepts keys and constant override', () => {
    const entry = WorldEntrySchema.parse({ id: 'e2', keys: ['sword', 'magic'], constant: true })

    expect(entry.id).toBe('e2')
    expect(entry.keys).toEqual(['sword', 'magic'])
    expect(entry.constant).toBe(true)
  })

  it('accepts min probability edge (0)', () => {
    const entry = WorldEntrySchema.parse({ id: 'e3', probability: 0 })
    expect(entry.probability).toBe(0)
  })

  it('accepts max probability edge (100)', () => {
    const entry = WorldEntrySchema.parse({ id: 'e4', probability: 100 })
    expect(entry.probability).toBe(100)
  })
})

describe('WorldEntryPositionEnum', () => {
  it('accepts outlet as valid', () => {
    expect(WorldEntryPositionEnum.parse('outlet')).toBe('outlet')
  })
})

describe('SelectiveLogicEnum', () => {
  it('accepts AND_ALL as valid', () => {
    expect(SelectiveLogicEnum.parse('AND_ALL')).toBe('AND_ALL')
  })
})

describe('WorldBookFileSchema', () => {
  it('accepts empty entries with default settings', () => {
    const file = WorldBookFileSchema.parse({ entries: {} })

    expect(file.entries).toEqual({})
    expect(file.scanDepth).toBe(10)
    expect(file.includeNames).toBe(true)
    expect(file.budget).toBe(2048)
  })

  it('accepts entries object with settings override', () => {
    const file = WorldBookFileSchema.parse({ entries: { abc: { id: 'abc' } }, budget: 4096 })

    expect(file.entries).toHaveProperty('abc')
    expect(file.entries.abc.id).toBe('abc')
    expect(file.budget).toBe(4096)
  })

  it('strips unknown keys instead of rejecting', () => {
    const file = WorldBookFileSchema.parse({
      entries: { e1: { id: 'e1' } },
      unknown_field: 'should be stripped',
    })
    expect(file).not.toHaveProperty('unknown_field')
    expect(file.entries.e1.id).toBe('e1')
  })
})

describe('WorldEntrySchema', () => {
  it('strips unknown SillyTavern fields like selective and force', () => {
    const entry = WorldEntrySchema.parse({
      id: 'e1',
      keys: ['test'],
      content: 'Test',
      selective: false,
      force: true,
    })
    expect(entry).not.toHaveProperty('selective')
    expect(entry).not.toHaveProperty('force')
    expect(entry.keys).toEqual(['test'])
  })
})

describe('ActivatedEntrySchema', () => {
  it('parses a valid activated entry', () => {
    const result = ActivatedEntrySchema.parse({
      entry: { id: 'e1' },
      position: 'after_char_defs',
      order: 0,
    })

    expect(result.entry.id).toBe('e1')
    expect(result.position).toBe('after_char_defs')
    expect(result.order).toBe(0)
  })
})

describe('DEFAULT_WORLD_BOOK_SETTINGS', () => {
  it('has scanDepth of 10', () => {
    expect(DEFAULT_WORLD_BOOK_SETTINGS.scanDepth).toBe(10)
  })
})