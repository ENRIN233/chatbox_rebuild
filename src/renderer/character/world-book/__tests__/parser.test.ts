import { describe, it, expect } from 'vitest'
import { parseWorldBookFromText, parseWorldBookJSON } from '../parser'
import type { WorldBookFile } from '../types'

function makeV1EntriesObj(overrides?: Record<string, unknown>) {
  return {
    entries: {
      'entry-1': {
        id: 'entry-1',
        keys: ['Pokemon', 'Pikachu'],
        content: 'Pikachu is an Electric-type Pokemon.',
        selective: false,
        constant: false,
        ...overrides,
      },
    },
  }
}

function makeV2Card(charaOverrides?: Record<string, unknown>) {
  return {
    spec: 'chara_card_v2',
    chara: {
      name: 'Ash',
      character_book: {
        entries: {
          'entry-1': {
            id: 'entry-1',
            keys: ['Pokemon'],
            content: 'Pokemon are creatures.',
            selective: false,
            constant: false,
          },
        },
        scanDepth: 2,
        budget: 100,
        caseSensitiveKeys: true,
      },
      ...charaOverrides,
    },
  }
}

describe('parseWorldBookFromText', () => {
  // Test 1: V1 flat format with entries object
  it('parses V1 flat format with entries object', () => {
    const json = JSON.stringify(makeV1EntriesObj())
    const result = parseWorldBookFromText(json)
    expect(result.entries).toHaveProperty('entry-1')
    expect(result.entries['entry-1'].keys).toEqual(['Pokemon', 'Pikachu'])
    expect(result.entries['entry-1'].content).toBe('Pikachu is an Electric-type Pokemon.')
  })

  // Test 2: V1 with entries array auto-converts to Record by id
  it('parses V1 with entries array (auto-converts to Record by id)', () => {
    const json = JSON.stringify({
      entries: [
        {
          id: 'entry-a',
          keys: ['Water'],
          content: 'Water is wet.',
          selective: false,
          constant: false,
        },
        {
          id: 'entry-b',
          keys: ['Fire'],
          content: 'Fire is hot.',
          selective: false,
          constant: false,
        },
      ],
    })
    const result = parseWorldBookFromText(json)
    expect(typeof result.entries).toBe('object')
    expect(Array.isArray(result.entries)).toBe(false)
    expect(result.entries['entry-a'].keys).toEqual(['Water'])
    expect(result.entries['entry-b'].keys).toEqual(['Fire'])
  })

  // Test 3: V2 embedded in character card
  it('parses V2 embedded in character card', () => {
    const json = JSON.stringify(makeV2Card())
    const result = parseWorldBookFromText(json)
    expect(result.entries).toHaveProperty('entry-1')
    expect(result.entries['entry-1'].keys).toEqual(['Pokemon'])
    expect(result.scanDepth).toBe(2)
    expect(result.budget).toBe(100)
    expect(result.caseSensitiveKeys).toBe(true)
  })

  // Test 4: Character card without world book returns empty entries
  it('returns empty entries when chara has no character_book', () => {
    const json = JSON.stringify({
      spec: 'chara_card_v2',
      chara: { name: 'NoWorldBook' },
    })
    const result = parseWorldBookFromText(json)
    expect(result.entries).toEqual({})
  })

  // Test 5: Missing settings filled with defaults
  it('fills missing settings with defaults', () => {
    const json = JSON.stringify({
      entries: {
        'entry-1': {
          id: 'entry-1',
          keys: ['Test'],
          content: 'Just a test.',
          selective: false,
          constant: false,
        },
      },
    })
    const result = parseWorldBookFromText(json)
    expect(result.entries).toHaveProperty('entry-1')
    // Settings fields get their zod defaults from WorldBookSettingsSchema when not provided
    expect(result.scanDepth).toBe(10)
    expect(result.budget).toBe(2048)
    expect(result.includeNames).toBe(true)
    expect(result.caseSensitiveKeys).toBe(false)
    expect(result.matchWholeWords).toBe(true)
    expect(result.insertionStrategy).toBe('sorted_evenly')
  })

  // Test 6: Throws on malformed JSON
  it('throws on malformed JSON', () => {
    expect(() => parseWorldBookFromText('not valid json {')).toThrow('Invalid JSON: file is not valid JSON')
  })

  // Test 7: Throws on non-object input
  it('throws on non-object input (e.g. string)', () => {
    expect(() => parseWorldBookFromText('"just a string"')).toThrow(
      'Invalid world book format: expected a JSON object'
    )
  })
})

describe('parseWorldBookJSON', () => {
  // Test 8: Works with a Blob/File
  it('works with a Blob/File', async () => {
    const data = makeV1EntriesObj()
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
    const file = new File([blob], 'worldbook.json', { type: 'application/json' })
    const result = await parseWorldBookJSON(file)
    expect(result.entries).toHaveProperty('entry-1')
    expect(result.entries['entry-1'].content).toBe('Pikachu is an Electric-type Pokemon.')
  })
})