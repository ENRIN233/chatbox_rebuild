import { createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  Button,
  Flex,
  Grid,
  LoadingOverlay,
  Stack,
  Text,
} from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getCharacterStore, replaceMacros } from '@/character'
import type { CharacterSummary } from '@/character'
import type { Message } from '@shared/types'
import { createSession } from '@/stores/chatStore'
import { v4 as uuidv4 } from 'uuid'
import { CharacterCardLarge } from '@/components/character/CharacterCardLarge'
import { CharacterGalleryToolbar } from '@/components/character/CharacterGalleryToolbar'
import { CharacterDetailModal } from './-components/CharacterDetailModal'
import { CharacterImportDialog } from './-components/CharacterImportDialog'

export const Route = createFileRoute('/characters/')({
  component: CharactersGallery,
})

const PAGE_SIZE = 50

function CharactersGallery() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [characters, setCharacters] = useState<CharacterSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  // Filtering / sorting state
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [sortBy, setSortBy] = useState<'name' | 'updatedAt'>('updatedAt')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false)

  const loadCharacters = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const store = getCharacterStore()
      const list = await store.list()
      setCharacters(list)
    } catch {
      setError(t('Failed to load characters'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadCharacters()
  }, [loadCharacters])

  // Collect unique tags from all characters
  const availableTags = useMemo(() => {
    const tagSet = new Set<string>()
    for (const ch of characters) {
      for (const tag of ch.tags.split(',').map((_t) => _t.trim()).filter(Boolean)) {
        tagSet.add(tag.toLowerCase())
      }
    }
    return [...tagSet].sort()
  }, [characters])

  // Filtering logic
  const filteredCharacters = useMemo(() => {
    let result = characters

    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      result = result.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.tags.toLowerCase().includes(q) ||
          (c.description || '').toLowerCase().includes(q),
      )
    }

    if (selectedTags.length > 0) {
      result = result.filter((c) => {
        const cardTags = c.tags.split(',').map((_t) => _t.trim().toLowerCase())
        return selectedTags.every((st) => cardTags.includes(st.toLowerCase()))
      })
    }

    if (showFavoritesOnly) {
      result = result.filter((c) => c.favorited)
    }

    result = [...result].sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name) * dir
      }
      return (a.updatedAt - b.updatedAt) * dir
    })

    return result
  }, [characters, searchQuery, selectedTags, sortBy, sortDir, showFavoritesOnly])

  const visibleCharacters = filteredCharacters.slice(0, visibleCount)
  const hasMore = visibleCharacters.length < filteredCharacters.length

  const handleImported = useCallback(() => {
    setImportOpen(false)
    loadCharacters()
  }, [loadCharacters])

  const handleDelete = useCallback(
    async (characterId: string) => {
      const store = getCharacterStore()
      await store.delete(characterId)
      setSelectedId(null)
      loadCharacters()
    },
    [loadCharacters],
  )

  const handleStartChat = useCallback(
    async (
      characterId: string,
      characterName: string,
      avatarBlobKey: string | null,
      selectedGreeting: string,
      worldBookId?: string,
      presetId?: string,
    ) => {
      setSelectedId(null)

      try {
        let messages: Message[] = []
        if (selectedGreeting) {
          const greetingText = replaceMacros(selectedGreeting, characterName, 'User')
          messages = [
            {
              id: uuidv4(),
              role: 'assistant',
              contentParts: [{ type: 'text', text: greetingText }],
              timestamp: Date.now(),
            } as Message,
          ]
        }

        const session = await createSession({
          type: 'chat',
          name: characterName,
          messages,
          characterId,
          characterName,
          assistantAvatarKey: avatarBlobKey || undefined,
          worldBookId,
          presetId,
        })

        navigate({
          to: '/session/$sessionId',
          params: { sessionId: session.id },
        })
      } catch (err) {
        console.error('[Character] Failed to create character session:', err)
      }
    },
    [navigate],
  )

  const handleCardStartChat = useCallback(
    (id: string) => {
      setSelectedId(id)
    },
    [],
  )

  const handleToggleFavorite = useCallback(
    async (id: string, _favorited: boolean) => {
      const store = getCharacterStore()
      await store.toggleFavorite(id)
      // Reload to get fresh state
      loadCharacters()
    },
    [loadCharacters],
  )

  const handleTagClick = useCallback((tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev : [...prev, tag],
    )
  }, [])

  const handleSortChange = useCallback((by: string, dir: string) => {
    setSortBy(by as 'name' | 'updatedAt')
    setSortDir(dir as 'asc' | 'desc')
  }, [])

  const handleLoadMore = useCallback(() => {
    setVisibleCount((prev) => prev + PAGE_SIZE)
  }, [])

  // Reset visible count when filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [searchQuery, selectedTags, sortBy, sortDir, showFavoritesOnly])

  return (
    <Stack px="sm" py="xl" gap="lg" className="max-w-7xl mx-auto">
      {/* Toolbar */}
      <CharacterGalleryToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedTags={selectedTags}
        availableTags={availableTags}
        onTagToggle={(tag) =>
          setSelectedTags((prev) =>
            prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
          )
        }
        onClearTags={() => setSelectedTags([])}
        sortBy={sortBy}
        sortDir={sortDir}
        onSortChange={handleSortChange}
        showFavoritesOnly={showFavoritesOnly}
        onFavoritesToggle={() => setShowFavoritesOnly((prev) => !prev)}
        totalCount={characters.length}
        filteredCount={filteredCharacters.length}
      />

      {/* Header with import button */}
      <Flex justify="flex-end">
        <Button
          leftSection={<IconPlus size={18} />}
          onClick={() => setImportOpen(true)}
          variant="light"
        >
          {t('Import Character')}
        </Button>
      </Flex>

      {/* Content area */}
      <div style={{ position: 'relative', minHeight: 200 }}>
        <LoadingOverlay visible={loading} />

        {/* Error state */}
        {error && !loading && (
          <div className="py-12 text-center">
            <Stack align="center" gap="md">
              <Text c="chatbox-error">{error}</Text>
              <Button variant="light" onClick={loadCharacters}>
                {t('Retry')}
              </Button>
            </Stack>
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && characters.length === 0 && (
          <div className="py-12 text-center">
            <Stack align="center" gap="md">
              <Text c="dimmed" size="sm">
                {t('No characters yet.')}
              </Text>
              <Button
                leftSection={<IconPlus size={18} />}
                onClick={() => setImportOpen(true)}
                variant="light"
              >
                {t('Import Character')}
              </Button>
            </Stack>
          </div>
        )}

        {/* No results state */}
        {!loading && !error && characters.length > 0 && filteredCharacters.length === 0 && (
          <div className="py-12 text-center">
            <Stack align="center" gap="md">
              <Text c="dimmed" size="sm">
                {t('No characters match your filters.')}
              </Text>
              <Button
                variant="light"
                onClick={() => {
                  setSearchQuery('')
                  setSelectedTags([])
                  setShowFavoritesOnly(false)
                }}
              >
                {t('Clear Filters')}
              </Button>
            </Stack>
          </div>
        )}

        {/* Gallery grid */}
        {!loading && !error && filteredCharacters.length > 0 && (
          <>
            <Grid gutter="md">
              {visibleCharacters.map((ch) => (
                <Grid.Col
                  span={{ base: 12, sm: 6, md: 4, lg: 3 }}
                  key={ch.id}
                >
                  <CharacterCardLarge
                    character={ch}
                    onStartChat={handleCardStartChat}
                    onToggleFavorite={handleToggleFavorite}
                    onTagClick={handleTagClick}
                  />
                </Grid.Col>
              ))}
            </Grid>

            {/* Load more */}
            {hasMore && (
              <Flex justify="center" mt="xl">
                <Button variant="light" onClick={handleLoadMore}>
                  {t('Load More ({{remaining}} remaining)', { remaining: filteredCharacters.length - visibleCharacters.length })}
                </Button>
              </Flex>
            )}
          </>
        )}
      </div>

      {/* Import Dialog */}
      <CharacterImportDialog
        opened={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={handleImported}
      />

      {/* Detail Modal */}
      <CharacterDetailModal
        characterId={selectedId}
        opened={selectedId !== null}
        onClose={() => setSelectedId(null)}
        onStartChat={handleStartChat}
        onDelete={handleDelete}
      />
    </Stack>
  )
}
