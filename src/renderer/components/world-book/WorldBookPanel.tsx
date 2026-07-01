import { useState, useEffect, useCallback } from 'react'
import { Stack, Text, Button, Group, Loader, Alert } from '@mantine/core'
import { IconPlus, IconAlertCircle, IconBookOff } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from '@tanstack/react-router'
import { getWorldBookStore } from '@/character/world-book'
import { WorldBookEntryItem } from './WorldBookEntryItem'
import { WorldBookImportDialog } from './WorldBookImportDialog'

interface WorldBookPanelProps {
  onBookSelect?: (bookId: string) => void
  selectedBookId?: string | null
}

export function WorldBookPanel({ onBookSelect, selectedBookId }: WorldBookPanelProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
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
    } catch {
      setError(t('Failed to load world books.') as string)
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    loadBooks()
  }, [loadBooks])

  const handleDelete = useCallback(async (id: string) => {
    try {
      const store = getWorldBookStore()
      await store.delete(id)
      setBooks((prev) => prev.filter((b) => b.id !== id))
    } catch {
      setError(t('Failed to delete world book.'))
    }
  }, [t])

  const handleImported = useCallback((_bookId: string) => {
    loadBooks()
  }, [loadBooks])

  const handleClick = useCallback((bookId: string) => {
    if (onBookSelect) {
      onBookSelect(bookId)
    } else {
      navigate({ to: '/settings/world-book/$bookId', params: { bookId } })
    }
  }, [onBookSelect, navigate])

  if (loading) {
    return (
      <Stack align="center" py="xl">
        <Loader size="sm" />
        <Text size="sm" c="dimmed">{t('Loading world books...')}</Text>
      </Stack>
    )
  }

  return (
    <Stack gap="sm">
      <Group justify="space-between" align="center">
        <Text size="sm" fw={600}>{t('World Books')}</Text>
        <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={() => setImportOpened(true)}>
          {t('Import')}
        </Button>
      </Group>

      {error && (
        <Alert variant="light" color="red" icon={<IconAlertCircle size={14} />} title={t('Error')} withCloseButton onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {!loading && books.length === 0 && (
        <Stack align="center" py="lg" gap="xs">
          <IconBookOff size={32} style={{ color: 'var(--mantine-color-gray-5)' }} />
          <Text size="sm" c="dimmed">{t('No world books imported yet')}</Text>
          <Button size="xs" variant="outline" onClick={() => setImportOpened(true)} leftSection={<IconPlus size={12} />}>
            {t('Import your first world book')}
          </Button>
        </Stack>
      )}

      <Stack gap="xs">
        {books.map((book) => (
          <div
            key={book.id}
            onClick={() => handleClick(book.id)}
            style={{
              cursor: 'pointer',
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
