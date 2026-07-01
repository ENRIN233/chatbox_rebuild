import { Button, Flex, LoadingOverlay, Modal, Paper, SegmentedControl, Stack, Text, Tooltip, Select, ActionIcon } from '@mantine/core'
import { IconBook, IconMessageCircle2Filled, IconPrescription, IconStar, IconStarFilled, IconTrash } from '@tabler/icons-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getCharacterStore, cleanGalContent, greetingTitle, getPresetStore, getMessageStyleStore } from '@/character'
import type { CharacterMessageStyle } from '@/character'
import { getWorldBookStore } from '@/character/world-book'
import type { CharacterCard } from '@/character'
import { ScalableIcon } from '@/components/common/ScalableIcon'
import { ImageInStorage } from '@/components/Image'
import { CharacterStyleEditor } from '@/components/character/CharacterStyleEditor'
import { CharacterVoiceSettings } from '@/components/character/CharacterVoiceSettings'

export interface CharacterDetailModalProps {
  characterId: string | null
  opened: boolean
  onClose: () => void
  onStartChat: (characterId: string, characterName: string, avatarBlobKey: string | null, selectedGreeting: string, worldBookId?: string, presetId?: string) => void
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
  const [selectedGreeting, setSelectedGreeting] = useState<string>('')
  const [worldBooks, setWorldBooks] = useState<Array<{ id: string; name: string }>>([])
  const [boundWorldBookId, setBoundWorldBookId] = useState<string | null>(null)
  const [presets, setPresets] = useState<Array<{ id: string; name: string }>>([])
  const [boundPresetId, setBoundPresetId] = useState<string | null>(null)
  const { t } = useTranslation()
  const [favorited, setFavorited] = useState(false)
  const [showStyleEditor, setShowStyleEditor] = useState(false)
  const [messageStyle, setMessageStyle] = useState<CharacterMessageStyle | null>(null)
  const [showVoiceSettings, setShowVoiceSettings] = useState(false)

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
      // Initialize greeting: prefer first_mes, fallback to first alternate, then empty
      setSelectedGreeting(result?.first_mes || result?.alternate_greetings?.[0] || '')
      // Load favorite state
      const favIds = await store.getFavoriteIds()
      setFavorited(favIds.includes(characterId))

