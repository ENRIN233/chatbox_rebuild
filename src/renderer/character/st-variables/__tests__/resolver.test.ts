import { describe, it, expect, beforeEach, vi } from 'vitest'
import { resolveSTMacros } from '../resolver'
import { getSTVariableStore } from '../store'

// Mock @/storage
vi.mock('@/storage', () => ({
  default: {
    getItem: vi.fn().mockResolvedValue({ global: {} }),
    setItemNow: vi.fn().mockResolvedValue(undefined),
  },
}))

const mockCtx = {
  globalVars: {} as Record<string, string>,
  chatVars: {},
  userInput: '',
  charName: 'TestChar',
  userName: 'User',
  chatHistory: '',
}

beforeEach(async () => {
  const store = getSTVariableStore()
  store.clearChat()
  await store.clearGlobal()
  // Reset global vars in context
  mockCtx.globalVars = {}
  mockCtx.userInput = ''
  mockCtx.chatHistory = ''
})

// ── Comments ──
describe('comments', () => {
  it('strips single-line comment', async () => {
    const result = await resolveSTMacros(
      'Hello {{// this is a comment}} world',
      mockCtx,
    )
    expect(result).toBe('Hello  world')
  })

  it('strips multi-line comment', async () => {
    const result = await resolveSTMacros(
      'Before {{// line1\nline2\nline3}} After',
      mockCtx,
    )
    expect(result).toBe('Before  After')
  })

  it('strips comment with extra whitespace', async () => {
    const result = await resolveSTMacros(
      'text {{  //  comment with spaces  }} more',
      mockCtx,
    )
    expect(result).toBe('text  more')
  })

  it('does not affect non-comment double braces', async () => {
    const result = await resolveSTMacros('keep {{notacomment}}', mockCtx)
    expect(result).toBe('keep {{notacomment}}')
  })
})

// ── setglobalvar ──
describe('setglobalvar', () => {
  it('resolves to empty string and stores value', async () => {
    const result = await resolveSTMacros(
      'before{{setglobalvar::mykey::myval}}after',
      mockCtx,
    )
    expect(result).toBe('beforeafter')
    const stored = await getSTVariableStore().getGlobal('mykey')
    expect(stored).toBe('myval')
  })

  it('handles whitespace in delimiters', async () => {
    const result = await resolveSTMacros(
      '{{  setglobalvar  ::  key  ::  val  }}',
      mockCtx,
    )
    expect(result).toBe('')
  })

  it('stores trimmed key and value', async () => {
    await resolveSTMacros(
      '{{setglobalvar::  spaced-key  ::  spaced-val  }}',
      mockCtx,
    )
    const stored = await getSTVariableStore().getGlobal('spaced-key')
    expect(stored).toBe('spaced-val')
  })
})

// ── getglobalvar ──
describe('getglobalvar', () => {
  it('returns value from ctx.globalVars', async () => {
    mockCtx.globalVars['testKey'] = 'theValue'
    const result = await resolveSTMacros(
      'value: {{getglobalvar::testKey}}',
      mockCtx,
    )
    expect(result).toBe('value: theValue')
  })

  it('returns empty string for missing key', async () => {
    const result = await resolveSTMacros(
      '{{getglobalvar::nonexistent}}',
      mockCtx,
    )
    expect(result).toBe('')
  })

  it('trims key whitespace', async () => {
    mockCtx.globalVars['mykey'] = 'found'
    const result = await resolveSTMacros(
      '{{getglobalvar::  mykey  }}',
      mockCtx,
    )
    expect(result).toBe('found')
  })
})

