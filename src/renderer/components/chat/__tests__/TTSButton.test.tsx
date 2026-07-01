/**
 * @vitest-environment jsdom
 */
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import type { ReactNode } from 'react'
import TTSButton from '../TTSButton'

// Mock useTTS hook
const mockSpeak = vi.fn()
const mockPause = vi.fn()
const mockResume = vi.fn()
const mockStop = vi.fn()

let mockIsPlaying = false
let mockIsPaused = false
let mockIsSupported = true

vi.mock('@/hooks/useTTS', () => ({
  useTTS: () => ({
    isSupported: mockIsSupported,
    isPlaying: mockIsPlaying,
    isPaused: mockIsPaused,
    currentMessageId: 'msg-1',
    speak: mockSpeak,
    pause: mockPause,
    resume: mockResume,
    stop: mockStop,
  }),
}))

// Mock voice store
const mockGetVoiceConfig = vi.fn()
vi.mock('@/character/voice-store', () => ({
  getVoiceStore: () => ({
    getVoiceConfig: mockGetVoiceConfig,
  }),
}))

const wrapper = ({ children }: { children: ReactNode }) => (
  <MantineProvider>{children}</MantineProvider>
)

beforeEach(() => {
  vi.clearAllMocks()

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

  mockIsPlaying = false
  mockIsPaused = false
  mockIsSupported = true
  mockGetVoiceConfig.mockResolvedValue({
    voiceName: null,
    rate: 1.0,
    pitch: 1.0,
    volume: 0.5,
    autoRead: false,
    language: null,
  })
})

afterEach(() => {
  cleanup()
})

describe('TTSButton', () => {
  it('renders when speechSynthesis is supported', () => {
    render(<TTSButton text="Hello" characterId="char-1" messageId="msg-1" />, { wrapper })
    const button = screen.getByRole('button')
    expect(button).toBeDefined()
  })

  it('does not render when speechSynthesis is not supported', () => {
    mockIsSupported = false
    const { container } = render(
      <TTSButton text="Hello" characterId="char-1" messageId="msg-1" />,
      { wrapper }
    )
    // No button should exist in the document
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('calls speak on click when idle', async () => {
    render(<TTSButton text="Hello" characterId="char-1" messageId="msg-1" />, { wrapper })

    // Wait for voice config to load
    await waitFor(() => {
      expect(mockGetVoiceConfig).toHaveBeenCalledWith('char-1')
    })

    const button = screen.getByRole('button')
    fireEvent.click(button)
    expect(mockSpeak).toHaveBeenCalledWith('Hello', 'msg-1', expect.any(Object))
  })

  it('calls pause on click when playing', async () => {
    mockIsPlaying = true
    render(<TTSButton text="Hello" characterId="char-1" messageId="msg-1" />, { wrapper })
    await waitFor(() => {
      expect(mockGetVoiceConfig).toHaveBeenCalled()
    })
    const button = screen.getByRole('button')
    fireEvent.click(button)
    expect(mockPause).toHaveBeenCalled()
  })

  it('calls resume on click when paused', async () => {
    mockIsPaused = true
    render(<TTSButton text="Hello" characterId="char-1" messageId="msg-1" />, { wrapper })
    await waitFor(() => {
      expect(mockGetVoiceConfig).toHaveBeenCalled()
    })
    const button = screen.getByRole('button')
    fireEvent.click(button)
    expect(mockResume).toHaveBeenCalled()
  })

  it('loads voice config on mount', async () => {
    render(<TTSButton text="Hello" characterId="char-1" messageId="msg-1" />, { wrapper })
    await waitFor(() => {
      expect(mockGetVoiceConfig).toHaveBeenCalledWith('char-1')
    })
  })

  it('passes characterId to fetch voice config', async () => {
    mockGetVoiceConfig.mockResolvedValue({
      voiceName: 'Google US English',
      rate: 1.5,
      pitch: 1.2,
      volume: 0.7,
      autoRead: false,
      language: 'en-US',
    })

    render(<TTSButton text="Test text" characterId="char-2" messageId="msg-2" />, { wrapper })

    // Wait for voice config fetch to complete
    await waitFor(() => {
      expect(mockGetVoiceConfig).toHaveBeenCalledWith('char-2')
    })

    const button = screen.getByRole('button')
    fireEvent.click(button)

    // Use the fetched voice config for speech
    expect(mockSpeak).toHaveBeenCalledWith('Test text', 'msg-2', expect.objectContaining({
      rate: 1.5,
      language: 'en-US',
    }))
  })
})
