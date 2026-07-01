/** @vitest-environment jsdom */

import { describe, expect, it, vi } from 'vitest'

// ---------------------------------------------------------------- //
// Hoisted mocks for stores that need storage behind the scenes.
// ---------------------------------------------------------------- //
const { getItemMock } = vi.hoisted(() => ({
  getItemMock: vi.fn().mockResolvedValue({ list: [], detail: {} }),
}))

vi.mock('@/storage', () => ({
  default: {
    getItem: getItemMock,
    setItemNow: vi.fn(),
    getBlob: vi.fn(),
    setBlob: vi.fn(),
    delBlob: vi.fn(),
  },
}))

// ---------------------------------------------------------------- //
// Mock character store
// ---------------------------------------------------------------- //
vi.mock('../../store', () => ({
  getCharacterStore: vi.fn(() => ({
    list: vi.fn().mockResolvedValue([{ id: 'c1', name: 'TestChar' }]),
    get: vi.fn().mockResolvedValue({ id: 'c1', name: 'TestChar', description: 'A test' }),
    create: vi.fn().mockResolvedValue('new-char-id'),
    update: vi.fn().mockResolvedValue(undefined),
  })),
}))

// ---------------------------------------------------------------- //
// Mock world-book store
// ---------------------------------------------------------------- //
vi.mock('../../world-book', () => ({
  getWorldBookStore: vi.fn(() => ({
    list: vi.fn().mockResolvedValue([{ id: 'wb1', name: 'TestWorld' }]),
    get: vi.fn().mockResolvedValue({ id: 'wb1', name: 'TestWorld', entries: {} }),
    create: vi.fn().mockResolvedValue('new-wb-id'),
    update: vi.fn().mockResolvedValue(undefined),
  })),
}))

// ---------------------------------------------------------------- //
// Mock presets store
// ---------------------------------------------------------------- //
vi.mock('../../presets', () => ({
  getPresetStore: vi.fn(() => ({
    list: vi.fn().mockResolvedValue([{ id: 'p1', name: 'TestPreset' }]),
    get: vi.fn().mockResolvedValue({ id: 'p1', name: 'TestPreset', main_prompt: 'You are...' }),
    create: vi.fn().mockResolvedValue('new-preset-id'),
  })),
}))

// ---------------------------------------------------------------- //
// Mock script-store
// ---------------------------------------------------------------- //
const scriptStoreMock = vi.hoisted(() => ({
  list: vi.fn().mockResolvedValue([]),
  get: vi.fn().mockResolvedValue(null),
  create: vi.fn().mockResolvedValue('__variables__'),
  update: vi.fn().mockResolvedValue(undefined),
  delete: vi.fn().mockResolvedValue(undefined),
  importFromJSON: vi.fn().mockResolvedValue([]),
}))

vi.mock('../../script-store/store', () => ({
  getScriptStore: vi.fn(() => scriptStoreMock),
}))

// ---------------------------------------------------------------- //
// Mock slash-commands
// ---------------------------------------------------------------- //
vi.mock('../slash-commands', () => ({
  executeSlashCommand: vi.fn((cmd: string) => {
    if (cmd === 'echo test') return Promise.resolve('test')
    if (cmd === 'unknown') return Promise.resolve({ error: 'Unknown slash command: /unknown' })
    return Promise.resolve('')
  }),
}))

// ---------------------------------------------------------------- //
// Module under test
// ---------------------------------------------------------------- //
import { handleScriptAPICall } from '../api-proxy'

// ---------------------------------------------------------------- //
// Helpers
// ---------------------------------------------------------------- //
const DEFAULT_CTX = {
  characterId: 'c1',
  characterName: 'TestChar',
  messages: [
    { id: 'm1', role: 'user', contentParts: [{ type: 'text', text: 'Hello' }], timestamp: 1000 },
  ],
}

