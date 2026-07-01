import { ActionIcon, Tooltip } from '@mantine/core'
import { IconVolume, IconVolume2 } from '@tabler/icons-react'
import { useCallback, useEffect, useState } from 'react'
import { getVoiceStore } from '@/character/voice-store'
import type { CharacterVoiceConfig } from '@/character/voice-store'
import { useTTS } from '@/hooks/useTTS'
import type { TTSState } from '@/hooks/useTTS'

export interface TTSButtonProps {
  text: string
  characterId: string
  messageId: string
}

export default function TTSButton({ text, characterId, messageId }: TTSButtonProps) {
  const tts: TTSState = useTTS()
  const [voiceConfig, setVoiceConfig] = useState<CharacterVoiceConfig | null>(null)

  useEffect(() => {
    getVoiceStore()
      .getVoiceConfig(characterId)
      .then((config) => {
        setVoiceConfig(config)
      })
      .catch(() => {
        // Voice config not available
      })
  }, [characterId])

  const isCurrentlyPlaying = tts.isPlaying && tts.currentMessageId === messageId
  const isCurrentlyPaused = tts.isPaused && tts.currentMessageId === messageId

  const handleClick = useCallback(() => {
    if (isCurrentlyPaused) {
      tts.resume()
    } else if (isCurrentlyPlaying) {
      tts.pause()
    } else {
      tts.speak(text, messageId, voiceConfig ?? {
        voiceName: null,
        rate: 1.0,
        pitch: 1.0,
        volume: 0.5,
        autoRead: false,
        language: null,
      })
    }
  }, [isCurrentlyPlaying, isCurrentlyPaused, tts, text, messageId, voiceConfig])

  if (!tts.isSupported) {
    return null
  }

  const icon = isCurrentlyPlaying ? <IconVolume2 size={16} /> : <IconVolume size={16} />
  const tooltipLabel = isCurrentlyPaused ? 'Resume' : isCurrentlyPlaying ? 'Pause' : 'Read Aloud'

  return (
    <Tooltip label={tooltipLabel} openDelay={1000} withArrow>
      <ActionIcon
        variant="subtle"
        w="auto"
        h="auto"
        miw="auto"
        mih="auto"
        p={4}
        bd={0}
        color={isCurrentlyPlaying ? 'chatbox-brand' : 'chatbox-secondary'}
        aria-label={tooltipLabel}
        onClick={handleClick}
      >
        {icon}
      </ActionIcon>
    </Tooltip>
  )
}
