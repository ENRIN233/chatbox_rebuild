import {
  ActionIcon,
  Avatar,
  Badge,
  Flex,
  HoverCard,
  Stack,
  Text,
} from '@mantine/core'
import { IconStar, IconStarFilled } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import type { CharacterSummary } from '@/character'
import { ImageInStorage } from '@/components/Image'

export interface CharacterCardLargeProps {
  character: CharacterSummary
  onStartChat: (id: string) => void
  onToggleFavorite: (id: string, favorited: boolean) => void
  onTagClick: (tag: string) => void
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

export function CharacterCardLarge({
  character,
  onStartChat,
  onToggleFavorite,
  onTagClick,
}: CharacterCardLargeProps) {
  const { t } = useTranslation()
  const tags = character.tags
    ? character.tags.split(',').map((_t) => _t.trim()).filter(Boolean)
    : []

  return (
    <HoverCard width={320} shadow="md" openDelay={400}>
      <HoverCard.Target>
        <Stack
          onClick={() => onStartChat(character.id)}
          className="
            group
            relative
            rounded-lg
            border border-solid border-chatbox-border-primary
            bg-chatbox-background-primary
            cursor-pointer
            overflow-hidden
            transition-shadow
            hover:shadow-md
          "
          gap={0}
        >
          {/* Avatar */}
          <div className="w-full h-[180px] overflow-hidden bg-chatbox-background-brand-secondary">
            {character.avatarBlobKey ? (
              <ImageInStorage
                storageKey={character.avatarBlobKey}
                className="object-cover object-center w-full h-full"
              />
            ) : (
              <Flex
                align="center"
                justify="center"
                className="w-full h-full"
              >
                <Avatar size={80} radius={40} color="brand">
                  {getInitials(character.name)}
                </Avatar>
              </Flex>
            )}
          </div>

          {/* Content */}
          <Stack gap="xs" p="sm">
            {/* Name */}
            <Text fw={600} size="md" c="chatbox-primary" lineClamp={1}>
              {character.name}
            </Text>

            {/* Tags */}
            {tags.length > 0 && (
              <Flex gap={4} wrap="wrap">
                {tags.slice(0, 4).map((tag) => (
                  <Badge
                    key={tag}
                    size="sm"
                    variant="light"
                    color="brand"
                    styles={{ label: { textTransform: 'none' } }}
                    onClick={(e) => {
                      e.stopPropagation()
                      onTagClick(tag)
                    }}
                  >
                    {tag}
                  </Badge>
                ))}
                {tags.length > 4 && (
                  <Badge size="sm" variant="outline" color="gray">
                    +{tags.length - 4}
                  </Badge>
                )}
              </Flex>
            )}

            {/* Description preview */}
            {character.description && (
              <Text size="sm" c="chatbox-secondary" lineClamp={2}>
                {character.description}
              </Text>
            )}

            {/* Favorite button */}
            <Flex justify="flex-end" mt="xs">
              <ActionIcon
                variant="transparent"
                size={28}
                color={character.favorited ? 'yellow' : 'gray'}
                onClick={(e) => {
                  e.stopPropagation()
                  onToggleFavorite(character.id, !character.favorited)
                }}
              >
                {character.favorited ? (
                  <IconStarFilled size={18} />
                ) : (
                  <IconStar size={18} />
                )}
              </ActionIcon>
            </Flex>
          </Stack>
        </Stack>
      </HoverCard.Target>

      {/* Hover preview */}
      <HoverCard.Dropdown>
        <Stack gap="sm">
          <Text fw={700} size="md">
            {character.name}
          </Text>
          {tags.length > 0 && (
            <Flex gap={4} wrap="wrap">
              {tags.map((tag) => (
                <Badge
                  key={tag}
                  size="sm"
                  variant="light"
                  color="brand"
                  styles={{ label: { textTransform: 'none' } }}
                >
                  {tag}
                </Badge>
              ))}
            </Flex>
          )}
          {character.description && (
            <Text size="sm" c="chatbox-secondary">
              {character.description}
            </Text>
          )}
          {character.createdAt && (
            <Text size="xs" c="chatbox-tertiary">
              {t('Created: ')}{new Date(character.createdAt).toLocaleDateString()}
            </Text>
          )}
        </Stack>
      </HoverCard.Dropdown>
    </HoverCard>
  )
}

export default CharacterCardLarge