// ── addglobalvar ──
describe('addglobalvar', () => {
  it('appends value with newline separator', async () => {
    await getSTVariableStore().setGlobal('log', 'first')
    await resolveSTMacros('{{addglobalvar::log::second}}', mockCtx)
    const stored = await getSTVariableStore().getGlobal('log')
    expect(stored).toBe('first\nsecond')
  })

  it('sets value directly when no existing value', async () => {
    await resolveSTMacros('{{addglobalvar::newkey::hello}}', mockCtx)
    const stored = await getSTVariableStore().getGlobal('newkey')
    expect(stored).toBe('hello')
  })

  it('resolves to empty string', async () => {
    const result = await resolveSTMacros(
      'a{{addglobalvar::x::y}}b',
      mockCtx,
    )
    expect(result).toBe('ab')
  })
})

// ── incglobalvar ──
describe('incglobalvar', () => {
  it('increments from 0 to 1', async () => {
    const result = await resolveSTMacros(
      'count: {{incglobalvar::counter}}',
      mockCtx,
    )
    expect(result).toBe('count: 1')
    const stored = await getSTVariableStore().getGlobal('counter')
    expect(stored).toBe('1')
  })

  it('increments existing numeric value', async () => {
    await getSTVariableStore().setGlobal('counter', '5')
    const result = await resolveSTMacros(
      '{{incglobalvar::counter}}',
      mockCtx,
    )
    expect(result).toBe('6')
  })

  it('defaults to 1 for non-numeric value', async () => {
    await getSTVariableStore().setGlobal('bad', 'abc')
    const result = await resolveSTMacros('{{incglobalvar::bad}}', mockCtx)
    expect(result).toBe('1')
  })
})

// ── setvar (chat-scoped) ──
describe('setvar', () => {
  it('resolves to empty string and stores chat variable', async () => {
    const result = await resolveSTMacros(
      'a{{setvar::chatkey::chatval}}b',
      mockCtx,
    )
    expect(result).toBe('ab')
    expect(getSTVariableStore().getChat('chatkey')).toBe('chatval')
  })

  it('overwrites existing chat variable', async () => {
    getSTVariableStore().setChat('x', 'old')
    await resolveSTMacros('{{setvar::x::new}}', mockCtx)
    expect(getSTVariableStore().getChat('x')).toBe('new')
  })
})

// ── getvar ──
describe('getvar', () => {
  it('returns chat variable when set', async () => {
    getSTVariableStore().setChat('name', 'Alice')
    const result = await resolveSTMacros('{{getvar::name}}', mockCtx)
    expect(result).toBe('Alice')
  })

  it('falls back to global variable', async () => {
    mockCtx.globalVars['fallback'] = 'globalVal'
    const result = await resolveSTMacros('{{getvar::fallback}}', mockCtx)
    expect(result).toBe('globalVal')
  })

  it('returns empty string when neither chat nor global has key', async () => {
    const result = await resolveSTMacros('{{getvar::missing}}', mockCtx)
    expect(result).toBe('')
  })

  it('chat takes priority over global', async () => {
    getSTVariableStore().setChat('dup', 'chatVal')
    mockCtx.globalVars['dup'] = 'globalVal'
    const result = await resolveSTMacros('{{getvar::dup}}', mockCtx)
    expect(result).toBe('chatVal')
  })
})

// ── addvar ──
describe('addvar', () => {
  it('appends to existing chat variable with newline separator', async () => {
    getSTVariableStore().setChat('log', 'hello')
    await resolveSTMacros('{{addvar::log::world}}', mockCtx)
    expect(getSTVariableStore().getChat('log')).toBe('hello\nworld')
  })

  it('sets directly when variable is empty', async () => {
    await resolveSTMacros('{{addvar::new::first}}', mockCtx)
    expect(getSTVariableStore().getChat('new')).toBe('first')
  })

  it('resolves to empty string', async () => {
    const result = await resolveSTMacros('x{{addvar::a::b}}y', mockCtx)
    expect(result).toBe('xy')
  })
})

