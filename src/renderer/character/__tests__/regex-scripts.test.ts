import { describe, expect, it } from 'vitest'
import {
  applyRegexScripts,
  BUILTIN_SCRIPTS,
  extractRegexScripts,
  getMergedScripts,
} from '../regex-scripts'
import type { RegexScript } from '../regex-scripts'
import type { CharacterCard } from '../types'
import { CharacterCardSchema } from '../types'

function makeCard(extensions?: Record<string, unknown>): CharacterCard {
  return CharacterCardSchema.parse({
    name: 'Test Character',
    extensions: extensions || {},
  })
}

describe('extractRegexScripts', () => {
  it('extracts non-disabled rules from valid card', () => {
    const card = makeCard({
      regex_scripts: [
        { findRegex: 'test', replaceString: 'replaced', scriptName: 'test-script' },
        { findRegex: 'disabled', replaceString: 'nope', disabled: true, scriptName: 'disabled-script' },
      ],
    })
    const scripts = extractRegexScripts(card)
    expect(scripts).toHaveLength(1)
    expect(scripts[0].findRegex).toBe('test')
    expect(scripts[0].replaceString).toBe('replaced')
  })

  it('returns empty for card without scripts', () => {
    const card = makeCard()
    expect(extractRegexScripts(card)).toEqual([])
  })

  it('returns empty for card with undefined extensions', () => {
    const card = CharacterCardSchema.parse({ name: 'Minimal' })
    expect(extractRegexScripts(card)).toEqual([])
  })

  it('filters scripts with missing findRegex or replaceString', () => {
    const card = makeCard({
      regex_scripts: [
        { findRegex: 'test', replaceString: 'ok' },
        { findRegex: '', replaceString: 'nope' },
        { replaceString: 'nope' },
        { findRegex: 'test2' },
      ],
    })
    const scripts = extractRegexScripts(card)
    expect(scripts).toHaveLength(1)
    expect(scripts[0].findRegex).toBe('test')
  })
})

describe('getMergedScripts', () => {
  it('prepends built-in rules before card rules', () => {
    const card = makeCard({
      regex_scripts: [{ findRegex: 'custom', replaceString: 'CUSTOM' }],
    })
    const merged = getMergedScripts(card)
    expect(merged.length).toBe(BUILTIN_SCRIPTS.length + 1)
    expect(merged[0]).toEqual(BUILTIN_SCRIPTS[0])
    expect(merged[BUILTIN_SCRIPTS.length].findRegex).toBe('custom')
  })

  it('returns only built-in rules when no card', () => {
    const merged = getMergedScripts(undefined)
    expect(merged).toEqual(BUILTIN_SCRIPTS)
  })
})

describe('applyRegexScripts', () => {
  it('replaces matched patterns', () => {
    const scripts: RegexScript[] = [{ findRegex: 'hello', replaceString: 'world' }]
    expect(applyRegexScripts('hello there', scripts)).toBe('world there')
  })

  it('handles capture groups ($1, $2)', () => {
    const scripts: RegexScript[] = [{ findRegex: '(foo) (bar)', replaceString: '$2 $1' }]
    expect(applyRegexScripts('foo bar', scripts)).toBe('bar foo')
  })

  it('skips invalid regex and continues', () => {
    const scripts: RegexScript[] = [
      { findRegex: '**invalid[', replaceString: 'nope' },
      { findRegex: 'valid', replaceString: 'OK' },
    ]
    const result = applyRegexScripts('valid text', scripts)
    expect(result).toBe('OK text')
  })

  it('handles empty text', () => {
    const scripts: RegexScript[] = [{ findRegex: 'x', replaceString: 'y' }]
    expect(applyRegexScripts('', scripts)).toBe('')
  })

  it('handles undefined text', () => {
    const scripts: RegexScript[] = [{ findRegex: 'x', replaceString: 'y' }]
    expect(applyRegexScripts(undefined as unknown as string, scripts)).toBe('')
  })

  it('handles empty scripts', () => {
    expect(applyRegexScripts('hello', [])).toBe('hello')
  })

  it('applies multiple scripts sequentially', () => {
    const scripts: RegexScript[] = [
      { findRegex: 'a', replaceString: 'b' },
      { findRegex: 'b', replaceString: 'c' },
    ]
    // 'abc' → 'bbc' (a→b) → 'ccc' (all b→c via global regex)
    expect(applyRegexScripts('abc', scripts)).toBe('ccc')
  })

  // Built-in rule tests
  it('built-in: <status> tag produces status placeholder data', () => {
    const scripts = [...BUILTIN_SCRIPTS]
    const result = applyRegexScripts('<status>好感度:85/100</status>', scripts)
    // Status placeholder should be resolved to a div with data-gal-status
    expect(result).toContain('gal-status')
    expect(result).toContain('data-gal-status')
    expect(result).toContain('好感度')
    expect(result).toContain('85')
    expect(result).toContain('100')
  })

  it('built-in: <scene> tag formats as location badge', () => {
    const scripts = [...BUILTIN_SCRIPTS]
    const result = applyRegexScripts('<scene>喫茶店</scene>', scripts)
    expect(result).toContain('gal-scene')
    expect(result).toContain('📍 喫茶店')
  })

  it('built-in: <CG> tag formats as clickable chip', () => {
    const scripts = [...BUILTIN_SCRIPTS]
    const result = applyRegexScripts('<CG>afternoon_cafe</CG>', scripts)
    expect(result).toContain('gal-cg')
    expect(result).toContain('data-gal-cg')
    expect(result).toContain('🎴 afternoon_cafe')
  })

  it('built-in: <marquee> tag creates danmaku container', () => {
    const scripts = [...BUILTIN_SCRIPTS]
    const result = applyRegexScripts('<marquee>好甜啊这两人</marquee>', scripts)
    expect(result).toContain('gal-danmaku')
    expect(result).toContain('gal-danmaku-scroll')
    expect(result).toContain('好甜啊这两人')
    expect(result).toContain('data-gal-danmaku-paused')
  })

  it('built-in: status tag with multiple entries separated by |', () => {
    const scripts = [...BUILTIN_SCRIPTS]
    const result = applyRegexScripts('<status>好感度:85/100|欲求:60%</status>', scripts)
    expect(result).toContain('好感度')
    expect(result).toContain('欲求')
    expect(result).toContain('85')
    expect(result).toContain('100')
    expect(result).toContain('60')
  })
})