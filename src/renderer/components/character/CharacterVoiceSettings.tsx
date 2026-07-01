import { Button, Group, Select, Slider, Stack, Switch, Text } from '@mantine/core'
import { useCallback, useEffect, useState } from 'react'
import { getVoiceStore } from '@/character/voice-store'
import type { CharacterVoiceConfig } from '@/character/voice-store'
import { useTTS } from '@/hooks/useTTS'

export interface CharacterVoiceSettingsProps {
  characterId: string
}

const LANGUAGE_OPTIONS = [
  { value: '', label: 'Auto' },
  { value: 'zh-CN', label: 'Chinese (Simplified)' },
  { value: 'en-US', label: 'English (US)' },
  { value: 'en-GB', label: 'English (UK)' },
  { value: 'ja-JP', label: 'Japanese' },
  { value: 'ko-KR', label: 'Korean' },
  { value: 'fr-FR', label: 'French' },
  { value: 'de-DE', label: 'German' },
  { value: 'es-ES', label: 'Spanish' },
  { value: 'ru-RU', label: 'Russian' },
]

const DEFAULT_CONFIG: CharacterVoiceConfig = {
  voiceName: null,
  rate: 1.0,
  pitch: 1.0,
  volume: 0.8,
  autoRead: false,
  language: null,
}

export function CharacterVoiceSettings({ characterId }: CharacterVoiceSettingsProps) {
  const tts = useTTS()
  const [config, setConfig] = useState<CharacterVoiceConfig>(DEFAULT_CONFIG)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    getVoiceStore()
      .getVoiceConfig(characterId)
      .then((stored) => {
        if (stored) {
          setConfig(stored)
        }
        setLoaded(true)
      })
      .catch(() => {
        setLoaded(true)
      })
  }, [characterId])

  const saveConfig = useCallback(
    (updates: Partial<CharacterVoiceConfig>) => {
      const newConfig = { ...config, ...updates }
      setConfig(newConfig)
      getVoiceStore().setVoiceConfig(characterId, newConfig).catch(() => {
        // Silently handle save errors
      })
    },
    [config, characterId]
  )

  const handleTest = useCallback(() => {
    tts.speak('Hello! How are you today?', 'test-tts', config)
  }, [tts, config])

  const handleStopTest = useCallback(() => {
    tts.stop()
  }, [tts])

  if (!loaded) return null

  return (
    <Stack gap="md">
      <Stack gap={2}>
        <Text size="sm" fw={500}>
          Rate
        </Text>
        <Slider
          min={0.5}
          max={2.0}
          step={0.1}
          value={config.rate}
          onChange={(val) => saveConfig({ rate: val })}
          label={(val) => val.toFixed(1)}
        />
      </Stack>

      <Stack gap={2}>
        <Text size="sm" fw={500}>
          Pitch
        </Text>
        <Slider
          min={0.5}
          max={2.0}
          step={0.1}
          value={config.pitch}
          onChange={(val) => saveConfig({ pitch: val })}
          label={(val) => val.toFixed(1)}
        />
      </Stack>

      <Stack gap={2}>
        <Text size="sm" fw={500}>
          Volume
        </Text>
        <Slider
          min={0}
          max={1}
          step={0.1}
          value={config.volume}
          onChange={(val) => saveConfig({ volume: val })}
          label={(val) => val.toFixed(1)}
        />
      </Stack>

      <Select
        label="Language"
        data={LANGUAGE_OPTIONS}
        value={config.language ?? ''}
        onChange={(val) => saveConfig({ language: val || null })}
        clearable={false}
        aria-label="Language"
      />

      <Group justify="space-between">
        <Text size="sm" fw={500}>
          Auto-read
        </Text>
        <Switch
          checked={config.autoRead}
          onChange={(e) => saveConfig({ autoRead: e.currentTarget.checked })}
        />
      </Group>

      <Group justify="flex-start">
        {tts.isPlaying && tts.currentMessageId === 'test-tts' ? (
          <Button variant="outline" color="gray" onClick={handleStopTest} size="sm">
            Stop
          </Button>
        ) : (
          <Button variant="light" onClick={handleTest} size="sm">
            Test
          </Button>
        )}
      </Group>
    </Stack>
  )
}