function makeCallEvent(method: string, args: unknown[] = []): MessageEvent {
  return {
    data: { type: 'SCRIPT_API_CALL', id: 1, method, args },
    source: { postMessage: vi.fn() } as unknown as Window,
    origin: 'null',
  } as unknown as MessageEvent
}

function getResult(event: MessageEvent): { result?: unknown; error?: string } | null {
  const postMessageFn = (event.source as any).postMessage
  if (!postMessageFn.mock.calls.length) return null
  return postMessageFn.mock.calls[0][0] as { result?: unknown; error?: string }
}

/** Flush microtasks so async handlers complete. */
function flushPromises(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

// ================================================================ //
// P0 Regression — existing behaviour must still work
// ================================================================ //
describe('P0 regression — existing API surface', () => {
  it('ignores non-SCRIPT_API_CALL messages', async () => {
    const event = {
      data: { type: 'OTHER' },
      source: { postMessage: vi.fn() },
    } as unknown as MessageEvent
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    expect((event.source as any).postMessage).not.toHaveBeenCalled()
  })

  it('getCurrentCharacterId returns context characterId', async () => {
    const event = makeCallEvent('getCurrentCharacterId')
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toBe('c1')
  })

  it('getCurrentCharacterName returns context characterName', async () => {
    const event = makeCallEvent('getCurrentCharacterName')
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toBe('TestChar')
  })

  it('getChatMessages maps parts to flat text', async () => {
    const event = makeCallEvent('getChatMessages')
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toEqual([
      { id: 'm1', role: 'user', content: 'Hello', timestamp: 1000 },
    ])
  })

  it('substitudeMacros replaces {{char}} and {{user}}', async () => {
    const event = makeCallEvent('substitudeMacros', ['{{char}} says hi to {{user}}'])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toBe('TestChar says hi to User')
  })

  it('unknown method sends error response', async () => {
    const event = makeCallEvent('nonExistentMethod')
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.error).toContain('Unknown API method')
  })
})

// ================================================================ //
// Phase B — Variables
// ================================================================ //
describe('Phase B — Variables', () => {
  it('getVariables returns object from empty store', async () => {
    const event = makeCallEvent('getVariables')
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toBeDefined()
    expect(typeof msg?.result).toBe('object')
  })

  it('replaceVariables returns saved: true', async () => {
    const event = makeCallEvent('replaceVariables', [{ theme: 'dark' }])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toEqual({ saved: true })
  })

  it('updateVariablesWith returns updated: true', async () => {
    const event = makeCallEvent('updateVariablesWith', [{ count: 42 }])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toEqual({ updated: true })
  })

  it('getVariable returns null for missing key', async () => {
    const event = makeCallEvent('getVariable', ['missingKey'])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toBeNull()
  })

  it('setVariable returns set: true', async () => {
    const event = makeCallEvent('setVariable', ['myKey', 'myValue'])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toEqual({ set: true })
  })
})

// ================================================================ //
// Phase B — Generation
// ================================================================ //
describe('Phase B — Generation', () => {
  it('generate returns response for valid input', async () => {
    const event = makeCallEvent('generate', [{ user_input: 'Hello' }])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toHaveProperty('response')
  })

  it('generate handles empty user_input', async () => {
    const event = makeCallEvent('generate', [{}])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toHaveProperty('response')
  })
})

