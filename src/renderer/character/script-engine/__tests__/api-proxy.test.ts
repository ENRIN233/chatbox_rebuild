/** @vitest-environment jsdom */

import { describe, expect, it, vi } from 'vitest'

// Mock @/storage so getCharacterStore() can be instantiated in test #10.
// Use vi.hoisted() so the mock functions are available at hoist time and
// getItem returns a valid empty store shape by default.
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

import { handleScriptAPICall } from '../api-proxy'

const defaultSessionContext = {
  characterId: 'char-1',
  characterName: 'TestCharacter',
  messages: [] as Array<{
    id: string
    role: string
    contentParts?: Array<{ type: string; text?: string }>
    timestamp: number
  }>,
}

function createFakeMessageEvent(
  data: unknown,
  source: { postMessage: ReturnType<typeof vi.fn> } = { postMessage: vi.fn() }
): MessageEvent {
  return {
    data,
    source,
  } as unknown as MessageEvent
}

/**
 * Flush all pending microtasks so that .then()/.catch() callbacks on
 * executeAPIMethod's async return fire and postMessage is called.
 * Uses setTimeout to schedule a macrotask, which runs after all microtasks
 * in the queue have been drained.
 */
function flushPromises(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

describe('handleScriptAPICall', () => {
  it('ignores non-SCRIPT_API_CALL messages', async () => {
    const mockPostMessage = vi.fn()
    const event = createFakeMessageEvent(
      { type: 'OTHER_MESSAGE', id: 1, method: 'foo', args: [] },
      { postMessage: mockPostMessage }
    )

    handleScriptAPICall(event, defaultSessionContext)

    await flushPromises()
    expect(mockPostMessage).not.toHaveBeenCalled()
  })

  it('ignores null/empty data', async () => {
    const mockPostMessage = vi.fn()
    const event = createFakeMessageEvent(null, { postMessage: mockPostMessage })

    handleScriptAPICall(event, defaultSessionContext)

    await flushPromises()
    expect(mockPostMessage).not.toHaveBeenCalled()
  })

  it('getCurrentCharacterId returns context characterId', async () => {
    const mockPostMessage = vi.fn()
    const event = createFakeMessageEvent(
      { type: 'SCRIPT_API_CALL', id: 1, method: 'getCurrentCharacterId', args: [] },
      { postMessage: mockPostMessage }
    )

    handleScriptAPICall(event, { ...defaultSessionContext, characterId: 'char-42' })

    await flushPromises()
    expect(mockPostMessage).toHaveBeenCalledWith(
      { type: 'SCRIPT_API_RESULT', id: 1, result: 'char-42', error: undefined },
      '*'
    )
  })

  it('getCurrentCharacterName returns context characterName', async () => {
    const mockPostMessage = vi.fn()
    const event = createFakeMessageEvent(
      { type: 'SCRIPT_API_CALL', id: 2, method: 'getCurrentCharacterName', args: [] },
      { postMessage: mockPostMessage }
    )

    handleScriptAPICall(event, { ...defaultSessionContext, characterName: 'Alice' })

    await flushPromises()
    expect(mockPostMessage).toHaveBeenCalledWith(
      { type: 'SCRIPT_API_RESULT', id: 2, result: 'Alice', error: undefined },
      '*'
    )
  })

  it('getCurrentCharacterId returns null when no characterId', async () => {
    const mockPostMessage = vi.fn()
    const event = createFakeMessageEvent(
      { type: 'SCRIPT_API_CALL', id: 3, method: 'getCurrentCharacterId', args: [] },
      { postMessage: mockPostMessage }
    )

    handleScriptAPICall(event, { ...defaultSessionContext, characterId: undefined })

    await flushPromises()
    expect(mockPostMessage).toHaveBeenCalledWith(
      { type: 'SCRIPT_API_RESULT', id: 3, result: null, error: undefined },
      '*'
    )
  })

  it('substitudeMacros replaces {{user}} and {{char}}', async () => {
    const mockPostMessage = vi.fn()
    const event = createFakeMessageEvent(
      { type: 'SCRIPT_API_CALL', id: 4, method: 'substitudeMacros', args: ['Hello {{user}}, I am {{char}}'] },
      { postMessage: mockPostMessage }
    )

    handleScriptAPICall(event, { ...defaultSessionContext, characterName: 'Alice' })

    await flushPromises()
    expect(mockPostMessage).toHaveBeenCalledWith(
      { type: 'SCRIPT_API_RESULT', id: 4, result: 'Hello User, I am Alice', error: undefined },
      '*'
    )
  })

  it('getChatMessages returns mapped message array', async () => {
    const mockPostMessage = vi.fn()
    const event = createFakeMessageEvent(
      { type: 'SCRIPT_API_CALL', id: 5, method: 'getChatMessages', args: [] },
      { postMessage: mockPostMessage }
    )

    const messages = [
      { id: 'msg-1', role: 'user', contentParts: [{ type: 'text', text: 'Hello' }], timestamp: 1000 },
      { id: 'msg-2', role: 'assistant', contentParts: [{ type: 'text', text: 'Hi there!' }], timestamp: 2000 },
      { id: 'msg-3', role: 'system', contentParts: [{ type: 'text', text: 'System prompt' }], timestamp: 500 },
    ]

    handleScriptAPICall(event, { ...defaultSessionContext, messages })

    await flushPromises()
    expect(mockPostMessage).toHaveBeenCalledWith(
      {
        type: 'SCRIPT_API_RESULT',
        id: 5,
        result: [
          { id: 'msg-1', role: 'user', content: 'Hello', timestamp: 1000 },
          { id: 'msg-2', role: 'assistant', content: 'Hi there!', timestamp: 2000 },
          { id: 'msg-3', role: 'system', content: 'System prompt', timestamp: 500 },
        ],
        error: undefined,
      },
      '*'
    )
  })

  it('generate dispatches script:generate event and returns acknowledgment', async () => {
    const mockPostMessage = vi.fn()
    const event = createFakeMessageEvent(
      { type: 'SCRIPT_API_CALL', id: 6, method: 'generate', args: [{ user_input: 'Hello' }] },
      { postMessage: mockPostMessage }
    )

    handleScriptAPICall(event, defaultSessionContext)

    await flushPromises()
    expect(mockPostMessage).toHaveBeenCalledWith(
      {
        type: 'SCRIPT_API_RESULT',
        id: 6,
        result: { response: '[Script generation dispatched]' },
        error: undefined,
      },
      '*'
    )
  })

  it('unknown method sends error response', async () => {
    const mockPostMessage = vi.fn()
    const event = createFakeMessageEvent(
      { type: 'SCRIPT_API_CALL', id: 7, method: 'nonExistentMethod', args: [] },
      { postMessage: mockPostMessage }
    )

    handleScriptAPICall(event, defaultSessionContext)

    await flushPromises()
    expect(mockPostMessage).toHaveBeenCalledWith(
      { type: 'SCRIPT_API_RESULT', id: 7, result: undefined, error: 'Unknown API method: nonExistentMethod' },
      '*'
    )
  })

  it('getCharacter returns null for nonexistent id', async () => {
    const mockPostMessage = vi.fn()
    const event = createFakeMessageEvent(
      { type: 'SCRIPT_API_CALL', id: 8, method: 'getCharacter', args: ['nonexistent-id'] },
      { postMessage: mockPostMessage }
    )

    handleScriptAPICall(event, defaultSessionContext)

    await flushPromises()
    expect(mockPostMessage).toHaveBeenCalledWith(
      { type: 'SCRIPT_API_RESULT', id: 8, result: null, error: undefined },
      '*'
    )
  })
})