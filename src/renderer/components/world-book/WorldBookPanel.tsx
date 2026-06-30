import { useState, useEffect, useCallback } from 'react'
import { Stack, Text, Button, Group, Loader, Alert } from '@mantine/core'
import { IconPlus, IconAlertCircle, IconBookOff } from '@tabler/icons-react'
import { getWorldBookStore } from '@/character/world-book'
import { WorldBookEntryItem } from './WorldBookEntryItem'
import { WorldBookImportDialog } from './WorldBookImportDialog'

interface WorldBookPanelProps {
  onBookSelect?: (bookId: string) => void
  selectedBookId?: string | null
}

export function WorldBookPanel({ onBookSelect, selectedBookId }: WorldBookPanelProps) {
  const [books, setBooks] = useState<Array<{ id: string; name: string; entryCount: number }>>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [importOpened, setImportOpened] = useState(false)

  const loadBooks = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const store = getWorldBookStore()
      const list = await store.list()
      setBooks(list)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load world books.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadBooks()
  }, [loadBooks])

  const handleDelete = useCallback(async (id: string) => {
    try {
      const store = getWorldBookStore()
      await store.delete(id)
      setBooks((prev) => prev.filter((b) => b.id !== id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete world book.')
    }
  }, [])

  const handleImported = useCallback((_bookId: string) => {
    loadBooks()
  }, [loadBooks])

  if (loading) {
    return (
      <Stack align="center" py="xl">
        <Loader size="sm" />
        <Text size="sm" c="dimmed">Loading world books...</Text>
      </Stack>
    )
  }

  return (
    <Stack gap="sm">
      <Group justify="space-between" align="center">
        <Text size="sm" fw={600}>World Books</Text>
        <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={() => setImportOpened(true)}>
          Import
        </Button>
      </Group>

      {error && (
        <Alert variant="light" color="red" icon={<IconAlertCircle size={14} />} title="Error" withCloseButton onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {!loading && books.length === 0 && (
        <Stack align="center" py="lg" gap="xs">
          <IconBookOff size={32} style={{ color: 'var(--mantine-color-gray-5)' }} />
          <Text size="sm" c="dimmed">No world books imported yet</Text>
          <Button size="xs" variant="outline" onClick={() => setImportOpened(true)} leftSection={<IconPlus size={12} />}>
            Import your first world book
          </Button>
        </Stack>
      )}

      <Stack gap="xs">
        {books.map((book) => (
          <div
            key={book.id}
            onClick={() => onBookSelect?.(book.id)}
            style={{
              cursor: onBookSelect ? 'pointer' : undefined,
              outline: selectedBookId === book.id ? '2px solid var(--mantine-color-blue-5)' : undefined,
              borderRadius: 'var(--mantine-radius-sm)',
            }}
          >
            <WorldBookEntryItem
              id={book.id}
              name={book.name}
              entryCount={book.entryCount}
              onDelete={handleDelete}
            />
          </div>
        ))}
      </Stack>

      <WorldBookImportDialog
        opened={importOpened}
        onClose={() => setImportOpened(false)}
        onImported={handleImported}
      />
    </Stack>
  )
}
