import { describe, it, expect } from 'vitest'
import { estimateCharacterOverhead, CHARACTER_OVERHEAD_SAFETY_MARGIN } from '../token-estimator'
import { createDefaultCharacter } from '../types'
import type { CharacterCard } from '../types'

describe('estimateCharacterOverhead', () => {
  it('returns a small number for a minimal character with no text fields', () => {
    const card = createDefaultCharacter('Empty')
    const tokens = estimateCharacterOverhead(card)
    expect(tokens).toBeGreaterThanOrEqual(1)
    expect(tokens).toBeLessThan(50)
  })

  it('counts description tokens approximately', () => {
    const card = createDefaultCharacter('Test')
    card.description = 'A '.repeat(200)
    card.personality = 'Kind. '.repeat(100)
    const tokens = estimateCharacterOverhead(card)
    expect(tokens).toBeGreaterThan(200)
  })

  it('includes system_prompt in overhead', () => {
    const card = createDefaultCharacter('Test')
    card.system_prompt = 'Long system prompt text. '.repeat(50)
    const without = estimateCharacterOverhead(createDefaultCharacter('Test'))
    const withSys = estimateCharacterOverhead(card)
    expect(withSys).toBeGreaterThan(without)
  })

  it('counts post_history_instructions as overhead', () => {
    const card = createDefaultCharacter('Test')
    card.post_history_instructions = 'Some instruction. '.repeat(30)
    const withPhi = estimateCharacterOverhead(card)
    expect(withPhi).toBeGreaterThan(100)
  })
})
