import { describe, expect, it, beforeEach, vi } from 'vitest'
import { createVoiceStore, getVoiceStore } from '../voice-store'
import type { VoiceStore } from '../voice-store'

// Mock storage module
vi.mock('@/storage', () => {
  const store = new Map<string, unknown>()
  return {
    default: {
      getItem: vi.fn(async <T>(key: string, initial: T): Promise<T> => {
        const val = store.get(key)
        return (val !== undefined ? val : initial) as T
      }),
      setItemNow: vi.fn(async <T>(key: string, value: T): Promise<void> => {
        store.set(key, value)
      }),
      setItem: vi.fn(async <T>(key: string, value: T): Promise<void> => {
        store.set(key, value)
      }),
      setBlob: vi.fn(),
      getBlob: vi.fn(),
      delBlob: vi.fn(),
    },
  }
})

describe('VoiceStore', () => {
  let store: VoiceStore

  beforeEach(() => {
    vi.clearAllMocks()
    store = createVoiceStore()
  })

  it('returns null for a character with no config', async () => {
    const config = await store.getVoiceConfig('nonexistent-char')
    expect(config).toBeNull()
  })

  it('stores and retrieves a voice config', async () => {
    await store.setVoiceConfig('char-1', {
      voiceName: 'Google US English',
      rate: 1.0,
      pitch: 1.0,
      volume: 0.8,
      autoRead: false,
      language: 'en-US',
    })

    const config = await store.getVoiceConfig('char-1')
    expect(config).not.toBeNull()
    expect(config!.voiceName).toBe('Google US English')
    expect(config!.rate).toBe(1.0)
    expect(config!.pitch).toBe(1.0)
    expect(config!.volume).toBe(0.8)
    expect(config!.autoRead).toBe(false)
    expect(config!.language).toBe('en-US')
  })

  it('overwrites an existing config', async () => {
    await store.setVoiceConfig('char-1', {
      voiceName: 'Voice A',
      rate: 1.0,
      pitch: 1.0,
      volume: 0.5,
      autoRead: false,
      language: null,
    })

    await store.setVoiceConfig('char-1', {
      voiceName: 'Voice B',
      rate: 1.5,
      pitch: 1.2,
      volume: 0.9,
      autoRead: true,
      language: 'zh-CN',
    })

    const config = await store.getVoiceConfig('char-1')
    expect(config!.voiceName).toBe('Voice B')
    expect(config!.rate).toBe(1.5)
    expect(config!.pitch).toBe(1.2)
    expect(config!.volume).toBe(0.9)
    expect(config!.autoRead).toBe(true)
    expect(config!.language).toBe('zh-CN')
  })

  it('deletes a voice config', async () => {
    await store.setVoiceConfig('char-1', {
      voiceName: 'Test',
      rate: 1.0,
      pitch: 1.0,
      volume: 1.0,
      autoRead: false,
      language: null,
    })

    await store.deleteVoiceConfig('char-1')
    const config = await store.getVoiceConfig('char-1')
    expect(config).toBeNull()
  })

  it('handles multiple characters independently', async () => {
    await store.setVoiceConfig('char-a', {
      voiceName: 'Voice A',
      rate: 0.5,
      pitch: 0.5,
      volume: 0.3,
      autoRead: true,
      language: 'ja-JP',
    })

    await store.setVoiceConfig('char-b', {
      voiceName: 'Voice B',
      rate: 2.0,
      pitch: 1.5,
      volume: 0.7,
      autoRead: false,
      language: null,
    })

    const configA = await store.getVoiceConfig('char-a')
    const configB = await store.getVoiceConfig('char-b')

    expect(configA!.voiceName).toBe('Voice A')
    expect(configA!.rate).toBe(0.5)
    expect(configB!.voiceName).toBe('Voice B')
    expect(configB!.rate).toBe(2.0)
  })

  it('getVoiceStore returns a singleton', () => {
    const instance1 = getVoiceStore()
    const instance2 = getVoiceStore()
    expect(instance1).toBe(instance2)
  })
})
