import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Button, Flex, Grid, Stack, Text, LoadingOverlay } from '@mantine/core'
import { IconPlus } from '@tabler/icons-react'
import { useCallback, useEffect, useState } from 'react'
import { getCharacterStore, replaceMacros } from '@/character'
import type { CharacterSummary } from '@/character'
import type { Message } from '@shared/types'
import { createSession } from '@/stores/chatStore'
import { v4 as uuidv4 } from 'uuid'
import { CharacterItem } from './-components/CharacterItem'
import { CharacterDetailModal } from './-components/CharacterDetailModal'
import { CharacterImportDialog } from './-components/CharacterImportDialog'

export const Route = createFileRoute('/characters/')({
  component: CharactersGallery,
})

function CharactersGallery() {
  const navigate = useNavigate()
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
    async (characterId: string, characterName: string, avatarBlobKey: string | null, selectedGreeting: string, worldBookId?: string, presetId?: string) => {
      setSelectedId(null)

      try {
        // Pre-seed the selected greeting as the first assistant message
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