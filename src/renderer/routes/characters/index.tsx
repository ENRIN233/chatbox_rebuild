import { createFileRoute } from '@tanstack/react-router'
import { Button, Flex, Grid, Stack, Text, LoadingOverlay } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { useCallback, useEffect, useState } from 'react'
import { getCharacterStore } from '@/character'
import type { CharacterSummary } from '@/character'
import { CharacterItem } from './-components/CharacterItem'
import { CharacterDetailModal } from './-components/CharacterDetailModal'
import { CharacterImportDialog } from './-components/CharacterImportDialog'

export const Route = createFileRoute('/characters/')({
  component: CharactersGallery,
})

function CharactersGallery() {
  const [characters, setCharacters] = useState<CharacterSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const loadCharacters = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const store = getCharacterStore()
      const list = await store.list()
      setCharacters(list)
    } catch (err) {
      setError('Failed to load characters')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadCharacters()
  }, [loadCharacters])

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
    (_characterId: string, _characterName: string, _avatarBlobKey: string | null) => {
      // TODO: Will be connected in Task 5 (session creation from character)
      setSelectedId(null)
    },
    [],
  )

  return (
    <Stack px="sm" py="xl" gap="lg" className="max-w-7xl">
      {/* Header */}
      <Flex justify="flex-end">
        <Button
          leftSection={<IconPlus size={18} />}
          onClick={() => setImportOpen(true)}
          variant="light"
        >
          Import Character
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
                Retry
              </Button>
            </Stack>
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && characters.length === 0 && (
          <div className="py-12 text-center">
            <Stack align="center" gap="md">
              <Text c="dimmed" size="sm">
                No characters yet.
              </Text>
              <Button
                leftSection={<IconPlus size={18} />}
                onClick={() => setImportOpen(true)}
                variant="light"
              >
                Import Character
              </Button>
            </Stack>
          </div>
        )}

        {/* List state */}
        {!loading && !error && characters.length > 0 && (
          <Grid gutter="xs">
            {characters.map((ch) => (
              <Grid.Col span={{ base: 12, sm: 6, md: 4, lg: 3 }} key={ch.id}>
                <CharacterItem
                  character={ch}
                  onStartChat={(id) => setSelectedId(id)}
                  onDelete={(id) => { handleDelete(id) }}
                />
              </Grid.Col>
            ))}
          </Grid>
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