      // Load message style
      const styleStore = getMessageStyleStore()
      const style = await styleStore.getStyle(characterId)
      setMessageStyle(style)
    } catch (err) {
      setError('Failed to load character data.')
    } finally {
      setLoading(false)
    }
  }, [characterId])

  const loadWorldBooks = useCallback(async () => {
    try {
      const store = getWorldBookStore()
      const list = await store.list()
      setWorldBooks(list)
      if (characterId) {
        const boundId = await store.getBoundBookId(characterId)
        setBoundWorldBookId(boundId)
      }
    } catch {
      // World book store may not have data
    }
  }, [characterId])

  const loadPresets = useCallback(async () => {
    try {
      const store = getPresetStore()
      const list = await store.list()
      setPresets(list)
      if (characterId) {
        const boundId = await store.getBoundPresetId(characterId)
        setBoundPresetId(boundId)
      }
    } catch {
      // Preset store may not have data
    }
  }, [characterId])

  useEffect(() => {
    if (opened && characterId) {
      loadCard()
      loadWorldBooks()
      loadPresets()
    } else if (!opened) {
      setCard(null)
      setError(null)
      setConfirmDelete(false)
      setSelectedGreeting('')
      setBoundWorldBookId(null)
      setBoundPresetId(null)
    }
  }, [opened, characterId, loadCard, loadWorldBooks, loadPresets])

  const handleWorldBookChange = useCallback(async (bookId: string | null) => {
    setBoundWorldBookId(bookId)
    if (characterId) {
      try {
        const store = getWorldBookStore()
        if (bookId) {
          await store.bindToCharacter(characterId, bookId)
        } else {
          await store.unbindFromCharacter(characterId)
        }
      } catch (err) {
        console.warn('[CharacterDetailModal] Failed to bind world book:', err)
      }
    }
  }, [characterId])

  const handlePresetChange = useCallback(async (presetId: string | null) => {
    setBoundPresetId(presetId)
    if (characterId) {
      try {
        const store = getPresetStore()
        if (presetId) {
          await store.bindToCharacter(characterId, presetId)
        } else {
          await store.unbindFromCharacter(characterId)
        }
      } catch (err) {
        console.warn('[CharacterDetailModal] Failed to bind preset:', err)
      }
    }
  }, [characterId])

  const avatarBlobKey = characterId ? `char_avatar:${characterId}` : null

  // Build the combined greeting list for the picker.
  // When alternate_greetings exist, prefer them (first_mes is often an HTML card wrapper in GAL-style cards).
  // Otherwise fall back to first_mes as the sole greeting.
  const allGreetings = useMemo(() => {
    if (!card) return []
    if (card.alternate_greetings?.length) return [...card.alternate_greetings]
    if (card.first_mes) return [card.first_mes]
    return []
  }, [card])

  const selectedGreetingIndex =
    allGreetings.length > 0 ? allGreetings.indexOf(selectedGreeting) : -1

  const hasMultipleGreetings = allGreetings.length > 1
  const useSegmentedControl =
    hasMultipleGreetings &&
    allGreetings.length <= 5 &&
    allGreetings.every((g) => g.length <= 100)

  const handleStartChat = () => {
    if (!card) return
    onStartChat(characterId!, card.name, avatarBlobKey, selectedGreeting, boundWorldBookId ?? undefined, boundPresetId ?? undefined)
  }

  const handleDelete = () => {
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    onDelete(characterId!)
  }

  const handleToggleFavorite = async () => {
    if (!characterId) return
    try {
      const store = getCharacterStore()
      await store.toggleFavorite(characterId)
      setFavorited((prev) => !prev)
    } catch (err) {
      console.warn('[CharacterDetailModal] Failed to toggle favorite:', err)
    }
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

            {/* Greeting Picker */}
            {hasMultipleGreetings && (
              <Stack gap={4}>
                <Text fw={600} size="sm" c="chatbox-secondary">
                  {t('Greeting')}
                </Text>
                {useSegmentedControl ? (
                  <SegmentedControl
                    value={String(selectedGreetingIndex)}
                    onChange={(val) => {
                      const idx = parseInt(val, 10)
                      if (idx >= 0 && idx < allGreetings.length) {
                        setSelectedGreeting(allGreetings[idx])
                      }
                    }}
                    data={allGreetings.map((g, i) => ({
                      value: String(i),
                      label: greetingTitle(g, i),
                    }))}
                    fullWidth
                  />
                ) : (
                  <Stack gap="xs">
                    {allGreetings.map((greeting, i) => {
                      const isSelected = i === selectedGreetingIndex
                      return (
                        <Tooltip
                          key={i}
                          label={greeting.length > 120 ? cleanGalContent(greeting) : undefined}
                          multiline
                          maw={400}
                          disabled={greeting.length <= 120}
                        >
                          <Paper
                            p="xs"
                            withBorder
                            style={{
                              cursor: 'pointer',
                              borderColor: isSelected
                                ? 'var(--mantine-color-brand-5)'
                                : undefined,
                              backgroundColor: isSelected
                                ? 'var(--mantine-color-brand-0)'
                                : undefined,
                            }}
                            onClick={() => setSelectedGreeting(greeting)}
                          >
                            <Flex gap="xs" align="flex-start">
                              <Text span size="xs" fw={600} c={isSelected ? 'chatbox-brand' : 'chatbox-tertiary'}>
                                {greetingTitle(greeting, i)}
                              </Text>
                              <Text span size="sm" lineClamp={2} className="whitespace-pre-wrap">
                                {cleanGalContent(greeting)}
                              </Text>
                            </Flex>
                          </Paper>
                        </Tooltip>
                      )
                    })}
                  </Stack>
                )}
              </Stack>
            )}

            {/* World Book Binding */}
            <Stack gap={4}>
              <Text fw={600} size="sm" c="chatbox-secondary">
                {t('World Book')}
              </Text>
              <Select
                placeholder={worldBooks.length === 0 ? t('No world books available. Import one in Settings.') : t('Bind a world book...')}
                data={worldBooks.map((wb) => ({ value: wb.id, label: wb.name }))}
                value={boundWorldBookId}
                onChange={(val) => handleWorldBookChange(val)}
                clearable
                searchable
                leftSection={<IconBook size={16} />}
                nothingFoundMessage={t('No world books found')}
              />
            </Stack>

            {/* Preset Binding */}
            <Stack gap={4}>
              <Text fw={600} size="sm" c="chatbox-secondary">
                {t('Preset')}
              </Text>
              <Select
                placeholder={presets.length === 0 ? t('No presets available. Import one in Settings.') : t('Bind a preset...')}
                data={presets.map((p) => ({ value: p.id, label: p.name }))}
                value={boundPresetId}
                onChange={(val) => handlePresetChange(val)}
                clearable
                searchable
                leftSection={<IconPrescription size={16} />}
                nothingFoundMessage={t('No presets found')}
              />
            </Stack>

            {/* Style Settings */}
            <Stack gap={4}>
              <Flex justify="space-between" align="center">
                <Text fw={600} size="sm" c="chatbox-secondary">
                  {t('Style')}
                </Text>
                <Button
                  size="xs"
                  variant="light"
                  onClick={() => setShowStyleEditor(!showStyleEditor)}
                >
                  {showStyleEditor ? t('Hide Style') : t('Customize Style')}
                </Button>
              </Flex>
              {showStyleEditor && characterId && (
                <CharacterStyleEditor
                  characterId={characterId}
                  style={messageStyle}
                  onSave={(style) => {
                    getMessageStyleStore().setStyle(characterId, style)
                    setMessageStyle(style)
                  }}
                  onReset={() => {
                    getMessageStyleStore().deleteStyle(characterId)
                    setMessageStyle(null)
                  }}
                />
              )}
            </Stack>

            {/* Voice Settings */}
            <Stack gap={4}>
              <Flex justify="space-between" align="center">
                <Text fw={600} size="sm" c="chatbox-secondary">
                  {t('Voice')}
                </Text>
                <Button
                  size="xs"
                  variant="light"
                  onClick={() => setShowVoiceSettings(!showVoiceSettings)}
                >
                  {showVoiceSettings ? t('Hide Voice') : t('Customize Voice')}
                </Button>
              </Flex>
              {showVoiceSettings && characterId && (
                <CharacterVoiceSettings characterId={characterId} />
              )}
            </Stack>

            {/* Actions */}
            <Flex justify="space-between" mt="sm">
              <Flex gap="xs">
                <ActionIcon
                  variant={favorited ? 'filled' : 'outline'}
                  color={favorited ? 'yellow' : 'gray'}
                  size="lg"
                  onClick={handleToggleFavorite}
                  title={favorited ? 'Remove from favorites' : 'Add to favorites'}
                >
                  {favorited ? <IconStarFilled size={18} /> : <IconStar size={18} />}
                </ActionIcon>
                <Button
                  leftSection={<ScalableIcon icon={IconMessageCircle2Filled} size={18} />}
                  onClick={handleStartChat}
                  color="chatbox-brand"
                  disabled={!selectedGreeting}
                >
                  Start Chat
                </Button>
              </Flex>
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