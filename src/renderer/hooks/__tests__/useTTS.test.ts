/**
 * @vitest-environment jsdom
 */
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { renderHook, act, cleanup } from '@testing-library/react'
import { useTTS } from '../useTTS'

// Mock Web Speech API
const mockSpeak = vi.fn()
const mockCancel = vi.fn()
const mockPause = vi.fn()
const mockResume = vi.fn()
const mockGetVoices = vi.fn().mockReturnValue([])

// Track created utterances for inspection
const createdUtterances: Array<Record<string, any>> = []

beforeEach(() => {
  createdUtterances.length = 0

  // Proper constructor mock for SpeechSynthesisUtterance
  const MockUtterance = vi.fn().mockImplementation(function (this: any, text: string) {
    this.text = text
    this.voice = null
    this.rate = 1
    this.pitch = 1
    this.volume = 1
    this.lang = ''
    this.onstart = null
    this.onend = null
    this.onerror = null
    createdUtterances.push(this)
  })

  ;(globalThis as any).speechSynthesis = {
    speak: mockSpeak,
    cancel: mockCancel,
    pause: mockPause,
    resume: mockResume,
    getVoices: mockGetVoices,
  }
  ;(globalThis as any).SpeechSynthesisUtterance = MockUtterance
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  delete (globalThis as any).speechSynthesis
  delete (globalThis as any).SpeechSynthesisUtterance
})

