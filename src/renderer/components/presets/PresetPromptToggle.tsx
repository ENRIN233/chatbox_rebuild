import { useState } from 'react'
import { Stack, Switch, Group, Text, Badge, Button } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import { getPresetStore } from '@/character'
import type { PresetPrompt, PresetData } from '@/character'

interface PresetPromptToggleProps {
  preset: PresetData
  presetId: string
  onSaved?: () => void
}

export function PresetPromptToggle({ preset, presetId, onSaved }: PresetPromptToggleProps) {
  const { t } = useTranslation()
  const [prompts, setPrompts] = useState<PresetPrompt[]>(() => preset.prompts || [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const togglePrompt = (index: number) => {
    setPrompts((prev) =>
      prev.map((p, i) => (i === index ? { ...p, enabled: !p.enabled } : p)),
    )
    setError(null)
  }

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    try {
      const store = getPresetStore()
      await store.update(presetId, { ...preset, prompts })
      onSaved?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const changed = JSON.stringify(prompts) !== JSON.stringify(preset.prompts || [])

  if (prompts.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        {t('No togglable prompts in this preset.')}
      </Text>
    )
  }

  return (
    <Stack gap="xs">
      <Text fw={600} size="sm">{t('Prompts')}</Text>
      <Text size="xs" c="dimmed">
        {t('Toggle prompts on/off. Changes take effect on next generation.')}
      </Text>
      {error && (
        <Text size="xs" c="red">{error}</Text>
      )}
      {prompts.map((prompt, index) => (
        <Group key={`${prompt.name}-${index}`} justify="space-between" wrap="nowrap">
          <Group gap="xs" wrap="nowrap" style={{ flex: 1, minWidth: 0 }}>
            <Switch
              checked={prompt.enabled}
              onChange={() => togglePrompt(index)}
              size="xs"
              aria-label={`Toggle ${prompt.name}`}
            />
            <Text size="sm" lineClamp={1} style={{ flex: 1 }}>
              {prompt.name || t('Untitled')}
            </Text>
            <Badge size="xs" variant="light" color={prompt.role === 'system' ? 'blue' : 'gray'}>
              {prompt.role}
            </Badge>
          </Group>
        </Group>
      ))}
      <Button size="xs" variant="light" onClick={handleSave} loading={saving} disabled={!changed}>
        {t('Save Prompt Toggles')}
      </Button>
    </Stack>
  )
}
