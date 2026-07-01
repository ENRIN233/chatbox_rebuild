import { Badge, Text, Tooltip } from '@mantine/core'
import { IconCpu } from '@tabler/icons-react'
import type { CacheMetrics } from '@/stores/cacheMetricsStore'

interface CacheBadgeProps {
  metrics: CacheMetrics | null
  size?: 'xs' | 'sm'
}

export function CacheBadge({ metrics, size = 'xs' }: CacheBadgeProps) {
  if (!metrics || metrics.totalTokens === 0) return null

  const hitRatio = metrics.cacheHitRatio
  const color = hitRatio > 0.5 ? 'green' : hitRatio > 0 ? 'yellow' : 'gray'

  return (
    <Tooltip
      label={
        <div style={{ fontFamily: 'monospace', fontSize: '11px' }}>
          <div>Total: {metrics.totalTokens} tok</div>
          <div>⚡ Cached: {metrics.cacheReadTokens} tok</div>
          <div>📝 Created: {metrics.cacheCreationTokens} tok</div>
          <div>🔥 Miss: {metrics.totalTokens - metrics.cacheReadTokens} tok</div>
        </div>
      }
    >
      <Badge
        size={size}
        variant="light"
        color={color}
        leftSection={<IconCpu size={10} />}
        style={{ cursor: 'pointer' }}
        data-testid="cache-badge"
      >
        {(hitRatio * 100).toFixed(0)}% cached
      </Badge>
    </Tooltip>
  )
}