// ── incvar ──
describe('incvar', () => {
  it('increments from 0 to 1', async () => {
    const result = await resolveSTMacros('{{incvar::cnt}}', mockCtx)
    expect(result).toBe('1')
    expect(getSTVariableStore().getChat('cnt')).toBe('1')
  })

  it('increments existing value', async () => {
    getSTVariableStore().setChat('cnt', '10')
    const result = await resolveSTMacros('{{incvar::cnt}}', mockCtx)
    expect(result).toBe('11')
  })

  it('defaults to 1 for non-numeric', async () => {
    getSTVariableStore().setChat('bad', 'xyz')
    const result = await resolveSTMacros('{{incvar::bad}}', mockCtx)
    expect(result).toBe('1')
  })
})

// ── random ──
describe('random', () => {
  it('picks one of the given items', async () => {
    const result = await resolveSTMacros(
      '{{random::apple::banana::cherry}}',
      mockCtx,
    )
    expect(['apple', 'banana', 'cherry']).toContain(result)
  })

  it('returns empty string for empty list', async () => {
    const result = await resolveSTMacros('{{random::}}', mockCtx)
    expect(result).toBe('')
  })
})

// ── pick (alias) ──
describe('pick', () => {
  it('picks one item from list (alias for random)', async () => {
    const result = await resolveSTMacros('{{pick::A::B::C}}', mockCtx)
    expect(['A', 'B', 'C']).toContain(result)
  })

  it('returns empty for empty list', async () => {
    const result = await resolveSTMacros('{{pick::}}', mockCtx)
    expect(result).toBe('')
  })
})

// ── roll ──
describe('roll', () => {
  it('1d6 returns number between 1 and 6', async () => {
    const result = await resolveSTMacros('{{roll::1d6}}', mockCtx)
    const num = parseInt(result, 10)
    expect(num).toBeGreaterThanOrEqual(1)
    expect(num).toBeLessThanOrEqual(6)
  })

  it('2d8 returns two comma-separated values between 1 and 8', async () => {
    const result = await resolveSTMacros('{{roll::2d8}}', mockCtx)
    const parts = result.split(', ').map(Number)
    expect(parts).toHaveLength(2)
    for (const num of parts) {
      expect(num).toBeGreaterThanOrEqual(1)
      expect(num).toBeLessThanOrEqual(8)
    }
  })

  it('caps count at 100', async () => {
    const result = await resolveSTMacros('{{roll::200d6}}', mockCtx)
    const parts = result.split(', ')
    expect(parts.length).toBeLessThanOrEqual(100)
  })
})

// ── time ──
describe('time', () => {
  it('returns a non-empty string', async () => {
    const result = await resolveSTMacros('{{time}}', mockCtx)
    expect(result.length).toBeGreaterThan(0)
  })
})

// ── date ──
describe('date', () => {
  it('returns a non-empty string', async () => {
    const result = await resolveSTMacros('{{date}}', mockCtx)
    expect(result.length).toBeGreaterThan(0)
  })
})

// ── datetime ──
describe('datetime', () => {
  it('returns a non-empty string', async () => {
    const result = await resolveSTMacros('{{datetime}}', mockCtx)
    expect(result.length).toBeGreaterThan(0)
  })
})

// ── input ──
describe('input', () => {
  it('returns userInput from context', async () => {
    mockCtx.userInput = 'Hello there'
    const result = await resolveSTMacros('You said: {{input}}', mockCtx)
    expect(result).toBe('You said: Hello there')
  })

  it('returns empty string when not set', async () => {
    const result = await resolveSTMacros('{{input}}', mockCtx)
    expect(result).toBe('')
  })
})

// ── chatHistory ──
describe('chatHistory', () => {
  it('returns chatHistory from context', async () => {
    mockCtx.chatHistory = 'some history text'
    const result = await resolveSTMacros('hist: {{chatHistory}}', mockCtx)
    expect(result).toBe('hist: some history text')
  })

  it('returns empty string when not set', async () => {
    const result = await resolveSTMacros('{{chatHistory}}', mockCtx)
    expect(result).toBe('')
  })
})

