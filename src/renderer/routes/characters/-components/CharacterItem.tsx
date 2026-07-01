import { ActionIcon, Avatar, Flex, Stack, Text } from '@mantine/core'
import type { CharacterSummary } from '@/character'
import { IconDots, IconMessageCircle2Filled, IconTrash } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import ActionMenu from '@/components/ActionMenu'
import { ScalableIcon } from '@/components/common/ScalableIcon'
import { ImageInStorage } from '@/components/Image'

export interface CharacterItemProps {
  character: CharacterSummary
  onStartChat: (id: string) => void
  onDelete: (id: string) => void
}

export function CharacterItem({ character, onStartChat, onDelete }: CharacterItemProps) {
  const { t } = useTranslation()
  return (
    <Stack
      onClick={() => onStartChat(character.id)}
      className="
        group
        relative
        p-xs
        gap-xs
        rounded-md
        border border-solid border-chatbox-border-primary
        bg-chatbox-background-primary
        cursor-pointer
      "
    >
      {/* Header: Avatar + Name */}
      <Flex align="center" gap="xs">
        {character.avatarBlobKey ? (
          <Avatar size={36} radius="md" className="flex-shrink-0">
            <ImageInStorage storageKey={character.avatarBlobKey} className="object-cover object-center w-full h-full" />
          </Avatar>
        ) : (
          <Stack
            w={36}
            h={36}
            align="center"
            justify="center"
            className="flex-shrink-0 rounded-md bg-chatbox-background-brand-secondary"
          >
            <ScalableIcon icon={IconMessageCircle2Filled} size={20} className="text-chatbox-tint-brand" />
          </Stack>
        )}

        <Text
          fw={600}
          size="sm"
          c="chatbox-secondary"
          lineClamp={2}
          className="flex-1 leading-snug"
        >
          {character.name}
        </Text>

        <Flex gap={0} align="center" onClick={(e) => e.stopPropagation()}>
          <ActionMenu
            position="bottom-end"
            items={[
              {
                text: t('Start Chat'),
                icon: IconMessageCircle2Filled,
                onClick: () => onStartChat(character.id),
              },
              {
                divider: true,
              },
              {
                doubleCheck: true,
                text: t('Delete'),
                icon: IconTrash,
                onClick: () => onDelete(character.id),
              },
            ]}
          >
            <ActionIcon variant="transparent" size={28} color="chatbox-tertiary">
              <ScalableIcon icon={IconDots} size={16} />
            </ActionIcon>
          </ActionMenu>
        </Flex>
      </Flex>

      {/* Footer: Tags */}
      {(character.tags) && (
        <Flex align="center" mt="auto">
          <Flex gap="xxs" wrap="wrap" className="flex-1 flex-nowrap">
            {character.tags.split(',').filter(Boolean).map((tag) => (
              <Text
                key={tag}
                span
                size="xs"
                c="chatbox-brand"
                px={6}
                py={2}
                className="block rounded-full bg-chatbox-background-brand-secondary"
              >
                {tag.trim()}
              </Text>
            ))}
          </Flex>
        </Flex>
      )}
    </Stack>
  )
}

export default CharacterItem