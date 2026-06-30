import { describe, it, expect } from 'vitest'
import {
  extractExpressionTag,
  guessExpression,
} from './useCharacterExpression'

describe('extractExpressionTag', () => {
  it('extracts expression name from <expression> tag', () => {
    expect(extractExpressionTag('Hello <expression>happy</expression> world')).toBe('happy')
  })

  it('returns null when no tag present', () => {
    expect(extractExpressionTag('Hello world')).toBeNull()
  })

  it('returns null for malformed tag', () => {
    expect(extractExpressionTag('Hello <expression> world')).toBeNull()
  })
})

describe('guessExpression', () => {
  it('returns neutral for empty text', () => {
    expect(guessExpression('')).toBe('neutral')
  })

  it('returns happy when text contains joy-related words', () => {
    expect(guessExpression('I am so happy today!')).toBe('happy')
  })

  it('returns sad when text contains sorrow-related words', () => {
    expect(guessExpression('I feel very sad about this')).toBe('sad')
  })

  it('returns angry when text contains anger words', () => {
    expect(guessExpression('This makes me so angry!')).toBe('angry')
  })

  it('returns surprised when text contains surprise words', () => {
    expect(guessExpression('Wow, what a surprise!')).toBe('surprised')
  })
})
