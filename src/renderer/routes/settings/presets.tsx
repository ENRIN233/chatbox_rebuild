import { useState, useEffect, useCallback } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Stack, Title, Button, Text, Group, Paper, Badge, ActionIcon, Tooltip, Alert, Loader, Divider } from '@mantine/core'
import { IconPlus, IconTrash, IconAlertCircle, IconArrowLeft } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { getPresetStore } from '@/character'
import type { PresetData } from '@/character'
import { PresetImportDialog } from '@/components/presets/PresetImportDialog'
import { PresetPromptToggle } from '@/components/presets/PresetPromptToggle'

export const Route = createFileRoute('/settings/presets')({
  component: RouteComponent,
})

function RouteComponent() {
  const { t } = useTranslation()
  const [presets, setPresets] = useState<Array<{ id: string; name: string }>>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [importOpened, setImportOpened] = useState(false)

  // Selected preset state for the toggle panel
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null)
  const [selectedPresetData, setSelectedPresetData] = useState<PresetData | null>(null)
  const [loadingPreset, setLoadingPreset] = useState(false)
  const [presetLoadError, setPresetLoadError] = useState('')

  const loadPresets = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const store = getPresetStore()
      const list = await store.list()
      setPresets(list)
    } catch {
      setError(t('Failed to load presets.'))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    loadPresets()
  }, [loadPresets])

  const handleDelete = useCallback(async (id: string) => {
    try {
      const store = getPresetStore()
      await store.delete(id)
      setPresets((prev) => prev.filter((p) => p.id !== id))
      if (selectedPresetId === id) {
        setSelectedPresetId(null)
        setSelectedPresetData(null)
      }
    } catch {
      setError(t('Failed to delete preset.'))
    }
  }, [t, selectedPresetId])

  const handleSelectPreset = useCallback(async (id: string) => {
    setSelectedPresetId(id)
    setLoadingPreset(true)
    setPresetLoadError('')
    try {
      const store = getPresetStore()
      const data = await store.get(id)
      if (data) {
        setSelectedPresetData(data)
      } else {
        setPresetLoadError(t('Preset data not found.'))
      }
    } catch {
      setPresetLoadError(t('Failed to load preset data.'))
    } finally {
      setLoadingPreset(false)
    }
  }, [t])

  const handleBackToPresets = useCallback(() => {
    setSelectedPresetId(null)
    setSelectedPresetData(null)
  }, [])

  const handleSaved = useCallback(() => {
    // Refresh the preset list names after saving
    loadPresets()
  }, [loadPresets])

  return (
    <Stack p="md" gap="md">
      <Group justify="space-between" align="center">
        <Title order={5}>{t('Presets')}</Title>
        <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={() => setImportOpened(true)}>
          {t('Import')}
        </Button>
      </Group>

      {error && (
        <Alert variant="light" color="red" icon={<IconAlertCircle size={14} />} withCloseButton onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {loading && (
        <Stack align="center" py="xl">
          <Loader size="sm" />
          <Text size="sm" c="dimmed">{t('Loading presets...')}</Text>
        </Stack>
      )}

      {!loading && !selectedPresetId && presets.length === 0 && (
        <Stack align="center" py="xl" gap="xs">
          <Text size="sm" c="dimmed">{t('No presets imported yet')}</Text>
          <Button size="xs" variant="outline" onClick={() => setImportOpened(true)} leftSection={<IconPlus size={12} />}>
            {t('Import your first preset')}
          </Button>
        </Stack>
      )}

      {!loading && !selectedPresetId && presets.length > 0 && (
        <Stack gap="xs">
          {presets.map((p) => (
            <Paper key={p.id} p="sm" withBorder>
              <Group justify="space-between" align="center">
                <Group gap="sm" style={{ cursor: 'pointer', flex: 1 }} onClick={() => handleSelectPreset(p.id)}>
                  <Text size="sm" fw={500}>{p.name}</Text>
                  <Badge size="sm" variant="light" color="gray">{p.id.slice(0, 8)}…</Badge>
                </Group>
                <Tooltip label={t('Delete preset')}>
                  <ActionIcon color="red" variant="subtle" size="sm" onClick={() => handleDelete(p.id)}>
                    <IconTrash size={14} />
                  </ActionIcon>
                </Tooltip>
              </Group>
            </Paper>
          ))}
        </Stack>
      )}

      {!loading && selectedPresetId && (
        <>
          <Group gap="xs">
            <ActionIcon variant="subtle" size="sm" onClick={handleBackToPresets}>
              <IconArrowLeft size={16} />
            </ActionIcon>
            <Text size="sm" fw={600}>{t('Editing:')} {selectedPresetData?.name || selectedPresetId}</Text>
          </Group>

          <Divider />

          {loadingPreset && (
            <Stack align="center" py="md">
              <Loader size="sm" />
              <Text size="sm" c="dimmed">{t('Loading preset...')}</Text>
            </Stack>
          )}

          {presetLoadError && (
            <Alert variant="light" color="red" icon={<IconAlertCircle size={14} />} withCloseButton onClose={() => setPresetLoadError('')}>
              {presetLoadError}
            </Alert>
          )}

          {!loadingPreset && selectedPresetData && (
            <PresetPromptToggle
              preset={selectedPresetData}
              presetId={selectedPresetId}
              onSaved={handleSaved}
            />
          )}
        </>
      )}

      <PresetImportDialog
        opened={importOpened}
        onClose={() => setImportOpened(false)}
        onImported={() => { setImportOpened(false); loadPresets() }}
      />
    </Stack>
  )
}
