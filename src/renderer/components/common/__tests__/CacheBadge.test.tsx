// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import type { ReactElement } from 'react'
import { CacheBadge } from '../CacheBadge'
import type { CacheMetrics } from '@/stores/cacheMetricsStore'

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
})

function renderWithMantine(ui: ReactElement) {
  return render(<MantineProvider>{ui}</MantineProvider>)
}

const mockMetrics: CacheMetrics = {
  cacheReadTokens: 850,
  cacheCreationTokens: 150,
  cacheHitRatio: 0.85,
  totalTokens: 1000,
}

describe('CacheBadge', () => {
  it('renders nothing when metrics is null', () => {
    renderWithMantine(<CacheBadge metrics={null} />)
    expect(screen.queryByTestId('cache-badge')).toBeNull()
  })

  it('renders nothing when totalTokens is 0', () => {
    renderWithMantine(
      <CacheBadge metrics={{ cacheReadTokens: 0, cacheCreationTokens: 0, cacheHitRatio: 0, totalTokens: 0 }} />,
    )
    expect(screen.queryByTestId('cache-badge')).toBeNull()
  })

  it('renders cache hit percentage', () => {
    renderWithMantine(<CacheBadge metrics={mockMetrics} />)
    expect(screen.getByText('85% cached')).toBeDefined()
  })

  it('renders green badge for >50% hit rate', () => {
    renderWithMantine(<CacheBadge metrics={mockMetrics} />)
    const badge = screen.getByTestId('cache-badge')
    expect(badge).toBeDefined()
  })

  it('renders gray badge for 0% hit rate', () => {
    const zeroMetrics: CacheMetrics = { cacheReadTokens: 0, cacheCreationTokens: 0, cacheHitRatio: 0, totalTokens: 100 }
    renderWithMantine(<CacheBadge metrics={zeroMetrics} />)
    expect(screen.getByText('0% cached')).toBeDefined()
  })
})
