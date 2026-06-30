import { describe, it, expect } from 'vitest'
import { parseCharacterJSON } from '../json-parser'

describe('parseCharacterJSON', () => {
  it('parses V2 format with chara wrapper', async () => {
    const data = { spec: 'chara_card_v2', chara: { name: 'Alice', description: 'Test' } }
    const file = new File([JSON.stringify(data)], 'card.json', { type: 'application/json' })
    const result = await parseCharacterJSON(file)
    expect(result.card.name).toBe('Alice')
    expect(result.card.description).toBe('Test')
    expect(result.expressions).toBeUndefined()
  })

  it('parses V1 legacy flat format', async () => {
    const data = { name: 'Bob', description: 'Legacy' }
    const file = new File([JSON.stringify(data)], 'card.json', { type: 'application/json' })
    const result = await parseCharacterJSON(file)
    expect(result.card.name).toBe('Bob')
  })

  it('fills missing fields with defaults', async () => {
    const data = { name: 'Min' }
    const file = new File([JSON.stringify(data)], 'card.json', { type: 'application/json' })
    const result = await parseCharacterJSON(file)
    expect(result.card.personality).toBe('')
    expect(result.card.first_mes).toBe('')
  })

  it('rejects invalid JSON', async () => {
    const file = new File(['not json'], 'card.txt', { type: 'text/plain' })
    await expect(parseCharacterJSON(file)).rejects.toThrow()
  })

  it('extracts expressions from a V2 JSON character card', async () => {
    const happyData = 'x'.repeat(200)
    const data = {
      spec: 'chara_card_v2',
      chara: {
        name: 'Expressive',
        description: 'Has expressions',
        extensions: {
          expressions: {
            happy: happyData,
          },
        },
      },
    }
    const file = new File([JSON.stringify(data)], 'card.json', { type: 'application/json' })
    const result = await parseCharacterJSON(file)
    expect(result.expressions).toBeDefined()
    expect(result.expressions!.happy).toBe(happyData)
    // Verify stripped from stored card
    expect(result.card.extensions?.expressions).toBeUndefined()
  })
})
