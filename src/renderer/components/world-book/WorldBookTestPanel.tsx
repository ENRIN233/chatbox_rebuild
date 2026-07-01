import { type FC, useState } from 'react'
import { Stack, Textarea, Button, Text, Paper, Group, Badge, ScrollArea } from '@mantine/core'
import { IconPlayerPlay } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import type { ActivatedEntry } from '@/character/world-book'

interface WorldBookTestPanelProps {
  bookId: string | null
  onTest: (text: string) => Promise<ActivatedEntry[]>
}

export const WorldBookTestPanel: FC<WorldBookTestPanelProps> = ({ bookId, onTest }) => {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [results, setResults] = useState<ActivatedEntry[] | null>(null)
  const [loading, setLoading] = useState(false)

  if (!bookId) {
    return (
      <Stack align="center" justify="center" py="md">
        <Text size="sm" c="dimmed">{t('No world book selected')}</Text>
      </Stack>
    )
  }

  const handleTest = async () => {
    if (!text.trim()) return
    setLoading(true)
    try {
      const res = await onTest(text)
      setResults(res)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Stack gap="sm">
      <Textarea
        placeholder={(t('Enter test text to match against world book entries...') as string)}
        size="xs"
        minRows={2}
        maxRows={4}
        value={text}
        onChange={(e) => setText(e.currentTarget.value)}
        autosize
      />
      <Group justify="space-between">
        <Button
          size="xs"
          leftSection={<IconPlayerPlay size={14} />}
          onClick={handleTest}
          loading={loading}
          disabled={!text.trim()}
        >
          {t('Run Test')}
        </Button>
        {results !== null && (
          <Text size="xs" c="dimmed">
            {t('{{count}} matches', { count: results.length })}
          </Text>
        )}
      </Group>

      {results && results.length > 0 && (
        <ScrollArea style={{ maxHeight: 200 }} offsetScrollbars>
          <Stack gap={4}>
            {results.map((result, idx) => (
              <Paper key={idx} p="xs" withBorder>
                <Group gap="xs" mb={2}>
                  <Badge size="xs" variant="light" color="blue">
                    {(result as any).entry?.id?.slice(0, 8) || `#${idx}`}
                  </Badge>
                  <Badge size="xs" variant="light" color="gray">{result.position}</Badge>
                  <Badge size="xs" variant="light" color="gray">order: {result.order}</Badge>
                </Group>
                <Text size="xs" lineClamp={2}>
                  {result.entry?.content || t('(no content)')}
                </Text>
              </Paper>
            ))}
          </Stack>
        </ScrollArea>
      )}

      {results && results.length === 0 && (
        <Text size="xs" c="dimmed" ta="center">{t('No matching entries found')}</Text>
      )}
    </Stack>
  )
}
