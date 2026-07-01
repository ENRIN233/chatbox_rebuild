import { Flex, Text } from '@mantine/core'
import { useMemo } from 'react'
import { formatTokenCount } from '@/utils/formatTokenCount'
import './TokenUsageBar.css'

export interface TokenUsageBarProps {
  totalTokens: number
  currentInputTokens: number
  contextTokens: number
  contextWindow: number
  isCalculating: boolean
  onClick?: () => void
}

function getPercentageColorClass(percentage: number): string {
  if (percentage >= 90) return 'red'
  if (percentage >= 80) return 'orange'
  if (percentage >= 60) return 'yellow'
  return 'green'
}

export function TokenUsageBar({
  totalTokens,
  currentInputTokens,
  contextTokens,
  contextWindow,
  isCalculating,
  onClick,
}: TokenUsageBarProps) {
  const totalPercentage = contextWindow > 0 ? (totalTokens / contextWindow) * 100 : 0
  const inputPercentage = contextWindow > 0 ? (currentInputTokens / contextWindow) * 100 : 0
  const contextPercentage = contextWindow > 0 ? (contextTokens / contextWindow) * 100 : 0

  const colorClass = getPercentageColorClass(totalPercentage)
  const showPulse = totalPercentage >= 90
  const showShimmer = isCalculating

  const barTrackClasses = useMemo(() => {
    const classes = ['bar-track', colorClass]
    if (showPulse) classes.push('pulse')
    if (showShimmer) classes.push('shimmer')
    return classes.join(' ')
  }, [colorClass, showPulse, showShimmer])

  return (
    <Flex
      direction="column"
      gap={2}
      className="token-usage-bar"
      onClick={onClick}
      data-testid="token-bar"
    >
      <div className={barTrackClasses} data-testid="token-bar-track">
        <div
          className="bar-segment input"
          style={{ width: `${Math.max(inputPercentage, 0.5)}%` }}
          data-testid="token-bar-input"
        />
        <div
          className="bar-segment context"
          style={{ width: `${Math.max(contextPercentage, 0.5)}%` }}
          data-testid="token-bar-context"
        />
      </div>
      <Text size="xs" c="dimmed" data-testid="token-bar-label">
        {isCalculating && '~'}
        Input: {formatTokenCount(currentInputTokens)} | Context: {formatTokenCount(contextTokens)}{' '}
        Total: {formatTokenCount(totalTokens)} / {formatTokenCount(contextWindow)}
      </Text>
    </Flex>
  )
}
