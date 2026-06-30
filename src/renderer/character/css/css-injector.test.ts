// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  sanitizeCSS,
  injectCharacterCSS,
  removeCharacterCSS,
} from './css-injector'

describe('sanitizeCSS', () => {
  it('removes @import rules', () => {
    const css = '@import url("https://evil.com/xss.css"); .test { color: red; }'
    const result = sanitizeCSS(css)
    expect(result).not.toContain('@import')
    expect(result).toContain('color: red')
  })

  it('removes position:fixed rules', () => {
    const css = '.msg { position: fixed; top: 0; }'
    const result = sanitizeCSS(css)
    expect(result).not.toContain('position')
  })

  it('allows safe color and font properties', () => {
    const css = '.msg { color: #ff0000; background: #000; font-size: 16px; }'
    const result = sanitizeCSS(css)
    expect(result).toContain('color')
    expect(result).toContain('background')
    expect(result).toContain('font-size')
  })

  it('removes url() calls (potential XSS)', () => {
    const css = '.msg { background: url("https://evil.com/xss"); }'
    const result = sanitizeCSS(css)
    expect(result).not.toContain('url(')
  })
})

describe('injectCharacterCSS / removeCharacterCSS', () => {
  beforeEach(() => {
    document.querySelectorAll('[data-character-css]').forEach((el) => el.remove())
  })

  it('injects a style tag scoped to character ID', () => {
    injectCharacterCSS('char-1', '.test { color: blue; }')
    const style = document.querySelector('style[data-character-css="char-1"]')
    expect(style).toBeDefined()
    expect(style?.textContent).toContain('.test { color: blue; }')
  })

  it('removes the style tag on cleanup', () => {
    injectCharacterCSS('char-1', '.test { color: blue; }')
    removeCharacterCSS('char-1')
    const style = document.querySelector('style[data-character-css="char-1"]')
    expect(style).toBeNull()
  })

  it('replaces existing style on re-injection', () => {
    injectCharacterCSS('char-1', '.test { color: red; }')
    injectCharacterCSS('char-1', '.test { color: blue; }')
    const styles = document.querySelectorAll('style[data-character-css="char-1"]')
    expect(styles).toHaveLength(1)
    expect(styles[0].textContent).toContain('blue')
  })
})
