import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createMessageStyleStore } from '../store'

vi.mock('@/storage', () => ({
  default: {
    getItem: vi.fn(),
    setItemNow: vi.fn(),
  },
}))

import storage from '@/storage'
const mockStorage = vi.mocked(storage)

describe('messageStyleStore', () => {
  let store: ReturnType<typeof createMessageStyleStore>

  beforeEach(() => {
    vi.clearAllMocks()
    store = createMessageStyleStore()
  })

  it('getStyle returns null when no style exists', async () => {
    mockStorage.getItem.mockResolvedValue({})
    const result = await store.getStyle('char-1')
    expect(result).toBeNull()
  })

  it('getStyle returns the stored style', async () => {
    const existingStyle = {
      characterId: 'char-1',
      style: {
        bubbleColor: '#ff0000',
        textColor: null,
        accentColor: null,
        fontFamily: null,
        fontSize: null,
        bubbleRadius: null,
        showAvatar: null,
        avatarPosition: null,
        customCSS: null,
      },
      updatedAt: 1234567890,
    }
    mockStorage.getItem.mockResolvedValue({ 'char-1': existingStyle })
    const result = await store.getStyle('char-1')
    expect(result).not.toBeNull()
    expect(result!.bubbleColor).toBe('#ff0000')
    expect(result!.textColor).toBeNull()
  })

  it('setStyle saves a parsed style to storage', async () => {
    mockStorage.getItem.mockResolvedValue({})
    await store.setStyle('char-1', {
      bubbleColor: '#00ff00',
      textColor: null,
      accentColor: null,
      fontFamily: null,
      fontSize: null,
      bubbleRadius: null,
      showAvatar: null,
      avatarPosition: null,
      customCSS: null,
    })
    expect(mockStorage.setItemNow).toHaveBeenCalledTimes(1)
    const [key, data] = mockStorage.setItemNow.mock.calls[0] as [string, any]
    expect(key).toBe('character_message_styles')
    expect(data['char-1']).toBeDefined()
    expect(data['char-1'].style.bubbleColor).toBe('#00ff00')
    expect(data['char-1'].characterId).toBe('char-1')
    expect(typeof data['char-1'].updatedAt).toBe('number')
  })

  it('setStyle overwrites existing style', async () => {
    const existingStyle = {
      characterId: 'char-1',
      style: {
        bubbleColor: '#ff0000',
        textColor: null,
        accentColor: null,
        fontFamily: null,
        fontSize: null,
        bubbleRadius: null,
        showAvatar: null,
        avatarPosition: null,
        customCSS: null,
      },
      updatedAt: 100,
    }
    mockStorage.getItem.mockResolvedValue({ 'char-1': existingStyle })
    await store.setStyle('char-1', {
      bubbleColor: '#0000ff',
      textColor: null,
      accentColor: null,
      fontFamily: null,
      fontSize: null,
      bubbleRadius: null,
      showAvatar: null,
      avatarPosition: null,
      customCSS: null,
    })
    expect(mockStorage.setItemNow).toHaveBeenCalledTimes(1)
    const [key, data] = mockStorage.setItemNow.mock.calls[0] as [string, any]
    expect(data['char-1'].style.bubbleColor).toBe('#0000ff')
    expect(data['char-1'].updatedAt).toBeGreaterThan(100)
  })

  it('deleteStyle removes the entry from storage', async () => {
    mockStorage.getItem.mockResolvedValue({
      'char-1': {
        characterId: 'char-1',
        style: { bubbleColor: '#ff0000' },
        updatedAt: 100,
      },
      'char-2': {
        characterId: 'char-2',
        style: { bubbleColor: '#00ff00' },
        updatedAt: 200,
      },
    })
    await store.deleteStyle('char-1')
    expect(mockStorage.setItemNow).toHaveBeenCalledTimes(1)
    const [key, data] = mockStorage.setItemNow.mock.calls[0] as [string, any]
    expect(data['char-1']).toBeUndefined()
    expect(data['char-2']).toBeDefined()
  })

  it('deleteStyle does nothing when characterId does not exist', async () => {
    mockStorage.getItem.mockResolvedValue({})
    await store.deleteStyle('nonexistent')
    expect(mockStorage.setItemNow).toHaveBeenCalledTimes(1)
    const [key, data] = mockStorage.setItemNow.mock.calls[0] as [string, any]
    expect(data).toEqual({})
  })
})
