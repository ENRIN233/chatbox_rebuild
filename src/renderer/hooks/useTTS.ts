import { useCallback, useEffect, useRef, useState } from 'react'
import type { CharacterVoiceConfig } from '@/character/voice-store'

export interface TTSState {
  isSupported: boolean
  isPlaying: boolean
  currentMessageId: string | null
  isPaused: boolean
  speak: (text: string, messageId: string, config: CharacterVoiceConfig) => void
  pause: () => void
  resume: () => void
  stop: () => void
}

const isSpeechSynthesisSupported = (): boolean => {
  return typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined'
}

export function useTTS(): TTSState {
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentMessageId, setCurrentMessageId] = useState<string | null>(null)
  const [isPaused, setIsPaused] = useState(false)
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null)

  const isSupported = isSpeechSynthesisSupported()

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (isSpeechSynthesisSupported()) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  const speak = useCallback(
    (text: string, messageId: string, config: CharacterVoiceConfig) => {
      if (!isSpeechSynthesisSupported()) return

      // Stop any current speech
      window.speechSynthesis.cancel()

      const utterance = new SpeechSynthesisUtterance(text)

      // Apply voice config
      utterance.rate = config.rate
      utterance.pitch = config.pitch
      utterance.volume = config.volume

      if (config.language) {
        utterance.lang = config.language
      }

      if (config.voiceName) {
        const voices = window.speechSynthesis.getVoices()
        const found = voices.find((v) => v.name === config.voiceName)
        if (found) {
          utterance.voice = found
        }
      }

      utterance.onstart = () => {
        setIsPlaying(true)
        setCurrentMessageId(messageId)
        setIsPaused(false)
      }

      utterance.onend = () => {
        setIsPlaying(false)
        setCurrentMessageId(null)
        setIsPaused(false)
        utteranceRef.current = null
      }

      utterance.onerror = () => {
        setIsPlaying(false)
        setCurrentMessageId(null)
        setIsPaused(false)
        utteranceRef.current = null
      }

      utteranceRef.current = utterance
      window.speechSynthesis.speak(utterance)
    },
    []
  )

  const pause = useCallback(() => {
    if (!isSpeechSynthesisSupported()) return
    window.speechSynthesis.pause()
    setIsPaused(true)
  }, [])

  const resume = useCallback(() => {
    if (!isSpeechSynthesisSupported()) return
    window.speechSynthesis.resume()
    setIsPaused(false)
  }, [])

  const stop = useCallback(() => {
    if (!isSpeechSynthesisSupported()) return
    window.speechSynthesis.cancel()
    setIsPlaying(false)
    setIsPaused(false)
    setCurrentMessageId(null)
    utteranceRef.current = null
  }, [])

  return {
    isSupported,
    isPlaying,
    currentMessageId,
    isPaused,
    speak,
    pause,
    resume,
    stop,
  }
}
