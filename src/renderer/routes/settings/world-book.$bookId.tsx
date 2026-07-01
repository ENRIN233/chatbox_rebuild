import { useState, useEffect, useCallback } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Stack, Box, Group, Loader, Text, Alert, Button, Collapse, Divider } from '@mantine/core'
import { IconAlertCircle, IconTestPipe } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { getWorldBookStore, DEFAULT_WORLD_BOOK_SETTINGS } from '@/character/world-book'
import type { WorldBookSettings, WorldEntry, ActivatedEntry } from '@/character/world-book'
import { WorldBookHeader } from '@/components/world-book/WorldBookHeader'
import { WorldBookEntryList } from '@/components/world-book/WorldBookEntryList'
import { WorldBookEntryForm } from '@/components/world-book/WorldBookEntryForm'
import { WorldBookSettingsModal } from '@/components/world-book/WorldBookSettingsModal'
import { WorldBookTestPanel } from '@/components/world-book/WorldBookTestPanel'

export const Route = createFileRoute('/settings/world-book/$bookId')({
  component: RouteComponent,
})

function RouteComponent() {
  const { t } = useTranslation()
  const { bookId } = Route.useParams()

  const store = getWorldBookStore()

  // Data state
  const [bookName, setBookName] = useState('')
  const [settings, setSettings] = useState<WorldBookSettings>(DEFAULT_WORLD_BOOK_SETTINGS)
  const [entries, setEntries] = useState<WorldEntry[]>([])
  const [filteredEntries, setFilteredEntries] = useState<WorldEntry[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [settingsOpened, setSettingsOpened] = useState(false)
  const [testPanelOpen, setTestPanelOpen] = useState(false)

  const loadBook = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const book = await store.get(bookId)
      if (!book) {
        setError(t('World book not found') as string)
        return
      }
      setBookName((book as any).name || 'Untitled')
      setSettings({
        scanDepth: book.scanDepth ?? DEFAULT_WORLD_BOOK_SETTINGS.scanDepth,
        includeNames: book.includeNames ?? DEFAULT_WORLD_BOOK_SETTINGS.includeNames,
        budget: book.budget ?? DEFAULT_WORLD_BOOK_SETTINGS.budget,
        contextPercent: book.contextPercent ?? DEFAULT_WORLD_BOOK_SETTINGS.contextPercent,
        minActivations: book.minActivations ?? DEFAULT_WORLD_BOOK_SETTINGS.minActivations,
        maxDepth: book.maxDepth ?? DEFAULT_WORLD_BOOK_SETTINGS.maxDepth,
        maxRecursionSteps: book.maxRecursionSteps ?? DEFAULT_WORLD_BOOK_SETTINGS.maxRecursionSteps,
        caseSensitiveKeys: book.caseSensitiveKeys ?? DEFAULT_WORLD_BOOK_SETTINGS.caseSensitiveKeys,
        matchWholeWords: book.matchWholeWords ?? DEFAULT_WORLD_BOOK_SETTINGS.matchWholeWords,
        insertionStrategy: book.insertionStrategy ?? DEFAULT_WORLD_BOOK_SETTINGS.insertionStrategy,
        alertOnOverflow: book.alertOnOverflow ?? DEFAULT_WORLD_BOOK_SETTINGS.alertOnOverflow,
        vectorStorageEnabled: book.vectorStorageEnabled ?? DEFAULT_WORLD_BOOK_SETTINGS.vectorStorageEnabled,
        vectorMaxEntries: book.vectorMaxEntries ?? DEFAULT_WORLD_BOOK_SETTINGS.vectorMaxEntries,
        vectorQueryMessages: book.vectorQueryMessages ?? DEFAULT_WORLD_BOOK_SETTINGS.vectorQueryMessages,
      })
      const allEntries = Object.values(book.entries)
      setEntries(allEntries)
      setFilteredEntries(allEntries)
    } catch {
      setError(t('Failed to load world book') as string)
    } finally {
      setLoading(false)
    }
  }, [bookId, store, t])

  useEffect(() => {
    loadBook()
  }, [loadBook])

  // Filter entries by search query
  useEffect(() => {
    if (!searchQuery.trim()) {
      setFilteredEntries(entries)
      return
    }
    const q = searchQuery.toLowerCase()
    setFilteredEntries(
      entries.filter(
        (e) =>
          (e.keys || []).some((k) => k.toLowerCase().includes(q)) ||
          (e.content || '').toLowerCase().includes(q) ||
          (e.title || '').toLowerCase().includes(q),
      ),
    )
  }, [entries, searchQuery])

  const selectedEntry = entries.find((e) => e.id === selectedId) || null

  const handleSaveEntry = useCallback(
    async (entry: WorldEntry) => {
      try {
        await store.updateEntry(bookId, entry.id, entry)
        setEntries((prev) => prev.map((e) => (e.id === entry.id ? entry : e)))
      } catch {
        setError(t('Failed to save entry') as string)
      }
    },
    [bookId, store, t],
  )

  const handleDeleteEntry = useCallback(
    async (entryId: string) => {
      try {
        await store.deleteEntry(bookId, entryId)
        setEntries((prev) => prev.filter((e) => e.id !== entryId))
        if (selectedId === entryId) setSelectedId(null)
      } catch {
        setError(t('Failed to delete entry') as string)
      }
    },
    [bookId, store, t, selectedId],
  )

  const handleCreateNew = useCallback(async () => {
    const uuidModule = await import('uuid')
    const newId = uuidModule.v4()
    const newEntry: WorldEntry = {
      id: newId,
      keys: [],
      secondary_keys: [],
      content: '',
      enabled: true,
      constant: false,
      vectorized: false,
      insertion_order: 100,
      position: 'after_char_defs',
      depth: 0,
      role: 'system',
      probability: 100,
      group: '',
      groupWeight: 100,
      selective_logic: 'AND_ANY',
      caseSensitive: false,
      matchWholeWords: true,
      delay_until_recursion: false,
      non_recursable: false,
      prevent_recursion: false,
      recursionLevel: 1,
      sticky: 0,
      cooldown: 0,
      delay: 0,
      character_filter: '',
      character_exclude_filter: '',
      scan_depth: null,
      outletName: '',
      automation_id: '',
      title: '',
      useGroupScoring: false,
      triggerTypes: ['normal'],
      extraSources: {
        characterDescription: false,
        characterPersonality: false,
        scenario: false,
        personaDescription: false,
        characterNote: false,
        creatorNotes: false,
      },
    } as WorldEntry

    try {
      await store.addEntry(bookId, newEntry)
      setEntries((prev) => [...prev, newEntry])
      setSelectedId(newEntry.id)
    } catch {
      setError(t('Failed to create entry') as string)
    }
  }, [bookId, store, t])

  const handleSettingsSave = useCallback(
    async (newSettings: WorldBookSettings) => {
      try {
        await store.updateSettings(bookId, newSettings)
        setSettings(newSettings)
        setSettingsOpened(false)
      } catch {
        setError(t('Failed to save settings') as string)
      }
    },
    [bookId, store, t],
  )

  const handleExport = useCallback(async () => {
    try {
      const blob = await store.exportToJSON(bookId)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${bookName || 'world-book'}.json`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch {
      setError(t('Failed to export world book') as string)
    }
  }, [bookId, store, bookName, t])

  const handleTestMatch = useCallback(
    async (text: string): Promise<ActivatedEntry[]> => {
      return store.testMatch(bookId, text)
    },
    [bookId, store],
  )

  if (loading) {
    return (
      <Stack align="center" py="xl" h="100%" justify="center">
        <Loader size="sm" />
        <Text size="sm" c="dimmed">{t('Loading world book...')}</Text>
      </Stack>
    )
  }

  if (error && entries.length === 0) {
    return (
      <Stack py="xl" px="md">
        <Alert variant="light" color="red" icon={<IconAlertCircle size={14} />} title={t('Error')}>
          {error}
        </Alert>
      </Stack>
    )
  }

  return (
    <Stack gap={0} h="100%">
      {/* Header */}
      <WorldBookHeader
        bookName={bookName}
        entryCount={entries.length}
        onSettings={() => setSettingsOpened(true)}
        onExport={handleExport}
      />

      <Divider />

      {/* Main split panel */}
      <Box style={{ flex: 1, display: 'flex', overflow: 'hidden', minHeight: 0 }}>
        {/* Left: Entry List */}
        <Box
          style={{
            width: 280,
            flexShrink: 0,
            borderRight: '1px solid var(--mantine-color-gray-3)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          <WorldBookEntryList
            entries={filteredEntries}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onSearchChange={setSearchQuery}
            onCreateNew={handleCreateNew}
          />
        </Box>

        {/* Right: Entry Form */}
        <Box style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <WorldBookEntryForm
            entry={selectedEntry}
            onSave={handleSaveEntry}
            onDelete={handleDeleteEntry}
          />
        </Box>
      </Box>

      {/* Error alert */}
      {error && (
        <Alert
          variant="light"
          color="red"
          icon={<IconAlertCircle size={14} />}
          withCloseButton
          onClose={() => setError('')}
          style={{ position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 100 }}
        >
          {error}
        </Alert>
      )}

      {/* Test panel toggle */}
      <Divider />
      <Group px="xs" py={4}>
        <Button
          size="xs"
          variant="subtle"
          leftSection={<IconTestPipe size={14} />}
          onClick={() => setTestPanelOpen(!testPanelOpen)}
        >
          {t('Test Match')}
        </Button>
      </Group>
      <Collapse in={testPanelOpen}>
        <Box px="xs" pb="xs">
          <WorldBookTestPanel bookId={bookId} onTest={handleTestMatch} />
        </Box>
      </Collapse>

      {/* Settings modal */}
      <WorldBookSettingsModal
        opened={settingsOpened}
        settings={settings}
        onSave={handleSettingsSave}
        onClose={() => setSettingsOpened(false)}
      />
    </Stack>
  )
}