describe('useTTS', () => {
  it('returns isSupported=true when speechSynthesis exists', () => {
    const { result } = renderHook(() => useTTS())
    expect(result.current.isSupported).toBe(true)
  })

  it('returns isSupported=false when speechSynthesis is missing', () => {
    delete (globalThis as any).speechSynthesis
    const { result } = renderHook(() => useTTS())
    expect(result.current.isSupported).toBe(false)
  })

  it('starts with isPlaying=false, isPaused=false, currentMessageId=null', () => {
    const { result } = renderHook(() => useTTS())
    expect(result.current.isPlaying).toBe(false)
    expect(result.current.isPaused).toBe(false)
    expect(result.current.currentMessageId).toBeNull()
  })

  it('speak creates an utterance and calls speechSynthesis.speak', () => {
    const { result } = renderHook(() => useTTS())

    act(() => {
      result.current.speak('Hello world', 'msg-1', {
        voiceName: null,
        rate: 1.0,
        pitch: 1.0,
        volume: 0.8,
        autoRead: false,
        language: null,
      })
    })

    expect(createdUtterances[0].text).toBe('Hello world')
    expect(mockSpeak).toHaveBeenCalled()
  })

  it('speak sets isPlaying=true and currentMessageId', () => {
    const { result } = renderHook(() => useTTS())

    act(() => {
      result.current.speak('Hello', 'msg-1', {
        voiceName: null,
        rate: 1.0,
        pitch: 1.0,
        volume: 0.5,
        autoRead: false,
        language: null,
      })
    })

    // Trigger the onstart callback
    act(() => {
      createdUtterances[0].onstart()
    })

    expect(result.current.isPlaying).toBe(true)
    expect(result.current.currentMessageId).toBe('msg-1')
  })

  it('stop calls speechSynthesis.cancel and resets state', () => {
    const { result } = renderHook(() => useTTS())

    act(() => {
      result.current.speak('Hello', 'msg-1', {
        voiceName: null,
        rate: 1.0,
        pitch: 1.0,
        volume: 0.5,
        autoRead: false,
        language: null,
      })
    })

    act(() => {
      createdUtterances[0].onstart()
    })

    act(() => {
      result.current.stop()
    })

    expect(mockCancel).toHaveBeenCalled()
    expect(result.current.isPlaying).toBe(false)
    expect(result.current.isPaused).toBe(false)
    expect(result.current.currentMessageId).toBeNull()
  })

  it('pause calls speechSynthesis.pause and sets isPaused=true', () => {
    const { result } = renderHook(() => useTTS())

    act(() => {
      result.current.speak('Hello', 'msg-1', {
        voiceName: null,
        rate: 1.0,
        pitch: 1.0,
        volume: 0.5,
        autoRead: false,
        language: null,
      })
    })

    act(() => {
      createdUtterances[0].onstart()
    })

    act(() => {
      result.current.pause()
    })

    expect(mockPause).toHaveBeenCalled()
    expect(result.current.isPaused).toBe(true)
  })

  it('resume calls speechSynthesis.resume and sets isPaused=false', () => {
    const { result } = renderHook(() => useTTS())

    act(() => {
      result.current.speak('Hello', 'msg-1', {
        voiceName: null,
        rate: 1.0,
        pitch: 1.0,
        volume: 0.5,
        autoRead: false,
        language: null,
      })
    })

    act(() => {
      result.current.pause()
    })

    act(() => {
      result.current.resume()
    })

    expect(mockResume).toHaveBeenCalled()
    expect(result.current.isPaused).toBe(false)
  })

  it('applies voice config to the utterance', () => {
    const { result } = renderHook(() => useTTS())

    act(() => {
      result.current.speak('Test', 'msg-1', {
        voiceName: 'Google US English',
        rate: 1.5,
        pitch: 1.2,
        volume: 0.7,
        autoRead: false,
        language: 'en-US',
      })
    })

    const utterance = createdUtterances[0]
    expect(utterance.rate).toBe(1.5)
    expect(utterance.pitch).toBe(1.2)
    expect(utterance.volume).toBe(0.7)
    expect(utterance.lang).toBe('en-US')
  })

  it('cleans up on unmount by cancelling speech', () => {
    const { result, unmount } = renderHook(() => useTTS())

    act(() => {
      result.current.speak('Hello', 'msg-1', {
        voiceName: null,
        rate: 1.0,
        pitch: 1.0,
        volume: 0.5,
        autoRead: false,
        language: null,
      })
    })

    unmount()

    expect(mockCancel).toHaveBeenCalled()
  })

  it('speak stops previous speech before starting new one', () => {
    const { result } = renderHook(() => useTTS())

    act(() => {
      result.current.speak('First', 'msg-1', {
        voiceName: null,
        rate: 1.0,
        pitch: 1.0,
        volume: 0.5,
        autoRead: false,
        language: null,
      })
    })

    mockCancel.mockClear()
    mockSpeak.mockClear()

    act(() => {
      result.current.speak('Second', 'msg-2', {
        voiceName: null,
        rate: 1.0,
        pitch: 1.0,
        volume: 0.5,
        autoRead: false,
        language: null,
      })
    })

    expect(mockCancel).toHaveBeenCalled()
    expect(mockSpeak).toHaveBeenCalled()
    expect(createdUtterances[1]?.text).toBe('Second')
  })

  it('does nothing when speak is called but speechSynthesis is missing', () => {
    delete (globalThis as any).speechSynthesis
    const { result } = renderHook(() => useTTS())

    act(() => {
      result.current.speak('Hello', 'msg-1', {
        voiceName: null,
        rate: 1.0,
        pitch: 1.0,
        volume: 0.5,
        autoRead: false,
        language: null,
      })
    })

    expect(result.current.isSupported).toBe(false)
    expect(result.current.isPlaying).toBe(false)
  })

  it('onend resets isPlaying and currentMessageId', () => {
    const { result } = renderHook(() => useTTS())

    act(() => {
      result.current.speak('Hello', 'msg-1', {
        voiceName: null,
        rate: 1.0,
        pitch: 1.0,
        volume: 0.5,
        autoRead: false,
        language: null,
      })
    })

    act(() => {
      createdUtterances[0].onstart()
    })

    expect(result.current.isPlaying).toBe(true)

    act(() => {
      createdUtterances[0].onend()
    })

    expect(result.current.isPlaying).toBe(false)
    expect(result.current.currentMessageId).toBeNull()
  })

  it('onerror resets isPlaying and currentMessageId', () => {
    const { result } = renderHook(() => useTTS())

    act(() => {
      result.current.speak('Hello', 'msg-1', {
        voiceName: null,
        rate: 1.0,
        pitch: 1.0,
        volume: 0.5,
        autoRead: false,
        language: null,
      })
    })

    act(() => {
      createdUtterances[0].onstart()
    })

    expect(result.current.isPlaying).toBe(true)

    act(() => {
      createdUtterances[0].onerror()
    })

    expect(result.current.isPlaying).toBe(false)
    expect(result.current.currentMessageId).toBeNull()
  })
})