// ── case insensitivity ──
describe('case insensitivity', () => {
  it('{{RANDOM::A::B}} works same as lowercase', async () => {
    const result = await resolveSTMacros('{{RANDOM::A::B}}', mockCtx)
    expect(['A', 'B']).toContain(result)
  })

  it('{{SetGlobalVar::K::V}} works', async () => {
    await resolveSTMacros('{{SetGlobalVar::ckey::cval}}', mockCtx)
    const stored = await getSTVariableStore().getGlobal('ckey')
    expect(stored).toBe('cval')
  })

  it('{{GETVAR::key}} works', async () => {
    getSTVariableStore().setChat('key', 'val')
    const result = await resolveSTMacros('{{GETVAR::key}}', mockCtx)
    expect(result).toBe('val')
  })

  it('{{ROLL::2d4}} works', async () => {
    const result = await resolveSTMacros('{{ROLL::2d4}}', mockCtx)
    const parts = result.split(', ').map(Number)
    expect(parts).toHaveLength(2)
  })
})

// ── non-matching text ──
describe('non-matching text', () => {
  it('leaves regular text unchanged', async () => {
    const text = 'This is just normal text with no macros.'
    const result = await resolveSTMacros(text, mockCtx)
    expect(result).toBe(text)
  })

  it('leaves unmatched double braces', async () => {
    const text = '{{notamacro}}'
    const result = await resolveSTMacros(text, mockCtx)
    expect(result).toBe(text)
  })

  it('handles empty string', async () => {
    const result = await resolveSTMacros('', mockCtx)
    expect(result).toBe('')
  })
})

// ── macro in surrounding text ──
describe('macro inside larger text', () => {
  it('preserves surrounding text', async () => {
    mockCtx.globalVars['name'] = 'World'
    const result = await resolveSTMacros(
      'Hello, {{getglobalvar::name}}!',
      mockCtx,
    )
    expect(result).toBe('Hello, World!')
  })

  it('preserves text around setglobalvar', async () => {
    const result = await resolveSTMacros(
      'before{{setglobalvar::a::b}}after',
      mockCtx,
    )
    expect(result).toBe('beforeafter')
  })

  it('handles multiple macros in same text', async () => {
    mockCtx.userInput = 'hi'
    mockCtx.globalVars['g'] = 'global'
    const result = await resolveSTMacros(
      '{{input}} and {{getglobalvar::g}}',
      mockCtx,
    )
    expect(result).toBe('hi and global')
  })
})

// ── execution order: setglobalvar before getglobalvar ──
describe('execution order', () => {
  it('setglobalvar processes before getglobalvar in same text', async () => {
    // setglobalvar stores to the persistent store
    // getglobalvar reads from ctx.globalVars, not the store
    // So in this test, after setglobalvar writes to store,
    // getglobalvar should read from ctx.globalVars
    mockCtx.globalVars['temp'] = 'preset-value'
    const text =
      '{{setglobalvar::temp::setval}}{{getglobalvar::temp}}'
    const result = await resolveSTMacros(text, mockCtx)
    // setglobalvar writes to store, getglobalvar reads from ctx.globalVars
    // Since setglobalvar's side effect (store write) doesn't affect ctx.globalVars,
    // getglobalvar still reads the context value
    expect(result).toBe('preset-value')
  })
})

// ── custom macros (globalThis.__customMacros) ──
describe('custom macros', () => {
  beforeEach(() => {
    // Set up custom macros on globalThis (works in both Node.js and browser)
    ;(globalThis as any).__customMacros = {
      customName: 'CustomValue',
      anotherOne: 'AnotherValue',
    }
  })

  afterEach(() => {
    delete (globalThis as any).__customMacros
  })

  it('resolves {{customName}} from __customMacros', async () => {
    const result = await resolveSTMacros(
      'value: {{customName}}',
      mockCtx,
    )
    expect(result).toBe('value: CustomValue')
  })

  it('resolves {{anotherOne}} from __customMacros', async () => {
    const result = await resolveSTMacros('{{anotherOne}}', mockCtx)
    expect(result).toBe('AnotherValue')
  })
})
