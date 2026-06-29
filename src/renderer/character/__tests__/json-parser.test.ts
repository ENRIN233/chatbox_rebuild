import { describe, it, expect } from 'vitest'
import { parseCharacterJSON } from '../json-parser'

describe('parseCharacterJSON', () => {
  it('parses V2 format with chara wrapper', async () => {
    const data = { spec: 'chara_card_v2', chara: { name: 'Alice', description: 'Test' } }
    const file = new File([JSON.stringify(data)], 'card.json', { type: 'application/json' })
    const card = await parseCharacterJSON(file)
    expect(card.name).toBe('Alice')
    expect(card.description).toBe('Test')
  })

  it('parses V1 legacy flat format', async () => {
    const data = { name: 'Bob', description: 'Legacy' }
    const file = new File([JSON.stringify(data)], 'card.json', { type: 'application/json' })
    const card = await parseCharacterJSON(file)
    expect(card.name).toBe('Bob')
  })

  it('fills missing fields with defaults', async () => {
    const data = { name: 'Min' }
    const file = new File([JSON.stringify(data)], 'card.json', { type: 'application/json' })
    const card = await parseCharacterJSON(file)
    expect(card.personality).toBe('')
    expect(card.first_mes).toBe('')
  })

  it('rejects invalid JSON', async () => {
    const file = new File(['not json'], 'card.txt', { type: 'text/plain' })
    await expect(parseCharacterJSON(file)).rejects.toThrow()
  })
})
