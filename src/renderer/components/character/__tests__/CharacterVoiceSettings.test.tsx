/**
 * @vitest-environment jsdom
 */
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import type { ReactNode } from 'react'
import { CharacterVoiceSettings } from '../CharacterVoiceSettings'

// Mock voice store
const mockGetVoiceConfig = vi.fn()
const mockSetVoiceConfig = vi.fn()
const mockDeleteVoiceConfig = vi.fn()

vi.mock('@/character/voice-store', () => ({
  getVoiceStore: () => ({
    getVoiceConfig: mockGetVoiceConfig,
    setVoiceConfig: mockSetVoiceConfig,
    deleteVoiceConfig: mockDeleteVoiceConfig,
  }),
}))

const defaultConfig = {
  voiceName: null,
  rate: 1.0,
  pitch: 1.0,
  volume: 0.8,
  autoRead: false,
  language: null,
}

const wrapper = ({ children }: { children: ReactNode }) => (
  <MantineProvider>{children}</MantineProvider>
)

beforeEach(() => {
  vi.clearAllMocks()
  mockGetVoiceConfig.mockResolvedValue(null)

  // Mock window.matchMedia for Mantine
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })

  // Mock ResizeObserver for Mantine Slider
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as any

  // Mock Web Speech API (needed by useTTS)
  if (!('speechSynthesis' in globalThis)) {
    ;(globalThis as any).speechSynthesis = {
      speak: vi.fn(),
      cancel: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
      getVoices: vi.fn().mockReturnValue([]),
    }
  }
  if (!('SpeechSynthesisUtterance' in globalThis)) {
    ;(globalThis as any).SpeechSynthesisUtterance = vi.fn().mockImplementation(function (this: any, text: string) {
      this.text = text
      this.voice = null
      this.rate = 1
      this.pitch = 1
      this.volume = 1
      this.lang = ''
      this.onstart = null
      this.onend = null
      this.onerror = null
    })
  }
})

afterEach(() => {
  cleanup()
  delete (globalThis as any).ResizeObserver
  delete (globalThis as any).speechSynthesis
  delete (globalThis as any).SpeechSynthesisUtterance
})

describe('CharacterVoiceSettings', () => {
  it('renders all voice controls', async () => {
    render(<CharacterVoiceSettings characterId="char-1" />, { wrapper })

    await waitFor(() => {
      expect(screen.getByText('Rate')).toBeDefined()
    })
    expect(screen.getByText('Pitch')).toBeDefined()
    expect(screen.getByText('Volume')).toBeDefined()
    expect(screen.getByText('Language')).toBeDefined()
    expect(screen.getByText('Auto-read')).toBeDefined()
  })

  it('loads existing voice config on mount', async () => {
    mockGetVoiceConfig.mockResolvedValue({
      ...defaultConfig,
      voiceName: 'Google US English',
      rate: 1.5,
      pitch: 1.2,
    })

    render(<CharacterVoiceSettings characterId="char-1" />, { wrapper })

    await waitFor(() => {
      expect(mockGetVoiceConfig).toHaveBeenCalledWith('char-1')
    })
  })

  it('has a Test button', async () => {
    render(<CharacterVoiceSettings characterId="char-1" />, { wrapper })
    await waitFor(() => {
      const testButton = screen.getByText('Test')
      expect(testButton).toBeDefined()
    })
  })

  it('has language selector with label', async () => {
    render(<CharacterVoiceSettings characterId="char-1" />, { wrapper })
    await waitFor(() => {
      expect(screen.getByText('Language')).toBeDefined()
    })
  })

  it('has auto-read switch', async () => {
    render(<CharacterVoiceSettings characterId="char-1" />, { wrapper })
    await waitFor(() => {
      const switches = document.querySelectorAll('[role="switch"]')
      expect(switches.length).toBe(1)
    })
  })
})
