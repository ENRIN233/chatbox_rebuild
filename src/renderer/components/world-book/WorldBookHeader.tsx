import { type FC } from 'react'
import { Group, TextInput, Badge, Button, Text } from '@mantine/core'
import { IconSettings, IconDownload } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'

interface WorldBookHeaderProps {
  bookName: string
  entryCount: number
  onSettings: () => void
  onExport: () => void
}

export const WorldBookHeader: FC<WorldBookHeaderProps> = ({
  bookName,
  entryCount,
  onSettings,
  onExport,
}) => {
  const { t } = useTranslation()

  return (
    <Group justify="space-between" align="center" px="xs" py="sm" wrap="nowrap">
      <Group gap="xs" align="center" style={{ flex: 1, minWidth: 0 }}>
        <TextInput
          value={bookName}
          variant="unstyled"
          size="md"
          fw={700}
          readOnly
          styles={{
            input: {
              fontWeight: 700,
              fontSize: 'var(--mantine-font-size-md)',
              padding: 0,
              cursor: 'default',
            },
          }}
        />
        <Badge size="sm" variant="light" color="gray" style={{ flexShrink: 0 }}>
          {entryCount} {t('entries')}
        </Badge>
      </Group>
      <Group gap="xs" style={{ flexShrink: 0 }}>
        <Button size="xs" variant="subtle" leftSection={<IconSettings size={14} />} onClick={onSettings}>
          {t('Settings')}
        </Button>
        <Button size="xs" variant="subtle" leftSection={<IconDownload size={14} />} onClick={onExport}>
          {t('Export')}
        </Button>
      </Group>
    </Group>
  )
}
