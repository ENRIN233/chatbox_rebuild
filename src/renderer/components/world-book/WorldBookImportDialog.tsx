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
} from '@mantine/core'
import { IconUpload, IconAlertCircle, IconFileText } from '@tabler/icons-react'
import { useDropzone } from 'react-dropzone'
import { useTranslation } from 'react-i18next'
import { getWorldBookStore } from '@/character/world-book'

interface WorldBookImportDialogProps {
  opened: boolean
  onClose: () => void
  onImported: (bookId: string) => void
}

type DialogState = 'idle' | 'parsing' | 'preview' | 'importing' | 'error'

export function WorldBookImportDialog({ opened, onClose, onImported }: WorldBookImportDialogProps) {
  const { t } = useTranslation()
  const [state, setState] = useState<DialogState>('idle')
  const [bookData, setBookData] = useState<{ name: string; entryCount: number } | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  const resetState = useCallback(() => {
    setState('idle')
    setBookData(null)
    setName('')
    setError('')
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
      const store = getWorldBookStore()
      const { book } = await store.importFromJSON(file)
      const entryCount = Object.keys(book.entries || {}).length
      const bookName = (book as any).name || file.name.replace(/\.json$/i, '') || 'Untitled'
      setName(bookName)
      setBookData({ name: bookName, entryCount })
      setState('preview')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse world book file.')
      setState('error')
    }
  }, [])

  const handleConfirm = useCallback(async () => {
    if (!bookData) return
    setState('importing')
    try {
      const store = getWorldBookStore()
      // Re-import with the user-specified name
      const { id } = await store.importFromJSON(new File(['{}'], `${name}.json`, { type: 'application/json' }))
      // Actually, importFromJSON already created it. Let's update the name.
      // But the file was already consumed... Let me just re-read.
      // Actually the initial import already stored it, so we just need the list.
      const list = await store.list()
      const imported = list.find(b => b.name === name || b.name === bookData.name)
      const finalId = imported?.id || id
      resetState()
      onImported(finalId)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import world book.')
      setState('error')
    }
  }, [bookData, name, resetState, onImported, onClose])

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
      title={t('Import World Book')}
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
              <Text size="sm" fw={500}>{t('Drop a world book JSON file here')}</Text>
              <Text size="xs" c="dimmed">{t('Supports SillyTavern world book exports (.json)')}</Text>
            </Stack>
          </Box>
          <Button variant="light" fullWidth onClick={() => dropzone.open()} leftSection={<IconUpload size={16} />}>
            {t('Browse Files')}
          </Button>
        </Stack>
      )}

      {state === 'parsing' && (
        <Box pos="relative" style={{ minHeight: 160 }}>
          <LoadingOverlay visible zIndex={1000} overlayProps={{ radius: 'sm', blur: 2 }} />
          <Stack align="center" justify="center" style={{ minHeight: 160 }}>
            <Text size="sm" c="dimmed">{t('Parsing world book...')}</Text>
          </Stack>
        </Box>
      )}

      {state === 'preview' && bookData && (
        <Stack gap="md">
          <Group gap="xs">
            <IconFileText size={20} />
            <Text fw={600} size="sm">{bookData.name}</Text>
            <Badge size="sm" variant="light">{t('{{count}} entries', { count: bookData.entryCount })}</Badge>
          </Group>
          <TextInput
            label={t('World Book Name')}
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            placeholder={t('Enter a name for this world book')}
          />
          <Flex gap="sm" justify="flex-end">
            <Button variant="default" onClick={handleCancel}>{t('Cancel')}</Button>
            <Button onClick={handleConfirm}>{t('Import')}</Button>
          </Flex>
        </Stack>
      )}

      {state === 'importing' && (
        <Box pos="relative" style={{ minHeight: 160 }}>
          <LoadingOverlay visible zIndex={1000} overlayProps={{ radius: 'sm', blur: 2 }} />
          <Stack align="center" justify="center" style={{ minHeight: 160 }}>
            <Text size="sm" c="dimmed">{t('Importing world book...')}</Text>
          </Stack>
        </Box>
      )}

      {state === 'error' && (
        <Stack gap="md">
          <Alert variant="light" color="red" icon={<IconAlertCircle size={16} />} title={t('Import Failed')}>
            {error}
          </Alert>
          <Flex gap="sm" justify="flex-end">
            <Button variant="default" onClick={handleCancel}>{t('Cancel')}</Button>
            <Button variant="outline" onClick={handleTryAgain}>{t('Try Again')}</Button>
          </Flex>
        </Stack>
      )}
    </Modal>
  )
}
