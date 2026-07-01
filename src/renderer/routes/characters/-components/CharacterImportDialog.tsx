import { useState, useCallback, useEffect, useRef } from 'react'
import {
  Modal,
  Button,
  Text,
  Stack,
  Flex,
  Avatar,
  Alert,
  LoadingOverlay,
  Box,
  Paper,
} from '@mantine/core'
import { IconUpload, IconAlertCircle } from '@tabler/icons-react'
import { useDropzone } from 'react-dropzone'
import { useTranslation } from 'react-i18next'
import { parseCharacterPNG, parseCharacterJSON, getCharacterStore } from '@/character'
import type { CharacterCard } from '@/character'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface CharacterImportDialogProps {
  opened: boolean
  onClose: () => void
  onImported: (characterId: string) => void
}

type DialogState = 'idle' | 'parsing' | 'preview' | 'importing' | 'error'

// ---------------------------------------------------------------------------
// Service helpers (separated from UI for testability)
// ---------------------------------------------------------------------------

type SupportedFileType = 'png' | 'json'

function detectFileType(file: File): SupportedFileType | null {
  const ext = file.name.split('.').pop()?.toLowerCase()
  const mime = file.type

  if (ext === 'png' || mime === 'image/png') return 'png'
  if (ext === 'json' || mime === 'application/json') return 'json'

  return null
}

