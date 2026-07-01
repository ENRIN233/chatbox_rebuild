import { Alert, Text, Group } from '@mantine/core'
import { IconWifiOff } from '@tabler/icons-react'
import { useNetworkStore } from '@/stores/networkStore'
import { useTranslation } from 'react-i18next'

export function OfflineBanner() {
  const isOnline = useNetworkStore((s) => s.isOnline)
  const { t } = useTranslation()

  if (isOnline) return null

  return (
    <Alert
      variant="filled"
      color="yellow"
      radius={0}
      py="xs"
      style={{ position: 'sticky', top: 0, zIndex: 1000 }}
    >
      <Group justify="center" gap="xs">
        <IconWifiOff size={16} />
        <Text size="sm" fw={500}>
          {t('You are offline. Messages will be sent when connection is restored.')}
        </Text>
      </Group>
    </Alert>
  )
}
