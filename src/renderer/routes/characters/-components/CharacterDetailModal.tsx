import { Button, Flex, LoadingOverlay, Modal, Stack, Text } from '@mantine/core'
import { IconMessageCircle2Filled, IconTrash } from '@tabler/icons-react'
import { useCallback, useEffect, useState } from 'react'
import { getCharacterStore } from '@/character'
import type { CharacterCard } from '@/character'
import { ScalableIcon } from '@/components/common/ScalableIcon'
import { ImageInStorage } from '@/components/Image'

export interface CharacterDetailModalProps {
  characterId: string | null
  opened: boolean
  onClose: () => void
  onStartChat: (characterId: string, characterName: string, avatarBlobKey: string | null) => void
  onDelete: (characterId: string) => void
}

export function CharacterDetailModal({
  characterId,
  opened,
  onClose,
  onStartChat,
  onDelete,
}: CharacterDetailModalProps) {
  const [card, setCard] = useState<CharacterCard | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const loadCard = useCallback(async () => {
    if (!characterId) {
      setCard(null)
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const store = getCharacterStore()
      const result = await store.get(characterId)
      if (!result) {
        setError('Character not found. It may have been deleted.')
      }
      setCard(result)
    } catch (err) {
      setError('Failed to load character data.')
    } finally {
      setLoading(false)
    }
  }, [characterId])

  useEffect(() => {
    if (opened && characterId) {
      loadCard()
    } else if (!opened) {
      setCard(null)
      setError(null)
      setConfirmDelete(false)
    }
  }, [opened, characterId, loadCard])

  const avatarBlobKey = characterId ? `char_avatar:${characterId}` : null

  const handleStartChat = () => {
    if (!card) return
    onStartChat(characterId!, card.name, avatarBlobKey)
  }

  const handleDelete = () => {
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    onDelete(characterId!)
  }

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={card?.name || 'Character Details'}
      size="lg"
      zIndex={2000}
    >
      <div style={{ position: 'relative', minHeight: 200 }}>
        <LoadingOverlay visible={loading} />

        {error && !card && !loading && (
          <Stack align="center" gap="md" py="xl">
            <Text c="chatbox-error">{error}</Text>
            <Button variant="light" onClick={loadCard}>
              Retry
            </Button>
          </Stack>
        )}

        {card && !loading && (
          <Stack gap="md">
            {/* Avatar + Name header */}
            <Flex align="center" gap="md">
              <div className="w-[72px] h-[72px] flex-shrink-0 rounded-lg overflow-hidden bg-chatbox-background-brand-secondary">
                {avatarBlobKey ? (
                  <ImageInStorage
                    storageKey={avatarBlobKey}
                    className="object-cover object-center w-full h-full"
                  />
                ) : (
                  <Flex align="center" justify="center" className="w-full h-full">
                    <ScalableIcon
                      icon={IconMessageCircle2Filled}
                      size={32}
                      className="text-chatbox-tint-brand"
                    />
                  </Flex>
                )}
              </div>
              <Stack gap={4}>
                <Text fw={700} size="lg" c="chatbox-primary">
                  {card.name}
                </Text>
                {card.tags && (
                  <Flex gap="xxs" wrap="wrap">
                    {card.tags.split(',').filter(Boolean).map((tag) => (
                      <Text
                        key={tag}
                        span
                        size="xs"
                        c="chatbox-brand"
                        px={6}
                        py={2}
                        className="rounded-full bg-chatbox-background-brand-secondary"
                      >
                        {tag.trim()}
                      </Text>
                    ))}
                  </Flex>
                )}
              </Stack>
            </Flex>

            {/* Description */}
            {card.description && (
              <Stack gap={4}>
                <Text fw={600} size="sm" c="chatbox-secondary">
                  Description
                </Text>
                <Text size="sm" c="chatbox-secondary" className="whitespace-pre-wrap">
                  {card.description}
                </Text>
              </Stack>
            )}

            {/* Personality */}
            {card.personality && (
              <Stack gap={4}>
                <Text fw={600} size="sm" c="chatbox-secondary">
                  Personality
                </Text>
                <Text size="sm" c="chatbox-secondary" className="whitespace-pre-wrap">
                  {card.personality}
                </Text>
              </Stack>
            )}

            {/* Scenario */}
            {card.scenario && (
              <Stack gap={4}>
                <Text fw={600} size="sm" c="chatbox-secondary">
                  Scenario
                </Text>
                <Text size="sm" c="chatbox-secondary" className="whitespace-pre-wrap">
                  {card.scenario}
                </Text>
              </Stack>
            )}

            {/* Metadata */}
            {(card.creator || card.character_version) && (
              <Flex gap="md">
                {card.creator && (
                  <Text size="xs" c="chatbox-tertiary">
                    Creator: {card.creator}
                  </Text>
                )}
                {card.character_version && (
                  <Text size="xs" c="chatbox-tertiary">
                    Version: {card.character_version}
                  </Text>
                )}
              </Flex>
            )}

            {/* Actions */}
            <Flex justify="space-between" mt="sm">
              <Button
                leftSection={<ScalableIcon icon={IconMessageCircle2Filled} size={18} />}
                onClick={handleStartChat}
                color="chatbox-brand"
              >
                Start Chat
              </Button>
              <Flex gap="xs">
                {confirmDelete && (
                  <Button variant="outline" onClick={() => setConfirmDelete(false)}>
                    Cancel
                  </Button>
                )}
                <Button
                  leftSection={<ScalableIcon icon={IconTrash} size={18} />}
                  onClick={handleDelete}
                  color={confirmDelete ? 'chatbox-error' : 'chatbox-gray'}
                  variant={confirmDelete ? 'filled' : 'outline'}
                >
                  {confirmDelete ? 'Confirm Delete?' : 'Delete'}
                </Button>
              </Flex>
            </Flex>
          </Stack>
        )}
      </div>
    </Modal>
  )
}

export default CharacterDetailModal