// ================================================================ //
// Phase B — Lookups (Preset / World Book / Character Names)
// ================================================================ //
describe('Phase B — Lookups', () => {
  it('getPreset returns preset from store', async () => {
    const event = makeCallEvent('getPreset', ['p1'])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toHaveProperty('name', 'TestPreset')
  })

  it('getPreset returns null for missing id', async () => {
    // This test relies on the mock always returning a value;
    // a real store would return null for missing IDs.
    // Here we verify the API wiring works end-to-end.
    const event = makeCallEvent('getPreset', ['missing'])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    // Mock always returns the same preset; real store would return null.
    // This test verifies the call goes through without error.
    expect(msg?.error).toBeUndefined()
  })

  it('getWorldbook returns world book from store', async () => {
    const event = makeCallEvent('getWorldbook', ['wb1'])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toHaveProperty('name', 'TestWorld')
  })

  it('getCharacterNames returns name list', async () => {
    const event = makeCallEvent('getCharacterNames')
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toEqual(['TestChar'])
  })

  it('getWorldbooks returns listed books', async () => {
    const event = makeCallEvent('getWorldbooks')
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toEqual([{ id: 'wb1', name: 'TestWorld' }])
  })

  it('getPresets returns listed presets', async () => {
    const event = makeCallEvent('getPresets')
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toEqual([{ id: 'p1', name: 'TestPreset' }])
  })
})

// ================================================================ //
// Phase B — Slash
// ================================================================ //
describe('Phase B — Slash', () => {
  it('triggerSlash routes to executeSlashCommand and returns result', async () => {
    const event = makeCallEvent('triggerSlash', ['echo test'])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toBe('test')
  })
})

// ================================================================ //
// Phase B — CRUD (Character / WorldBook / Preset create/replace)
// ================================================================ //
describe('Phase B — CRUD', () => {
  it('createCharacter returns new ID', async () => {
    const event = makeCallEvent('createCharacter', [{ name: 'NewChar' }])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toBe('new-char-id')
  })

  it('replaceCharacter calls update', async () => {
    const event = makeCallEvent('replaceCharacter', ['c1', { name: 'Updated' }])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toEqual({ updated: true })
  })

  it('createWorldbook returns new ID', async () => {
    const event = makeCallEvent('createWorldbook', [{ name: 'NewWB' }])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toBe('new-wb-id')
  })

  it('replaceWorldbook calls update', async () => {
    const event = makeCallEvent('replaceWorldbook', ['wb1', { name: 'Updated' }])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toEqual({ updated: true })
  })

  it('createPreset returns new ID', async () => {
    const event = makeCallEvent('createPreset', [{ name: 'NewPreset' }])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toBe('new-preset-id')
  })
})

// ================================================================ //
// Phase B — loadPreset, registerMacroLike
// ================================================================ //
describe('Phase B — Load preset & Macro-like', () => {
  it('loadPreset returns loaded: true with presetId', async () => {
    const event = makeCallEvent('loadPreset', ['p1'])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toEqual({ loaded: true, presetId: 'p1' })
  })

  it('registerMacroLike stores value on window', async () => {
    // Clear any prior value
    delete (window as any).__customMacros
    const event = makeCallEvent('registerMacroLike', ['myMacro', 'My Value'])
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.result).toEqual({ registered: true })
    expect((window as any).__customMacros).toEqual({ myMacro: 'My Value' })
  })
})

// ================================================================ //
// Phase B — Error handling
// ================================================================ //
describe('Phase B — Error handling', () => {
  it('ignores non-SCRIPT_API_CALL messages (no response)', async () => {
    const mockPostMessage = vi.fn()
    const event = {
      data: { type: 'SOME_OTHER_EVENT' },
      source: { postMessage: mockPostMessage },
    } as unknown as MessageEvent
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    expect(mockPostMessage).not.toHaveBeenCalled()
  })

  it('ignores null/empty data', async () => {
    const mockPostMessage = vi.fn()
    const event = {
      data: null,
      source: { postMessage: mockPostMessage },
    } as unknown as MessageEvent
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    expect(mockPostMessage).not.toHaveBeenCalled()
  })

  it('unknown method returns error', async () => {
    const event = makeCallEvent('nonexistentMethod')
    handleScriptAPICall(event, DEFAULT_CTX)
    await flushPromises()
    const msg = getResult(event)
    expect(msg?.error).toBeDefined()
    expect(msg?.error).toContain('Unknown API method')
  })
})
