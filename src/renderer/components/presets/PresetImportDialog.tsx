import { useState, useCallback, useEffect } from 'react'
import {
  Modal,
  Button,
  Text,
  Stack,
  Box,
  Alert,
  LoadingOverlay,
  Flex,
  Group,
  Badge,
  TextInput,
  Code,
  ScrollArea,
} from '@mantine/core'
import { IconUpload, IconAlertCircle, IconFileText } from '@tabler/icons-react'
import { useDropzone } from 'react-dropzone'
import { useTranslation } from 'react-i18next'
import { getPresetStore } from '@/character/presets'

interface PresetImportDialogProps {
  opened: boolean
  onClose: () => void
  onImported: (presetId: string) => void
}

type DialogState = 'idle' | 'parsing' | 'preview' | 'importing' | 'error'

export function PresetImportDialog({ opened, onClose, onImported }: PresetImportDialogProps) {
  const { t } = useTranslation()
  const [state, setState] = useState<DialogState>('idle')
  const [presetData, setPresetData] = useState<{ name: string; mainPrompt: string; promptCount: number } | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [fileContent, setFileContent] = useState('')

  const resetState = useCallback(() => {
    setState('idle')
    setPresetData(null)
    setName('')
    setError('')
    setFileContent('')
  }, [])

  useEffect(() => {
    if (!opened) {
      const timer = setTimeout(resetState, 200)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [opened, resetState])

  const handleFileSelected = useCallback(async (file: File) => {
    setState('parsing')
    setError('')

    try {
      const text = await file.text()
      setFileContent(text)

      const { parsePresetFromText } = await import('@/character/presets')
      const parsed = parsePresetFromText(text)
      setName(parsed.name || file.name.replace(/\.json$/i, '') || 'Untitled')
      setPresetData({
        name: parsed.name || 'Untitled Preset',
        mainPrompt: parsed.main_prompt?.slice(0, 200) || '',
        promptCount: parsed.prompts?.length || 0,
      })
      setState('preview')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse preset file.')
      setState('error')
    }
  }, [])

  const handleConfirm = useCallback(async () => {
    if (!fileContent) return
    setState('importing')
    try {
      const store = getPresetStore()
      const { parsePresetFromText } = await import('@/character/presets')
      const parsed = parsePresetFromText(fileContent)
      // Apply user-specified name (overrides name from the JSON file)
      if (name) parsed.name = name
      const id = await store.create(parsed)
      resetState()
      onImported(id)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import preset.')
      setState('error')
    }
  }, [fileContent, name, resetState, onImported, onClose])

  const handleCancel = useCallback(() => onClose(), [onClose])
  const handleTryAgain = useCallback(() => { setState('idle'); setError('') }, [])

  const dropzone = useDropzone({
    onDrop: useCallback((accepted: File[]) => {
      if (accepted.length > 0) handleFileSelected(accepted[0])
    }, [handleFileSelected]),
    accept: { 'application/json': ['.json'] },
    maxFiles: 1,
    disabled: state !== 'idle',
    noClick: true,
    noKeyboard: true,
  })

  const isLocked = state === 'parsing' || state === 'importing'

  return (
    <Modal
      opened={opened}
      onClose={handleCancel}
      title={t("Import Preset")}
      size="md"
      closeOnClickOutside={!isLocked}
      closeOnEscape={!isLocked}
    >
      {state === 'idle' && (
        <Stack gap="md">
          <Box
            {...dropzone.getRootProps()}
            style={{
              border: `2px dashed ${dropzone.isDragActive ? 'var(--mantine-color-blue-5)' : 'var(--mantine-color-gray-4)'}`,
              borderRadius: 'var(--mantine-radius-md)',
              padding: '2.5rem 2rem',
              textAlign: 'center',
              cursor: 'pointer',
              minHeight: 160,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 'var(--mantine-spacing-sm)',
              backgroundColor: dropzone.isDragActive ? 'var(--mantine-color-blue-0)' : 'transparent',
            }}
          >
            <input {...dropzone.getInputProps()} />
            <IconUpload size={36} stroke={1.5} style={{ color: 'var(--mantine-color-gray-5)' }} />
            <Stack gap={2} align="center">
              <Text size="sm" fw={500}>{t("Drop a preset JSON file here")}</Text>
              <Text size="xs" c="dimmed">{t("Supports SillyTavern preset exports (.json)")}</Text>
            </Stack>
          </Box>
          <Button variant="light" fullWidth onClick={() => dropzone.open()} leftSection={<IconUpload size={16} />}>
            Browse Files
          </Button>
        </Stack>
      )}

      {state === 'parsing' && (
        <Box pos="relative" style={{ minHeight: 160 }}>
          <LoadingOverlay visible zIndex={1000} overlayProps={{ radius: 'sm', blur: 2 }} />
          <Stack align="center" justify="center" style={{ minHeight: 160 }}>
            <Text size="sm" c="dimmed">{t("Parsing preset...")}</Text>
          </Stack>
        </Box>
      )}

      {state === 'preview' && presetData && (
        <Stack gap="md">
          <Group gap="xs">
            <IconFileText size={20} />
            <Text fw={600} size="sm">{presetData.name}</Text>
            <Badge size="sm" variant="light">{presetData.promptCount} prompts</Badge>
          </Group>

          {presetData.mainPrompt && (
            <Box>
              <Text size="xs" fw={600} c="dimmed" mb={4}>{t("Main Prompt Preview")}</Text>
              <ScrollArea h={80}>
                <Code block>{presetData.mainPrompt}</Code>
              </ScrollArea>
            </Box>
          )}

          <TextInput
            label={t("Preset Name")}
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            placeholder={t("Enter a name for this preset")}
          />

          <Flex gap="sm" justify="flex-end">
            <Button variant="default" onClick={handleCancel}>{t("Cancel")}</Button>
            <Button onClick={handleConfirm}>{t("Import")}</Button>
          </Flex>
        </Stack>
      )}

      {state === 'importing' && (
        <Box pos="relative" style={{ minHeight: 160 }}>
          <LoadingOverlay visible zIndex={1000} overlayProps={{ radius: 'sm', blur: 2 }} />
          <Stack align="center" justify="center" style={{ minHeight: 160 }}>
            <Text size="sm" c="dimmed">{t("Importing preset...")}</Text>
          </Stack>
        </Box>
      )}

      {state === 'error' && (
        <Stack gap="md">
          <Alert variant="light" color="red" icon={<IconAlertCircle size={16} />} title={t("Import Failed")}>
            {error}
          </Alert>
          <Flex gap="sm" justify="flex-end">
            <Button variant="default" onClick={handleCancel}>{t("Cancel")}</Button>
            <Button variant="outline" onClick={handleTryAgain}>{t("Try Again")}</Button>
          </Flex>
        </Stack>
      )}
    </Modal>
  )
}