async function parseFile(file: File): Promise<{ card: CharacterCard; avatarBlob: Blob | null }> {
  const fileType = detectFileType(file)

  if (!fileType) {
    throw new Error('Unsupported file type. Please use a .png or .json character card file.')
  }

  if (fileType === 'png') {
    const result = await parseCharacterPNG(file)
    return { card: result.card, avatarBlob: result.avatarBlob }
  }

  const card = await parseCharacterJSON(file)
  return { card, avatarBlob: null }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function CharacterImportDialog({ opened, onClose, onImported }: CharacterImportDialogProps) {
  const { t } = useTranslation()
  // --- State ---
  const [state, setState] = useState<DialogState>('idle')
  const [card, setCard] = useState<CharacterCard | null>(null)
  const [avatarBlob, setAvatarBlob] = useState<Blob | null>(null)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [error, setError] = useState<string>('')

  // Track avatar URL ref for cleanup on unmount
  const avatarUrlRef = useRef<string | null>(null)

  // --- Cleanup helpers ---
  const cleanupAvatarUrl = useCallback(() => {
    if (avatarUrlRef.current) {
      URL.revokeObjectURL(avatarUrlRef.current)
      avatarUrlRef.current = null
    }
  }, [])

  const resetState = useCallback(() => {
    cleanupAvatarUrl()
    setState('idle')
    setCard(null)
    setAvatarBlob(null)
    setAvatarUrl(null)
    setError('')
  }, [cleanupAvatarUrl])

  // Reset when dialog closes
  useEffect(() => {
    if (!opened) {
      // Delay reset slightly so the exit animation can play
      const timer = setTimeout(resetState, 200)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [opened, resetState])

  // Cleanup on unmount
  useEffect(() => cleanupAvatarUrl, [cleanupAvatarUrl])

  // --- Actions ---
  const handleFileSelected = useCallback(
    async (file: File) => {
      setState('parsing')
      setError('')
      cleanupAvatarUrl()

      try {
        const parsed = await parseFile(file)

        if (parsed.avatarBlob) {
          const url = URL.createObjectURL(parsed.avatarBlob)
          avatarUrlRef.current = url
          setAvatarUrl(url)
        } else {
          setAvatarUrl(null)
        }

        setCard(parsed.card)
        setAvatarBlob(parsed.avatarBlob)
        setState('preview')
      } catch (err) {
        const message = err instanceof Error ? err.message : ''
        if (message.includes('Unsupported file type')) {
          setError(t('Unsupported file type. Please use a .png or .json character card file.') ?? '')
        } else {
          setError(message || (t('Failed to parse the character card file.') ?? ''))
        }
        setState('error')
      }
    },
    [cleanupAvatarUrl, t],
  )

  const handleImport = useCallback(async () => {
    if (!card) return
    setState('importing')

    try {
      const store = getCharacterStore()
      const id = await store.create(card, avatarBlob ?? undefined)
      resetState()
      onImported(id)
      onClose()
    } catch (err) {
      const message = err instanceof Error ? err.message : ''
      setError(message || (t('Failed to import the character.') ?? ''))
      setState('error')
    }
  }, [card, avatarBlob, resetState, onImported, onClose, t])

  const handleCancel = useCallback(() => {
    onClose()
  }, [onClose])

  const handleTryAgain = useCallback(() => {
    setState('idle')
    setError('')
  }, [])

  // --- Dropzone ---
  const dropzone = useDropzone({
    onDrop: useCallback(
      (accepted: File[]) => {
        if (accepted.length > 0) handleFileSelected(accepted[0])
      },
      [handleFileSelected],
    ),
    accept: {
      'image/png': ['.png'],
      'application/json': ['.json'],
    },
    maxFiles: 1,
    disabled: state !== 'idle',
    noClick: true,
    noKeyboard: true,
  })

  // --- Determine if close is allowed ---
  const isLocked = state === 'parsing' || state === 'importing'

  // --- Render: Idle ---
  const renderIdle = () => (
    <Stack gap="md">
      <Box
        {...dropzone.getRootProps()}
        style={{
          border: `2px dashed ${dropzone.isDragActive ? 'var(--mantine-color-blue-5)' : 'var(--mantine-color-gray-4)'}`,
          borderRadius: 'var(--mantine-radius-md)',
          padding: '2.5rem 2rem',
          textAlign: 'center',
          cursor: 'pointer',
          minHeight: 180,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 'var(--mantine-spacing-sm)',
          transition: 'border-color 0.2s, background-color 0.2s',
          backgroundColor: dropzone.isDragActive ? 'var(--mantine-color-blue-0)' : 'transparent',
        }}
      >
        <input {...dropzone.getInputProps()} />
        <IconUpload size={40} stroke={1.5} style={{ color: 'var(--mantine-color-gray-5)' }} />
        <Stack gap={2} align="center">
          <Text size="sm" fw={500}>
            {t('Drop a character card here or click to browse')}
          </Text>
          <Text size="xs" c="dimmed">
            {t('Supports .png and .json SillyTavern character cards')}
          </Text>
        </Stack>
      </Box>
      <Button
        variant="light"
        fullWidth
        onClick={() => dropzone.open()}
        leftSection={<IconUpload size={16} />}
      >
        {t('Browse Files')}
      </Button>
    </Stack>
  )

  // --- Render: Parsing ---
  const renderParsing = () => (
    <Box pos="relative" style={{ minHeight: 200 }}>
      <LoadingOverlay visible zIndex={1000} overlayProps={{ radius: 'sm', blur: 2 }} />
      <Stack align="center" justify="center" style={{ minHeight: 200 }}>
        <Text size="sm" c="dimmed">
          {t('Parsing character card...')}
        </Text>
      </Stack>
    </Box>
  )

  // --- Render: Preview ---
  const renderPreview = () => {
    if (!card) return null
    return (
      <Stack gap="md">
        <Flex gap="md" align="flex-start">
          <Avatar
            src={avatarUrl || undefined}
            size={80}
            radius="md"
            alt={card.name}
            color="blue"
          >
            {!avatarUrl ? card.name.charAt(0).toUpperCase() : null}
          </Avatar>
          <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
            <Text fw={700} size="lg" lineClamp={1}>
              {card.name}
            </Text>
            <Text size="sm" c="dimmed" lineClamp={3}>
              {card.description || t('No description')}
            </Text>
          </Stack>
        </Flex>

        <Paper p="sm" withBorder>
          <Text size="xs" fw={600} c="dimmed" mb={4}>
            {t('Personality')}
          </Text>
          <Text size="sm" lineClamp={2}>
            {card.personality || t('Not specified')}
          </Text>
        </Paper>

        <Paper p="sm" withBorder>
          <Text size="xs" fw={600} c="dimmed" mb={4}>
            {t('Scenario')}
          </Text>
          <Text size="sm" lineClamp={2}>
            {card.scenario || t('Not specified')}
          </Text>
        </Paper>

        <Flex gap="sm" justify="flex-end">
          <Button variant="default" onClick={handleCancel}>
            {t('Cancel')}
          </Button>
          <Button onClick={handleImport}>{t('Import')}</Button>
        </Flex>
      </Stack>
    )
  }

  // --- Render: Importing ---
  const renderImporting = () => (
    <Box pos="relative" style={{ minHeight: 200 }}>
      <LoadingOverlay visible zIndex={1000} overlayProps={{ radius: 'sm', blur: 2 }} />
      <Stack align="center" justify="center" style={{ minHeight: 200 }}>
        <Text size="sm" c="dimmed">
          {t('Importing character...')}
        </Text>
      </Stack>
    </Box>
  )

  // --- Render: Error ---
  const renderError = () => (
    <Stack gap="md">
      <Alert variant="light" color="red" icon={<IconAlertCircle size={16} />} title={t('Import Failed')}>
        {error}
      </Alert>
      <Flex gap="sm" justify="flex-end">
        <Button variant="default" onClick={handleCancel}>
          {t('Cancel')}
        </Button>
        <Button variant="outline" onClick={handleTryAgain}>
          {t('Try Again')}
        </Button>
      </Flex>
    </Stack>
  )

  // --- Main render ---
  return (
    <Modal
      opened={opened}
      onClose={handleCancel}
      title={t('Import Character Card')}
      size="lg"
      closeOnClickOutside={!isLocked}
      closeOnEscape={!isLocked}
    >
      {state === 'idle' && renderIdle()}
      {state === 'parsing' && renderParsing()}
      {state === 'preview' && renderPreview()}
      {state === 'importing' && renderImporting()}
      {state === 'error' && renderError()}
    </Modal>
  )
}