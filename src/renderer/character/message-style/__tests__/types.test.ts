import { describe, it, expect } from 'vitest'
import { CharacterMessageStyleSchema } from '../types'

describe('CharacterMessageStyleSchema', () => {
  it('parses a full style object', () => {
    const input = {
      bubbleColor: '#ff0000',
      textColor: '#ffffff',
      accentColor: '#00ff00',
      fontFamily: 'serif',
      fontSize: 18,
      bubbleRadius: 12,
      showAvatar: true,
      avatarPosition: 'left',
      customCSS: '.test { color: red; }',
    }
    const result = CharacterMessageStyleSchema.parse(input)
    expect(result.bubbleColor).toBe('#ff0000')
    expect(result.textColor).toBe('#ffffff')
    expect(result.accentColor).toBe('#00ff00')
    expect(result.fontFamily).toBe('serif')
    expect(result.fontSize).toBe(18)
    expect(result.bubbleRadius).toBe(12)
    expect(result.showAvatar).toBe(true)
    expect(result.avatarPosition).toBe('left')
    expect(result.customCSS).toBe('.test { color: red; }')
  })

  it('defaults null for missing fields', () => {
    const result = CharacterMessageStyleSchema.parse({})
    expect(result.bubbleColor).toBeNull()
    expect(result.textColor).toBeNull()
    expect(result.accentColor).toBeNull()
    expect(result.fontFamily).toBeNull()
    expect(result.fontSize).toBeNull()
    expect(result.bubbleRadius).toBeNull()
    expect(result.showAvatar).toBeNull()
    expect(result.avatarPosition).toBeNull()
    expect(result.customCSS).toBeNull()
  })

  it('accepts explicit null values', () => {
    const result = CharacterMessageStyleSchema.parse({
      bubbleColor: null,
      textColor: null,
      fontFamily: null,
    })
    expect(result.bubbleColor).toBeNull()
    expect(result.textColor).toBeNull()
    expect(result.fontFamily).toBeNull()
  })

  it('rejects string values for number fields', () => {
    expect(() =>
      CharacterMessageStyleSchema.parse({ fontSize: '16', bubbleRadius: '8' }),
    ).toThrow()
  })

  it('accepts numeric values for fontSize and bubbleRadius', () => {
    const result = CharacterMessageStyleSchema.parse({
      fontSize: 16,
      bubbleRadius: 8,
    })
    expect(result.fontSize).toBe(16)
    expect(result.bubbleRadius).toBe(8)
  })

  it('rejects invalid avatarPosition values', () => {
    expect(() =>
      CharacterMessageStyleSchema.parse({ avatarPosition: 'top' }),
    ).toThrow()
  })

  it('accepts all valid avatarPosition values', () => {
    expect(
      CharacterMessageStyleSchema.parse({ avatarPosition: 'left' }).avatarPosition,
    ).toBe('left')
    expect(
      CharacterMessageStyleSchema.parse({ avatarPosition: 'right' }).avatarPosition,
    ).toBe('right')
    expect(
      CharacterMessageStyleSchema.parse({ avatarPosition: 'hidden' }).avatarPosition,
    ).toBe('hidden')
  })

  it('preserves empty string customCSS', () => {
    const result = CharacterMessageStyleSchema.parse({ customCSS: '' })
    expect(result.customCSS).toBe('')
  })

  it('preserves false showAvatar', () => {
    const result = CharacterMessageStyleSchema.parse({ showAvatar: false })
    expect(result.showAvatar).toBe(false)
  })
})
