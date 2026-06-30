import { type FC } from 'react'
import { Paper, Text, Group, Badge, Stack, ActionIcon, Tooltip } from '@mantine/core'
import { IconTrash, IconBook } from '@tabler/icons-react'

interface WorldBookEntryItemProps {
  id: string
  name: string
  entryCount: number
  onDelete: (id: string) => void
}

export const WorldBookEntryItem: FC<WorldBookEntryItemProps> = ({ id, name, entryCount, onDelete }) => {
  return (
    <Paper p="sm" withBorder>
      <Group justify="space-between" align="center">
        <Group gap="sm">
          <IconBook size={20} style={{ color: 'var(--mantine-color-blue-5)' }} />
          <Stack gap={0}>
            <Text size="sm" fw={500} lineClamp={1}>{name}</Text>
            <Text size="xs" c="dimmed">
              {entryCount} {entryCount === 1 ? 'entry' : 'entries'}
            </Text>
          </Stack>
        </Group>
        <Group gap="xs">
          <Badge size="sm" variant="light" color="gray">{id.slice(0, 8)}…</Badge>
          <Tooltip label="Delete world book">
            <ActionIcon color="red" variant="subtle" size="sm" onClick={() => onDelete(id)}>
              <IconTrash size={14} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Group>
    </Paper>
  )
}
