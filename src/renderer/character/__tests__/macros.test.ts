import { describe, it, expect } from 'vitest'
import { replaceMacros } from '../macros'

describe('replaceMacros', () => {
  const charName = 'Atri'
  const userName = 'Player'

  it('replaces {{user}} with user name', () => {
    expect(replaceMacros('Hello {{user}}', charName, userName)).toBe('Hello Player')
  })

  it('replaces {{char}} with character name', () => {
    expect(replaceMacros('I am {{char}}.', charName, userName)).toBe('I am Atri.')
  })

  it('handles whitespace-tolerant syntax {{ user }}', () => {
    expect(replaceMacros('Hello {{ user }}', charName, userName)).toBe('Hello Player')
  })

  it('handles case-insensitive syntax {{User}}', () => {
    expect(replaceMacros('Hello {{User}}', charName, userName)).toBe('Hello Player')
  })

  it('handles multiple spaces {{  user  }}', () => {
    expect(replaceMacros('Hello {{  user  }}', charName, userName)).toBe('Hello Player')
  })

  it('replaces both macros in the same string', () => {
    expect(replaceMacros('{{user}} meets {{char}}', charName, userName)).toBe('Player meets Atri')
  })

  it('returns original string when no macros found', () => {
    expect(replaceMacros('Hello world', charName, userName)).toBe('Hello world')
  })

  it('handles empty string', () => {
    expect(replaceMacros('', charName, userName)).toBe('')
  })
})
