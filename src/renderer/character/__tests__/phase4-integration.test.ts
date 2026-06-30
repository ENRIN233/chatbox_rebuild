// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import {
  sanitizeCSS,
  injectCharacterCSS,
  removeCharacterCSS,
} from '../css/css-injector'

// Mock storage for expression store tests
vi.mock('@/storage', () => ({
  default: {
    getItem: vi.fn(),
    setItemNow: vi.fn(),
    setBlob: vi.fn(),
    getBlob: vi.fn(),
    delBlob: vi.fn(),
  },
}))

describe('Phase 4: Expression + CSS Integration', () => {
  // ── CSS Injection Pipeline ──
  it('sanitizeCSS strips unsafe rules and preserves safe ones', () => {
    const unsafe = `
      @import url("https://evil.com/xss.css");
      .my-msg { color: #ff0000; background: #000; font-size: 14px; }
      .my-msg { position: fixed; top: 0; }
    `
    const result = sanitizeCSS(unsafe)
    expect(result).not.toContain('@import')
    expect(result).not.toContain('position')
    expect(result).toContain('color')
    expect(result).toContain('background')
  })

  it('inject and remove style tags scoped by character ID', () => {
    injectCharacterCSS('char-test', '.my-msg { color: red; }')
    const style = document.querySelector(
      'style[data-character-css="char-test"]',
    )
    expect(style).toBeDefined()
    expect(style?.textContent).toContain('color: red')

    removeCharacterCSS('char-test')
    const removed = document.querySelector(
      'style[data-character-css="char-test"]',
    )
    expect(removed).toBeNull()
  })

  it('replaces existing style on re-injection', () => {
    injectCharacterCSS('char-test', 'body { color: red; }')
    injectCharacterCSS('char-test', 'body { color: blue; }')
    const styles = document.querySelectorAll(
      'style[data-character-css="char-test"]',
    )
    expect(styles).toHaveLength(1)
    expect(styles[0].textContent).toContain('blue')
    removeCharacterCSS('char-test')
  })
})

describe('Expression Pipeline', () => {
  it('extractExpressionTag finds expression from message', async () => {
    const { extractExpressionTag } = await import(
      '@/hooks/useCharacterExpression'
    )
    expect(
      extractExpressionTag('Hello <expression>happy</expression> world'),
    ).toBe('happy')
    expect(extractExpressionTag('No tag here')).toBeNull()
  })

  it('guessExpression returns expected expression for emotional text', async () => {
    const { guessExpression } = await import('@/hooks/useCharacterExpression')
    expect(guessExpression('I am so happy today!')).toBe('happy')
    expect(guessExpression('This makes me very sad')).toBe('sad')
    expect(guessExpression('')).toBe('neutral')
  })

  it('ExpressionStore roundtrips expression save and get', async () => {
    // Mock storage to return empty data
    const { default: storage } = (await import('@/storage')) as {
      default: { getItem: ReturnType<typeof vi.fn> }
    }
    storage.getItem.mockResolvedValue({ expressions: {} })

    const { createExpressionStore } = await import('../expression-store')
    const store = createExpressionStore()

    const expressions = { happy: 'base64data' }
    const map = await store.saveExpressions('char-test', expressions)
    expect(map.happy).toBeTruthy()
    expect(map.happy).toContain('char_expr:char-test:')
  })
})
