import { type FC } from 'react'
import { Stack, TextInput, Group, Text, Badge, Button, Paper, ScrollArea } from '@mantine/core'
import { IconSearch, IconPlus } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import type { WorldEntry } from '@/character/world-book'

interface WorldBookEntryListProps {
  entries: WorldEntry[]
  selectedId: string | null
  onSelect: (id: string) => void
  onSearchChange: (query: string) => void
  onCreateNew: () => void
}

export const WorldBookEntryList: FC<WorldBookEntryListProps> = ({
  entries,
  selectedId,
  onSelect,
  onSearchChange,
  onCreateNew,
}) => {
  const { t } = useTranslation()

  return (
    <Stack gap="xs" h="100%">
      <Group justify="space-between" align="center" px="xs">
        <Text size="sm" fw={600}>{t('Entries')}</Text>
        <Badge size="sm" variant="light" color="gray">{entries.length} {t('entry')}</Badge>
      </Group>
      <TextInput
        placeholder={(t('Search entries...') as string)}
        size="xs"
        leftSection={<IconSearch size={14} />}
        onChange={(e) => onSearchChange(e.currentTarget.value)}
      />
      <ScrollArea style={{ flex: 1 }} offsetScrollbars>
        <Stack gap={4}>
          {entries.length === 0 ? (
            <Text size="sm" c="dimmed" ta="center" py="lg">{t('No entries found')}</Text>
          ) : (
            entries.map((entry) => (
              <Paper
                key={entry.id}
                p="xs"
                withBorder
                style={{
                  cursor: 'pointer',
                  outline: selectedId === entry.id ? '2px solid var(--mantine-color-blue-5)' : undefined,
                  opacity: entry.enabled === false ? 0.5 : 1,
                }}
                onClick={() => onSelect(entry.id)}
              >
                <Stack gap={2}>
                  <Group justify="space-between" align="center">
                    <Text size="sm" fw={500} lineClamp={1}>{entry.title || entry.id.slice(0, 8)}</Text>
                    <Badge
                      size="xs"
                      variant="light"
                      color={entry.enabled === false ? 'red' : 'green'}
                    >
                      {entry.enabled === false ? t('Disabled') : t('Enabled')}
                    </Badge>
                  </Group>
                  <Text size="xs" c="dimmed" lineClamp={1}>
                    {entry.content?.slice(0, 50) || t('No content')}
                  </Text>
                  <Group gap={4}>
                    <Badge size="xs" variant="filled" color="blue">
                      {(entry.keys || []).length} {t('keywords')}
                    </Badge>
                  </Group>
                </Stack>
              </Paper>
            ))
          )}
        </Stack>
      </ScrollArea>
      <Button
        size="xs"
        variant="light"
        fullWidth
        leftSection={<IconPlus size={14} />}
        onClick={onCreateNew}
      >
        {t('Create New Entry')}
      </Button>
    </Stack>
  )
}
