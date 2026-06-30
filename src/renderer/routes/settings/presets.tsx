import { useState, useEffect, useCallback } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Stack, Title, Button, Text, Group, Paper, Badge, ActionIcon, Tooltip, Alert, Loader } from '@mantine/core'
import { IconPlus, IconTrash, IconAlertCircle } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { getPresetStore } from '@/character'
import { PresetImportDialog } from '@/components/presets/PresetImportDialog'

export const Route = createFileRoute('/settings/presets')({
  component: RouteComponent,
})

function RouteComponent() {
  const { t } = useTranslation()
  const [presets, setPresets] = useState<Array<{ id: string; name: string }>>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [importOpened, setImportOpened] = useState(false)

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
    } catch {
      setError(t('Failed to delete preset.'))
    }
  }, [t])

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

      {!loading && presets.length === 0 && (
        <Stack align="center" py="xl" gap="xs">
          <Text size="sm" c="dimmed">{t('No presets imported yet')}</Text>
          <Button size="xs" variant="outline" onClick={() => setImportOpened(true)} leftSection={<IconPlus size={12} />}>
            {t('Import your first preset')}
          </Button>
        </Stack>
      )}

      <Stack gap="xs">
        {presets.map((p) => (
          <Paper key={p.id} p="sm" withBorder>
            <Group justify="space-between" align="center">
              <Group gap="sm">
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

      <PresetImportDialog
        opened={importOpened}
        onClose={() => setImportOpened(false)}
        onImported={() => { setImportOpened(false); loadPresets() }}
      />
    </Stack>
  )
}
