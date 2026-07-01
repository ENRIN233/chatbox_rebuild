import { Badge, Text, Tooltip } from '@mantine/core'
import { IconCpu } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import type { CacheMetrics } from '@/stores/cacheMetricsStore'

interface CacheBadgeProps {
  metrics: CacheMetrics | null
  size?: 'xs' | 'sm'
}

export function CacheBadge({ metrics, size = 'xs' }: CacheBadgeProps) {
  const { t } = useTranslation()
  if (!metrics || metrics.totalTokens === 0) return null

  const hitRatio = metrics.cacheHitRatio
  const color = hitRatio > 0.5 ? 'green' : hitRatio > 0 ? 'yellow' : 'gray'

  return (
    <Tooltip
      label={
        <div style={{ fontFamily: 'monospace', fontSize: '11px' }}>
          <div>{t('Total')}: {metrics.totalTokens} tok</div>
          <div>⚡ {t('Cached')}: {metrics.cacheReadTokens} tok</div>
          <div>📝 {t('Created')}: {metrics.cacheCreationTokens} tok</div>
          <div>🔥 {t('Miss')}: {metrics.totalTokens - metrics.cacheReadTokens} tok</div>
        </div>
      }
    >
      <Badge
        size={size}
        variant="light"
        color={color}
        leftSection={<IconCpu size={10} />}
        data-testid="cache-badge"
      >
        {(hitRatio * 100).toFixed(0)}% {t('cached')}
      </Badge>
    </Tooltip>
  )
}
