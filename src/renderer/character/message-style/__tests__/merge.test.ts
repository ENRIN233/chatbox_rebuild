import { describe, it, expect, beforeAll } from 'vitest'
import { mergeCharacterCSS } from '../merge'

// Polyfill CSS.escape for Node test environment
beforeAll(() => {
  if (typeof CSS === 'undefined') {
    ;(globalThis as any).CSS = {
      escape: (s: string) => s.replace(/[!"#$%&'()*+,./:;<=>?@[\]^`{|}~ ]/g, '\\$&'),
    }
  }
})

describe('mergeCharacterCSS', () => {
  const charId = 'char-abc-123'

  it('returns card CSS when no overrides provided', () => {
    const result = mergeCharacterCSS(charId, '.card { color: red; }', null)
    expect(result).toBe('.card { color: red; }')
  })

  it('returns empty string when nothing provided', () => {
    const result = mergeCharacterCSS(charId, null, null)
    expect(result).toBe('')
  })

  it('appends override CSS rule targeting data-character-id', () => {
    const overrides = {
      bubbleColor: '#ff0000',
      textColor: '#ffffff',
      accentColor: null,
      fontFamily: null,
      fontSize: null,
      bubbleRadius: null,
      showAvatar: null,
      avatarPosition: null,
      customCSS: null,
    }
    const result = mergeCharacterCSS(charId, null, overrides)
    expect(result).toContain(`[data-character-id="${charId}"] .assistant-msg`)
    expect(result).toContain('--chatbox-bubble-bg: #ff0000')
    expect(result).toContain('--chatbox-bubble-text: #ffffff')
  })

  it('includes font-size and radius with px unit', () => {
    const overrides = {
      bubbleColor: null,
      textColor: null,
      accentColor: null,
      fontFamily: null,
      fontSize: 16,
      bubbleRadius: 12,
      showAvatar: null,
      avatarPosition: null,
      customCSS: null,
    }
    const result = mergeCharacterCSS(charId, null, overrides)
    expect(result).toContain('--chatbox-bubble-font-size: 16px')
    expect(result).toContain('--chatbox-bubble-radius: 12px')
  })

  it('maps avatarPosition hidden to display none', () => {
    const overrides = {
      bubbleColor: null,
      textColor: null,
      accentColor: null,
      fontFamily: null,
      fontSize: null,
      bubbleRadius: null,
      showAvatar: null,
      avatarPosition: 'hidden' as const,
      customCSS: null,
    }
    const result = mergeCharacterCSS(charId, null, overrides)
    expect(result).toContain('--chatbox-avatar-display: none')
  })

  it('does not include display rule for left or right position', () => {
    const overrides = {
      bubbleColor: null,
      textColor: null,
      accentColor: null,
      fontFamily: null,
      fontSize: null,
      bubbleRadius: null,
      showAvatar: null,
      avatarPosition: 'left' as const,
      customCSS: null,
    }
    const result = mergeCharacterCSS(charId, null, overrides)
    expect(result).not.toContain('--chatbox-avatar-display')
  })

  it('includes customCSS at the end', () => {
    const overrides = {
      bubbleColor: null,
      textColor: null,
      accentColor: null,
      fontFamily: null,
      fontSize: null,
      bubbleRadius: null,
      showAvatar: null,
      avatarPosition: null,
      customCSS: '.custom { background: blue; }',
    }
    const result = mergeCharacterCSS(charId, null, overrides)
    expect(result).toContain('.custom { background: blue; }')
    // customCSS should be after the data-character-id rule
    const lines = result.split('\n')
    expect(lines[lines.length - 1]).toContain('.custom')
  })

  it('combines card CSS and overrides', () => {
    const overrides = {
      bubbleColor: '#ff0000',
      textColor: null,
      accentColor: null,
      fontFamily: 'serif',
      fontSize: null,
      bubbleRadius: null,
      showAvatar: null,
      avatarPosition: null,
      customCSS: null,
    }
    const result = mergeCharacterCSS(charId, '.card { color: red; }', overrides)
    expect(result).toContain('.card { color: red; }')
    expect(result).toContain('--chatbox-bubble-bg: #ff0000')
    expect(result).toContain('--chatbox-bubble-font: serif')
  })

  it('stringifies numeric values with px properly', () => {
    const overrides = {
      bubbleColor: null,
      textColor: null,
      accentColor: null,
      fontFamily: null,
      fontSize: 14,
      bubbleRadius: 6,
      showAvatar: null,
      avatarPosition: null,
      customCSS: null,
    }
    const result = mergeCharacterCSS(charId, null, overrides)
    expect(result).toContain('--chatbox-bubble-font-size: 14px')
    expect(result).toContain('--chatbox-bubble-radius: 6px')
  })
})
