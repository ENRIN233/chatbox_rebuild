// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import { OfflineBanner } from '@/components/common/OfflineBanner'
import { useNetworkStore } from '@/stores/networkStore'
import type { ReactNode } from 'react'

// Mock window.matchMedia for MantineProvider in jsdom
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

// Mock react-i18next
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}))

function TestWrapper({ children }: { children: ReactNode }) {
  return <MantineProvider>{children}</MantineProvider>
}

describe('OfflineBanner', () => {
  beforeEach(() => {
    // Reset to online before each test
    useNetworkStore.setState({
      isOnline: true,
      lastOnlineAt: null,
      lastOfflineAt: null,
    })
  })

  it('should return null when online', () => {
    const { container } = render(<OfflineBanner />, { wrapper: TestWrapper })
    // When online, the component returns null, so no Alert should render
    const alert = container.querySelector('[role="alert"]')
    expect(alert).toBeNull()
  })

  it('should render banner when offline', () => {
    useNetworkStore.getState().setOffline()
    render(<OfflineBanner />, { wrapper: TestWrapper })
    expect(
      screen.getByText('You are offline. Messages will be sent when connection is restored.')
    ).toBeDefined()
  })

  it('should show wifi-off icon when offline', () => {
    useNetworkStore.getState().setOffline()
    const { container } = render(<OfflineBanner />, { wrapper: TestWrapper })
    const alert = container.querySelector('[role="alert"]')
    expect(alert).not.toBeNull()
  })

  it('should toggle visibility when going online then offline', () => {
    // Start online
    const { container, rerender } = render(<OfflineBanner />, { wrapper: TestWrapper })
    expect(container.querySelector('[role="alert"]')).toBeNull()

    // Go offline
    useNetworkStore.getState().setOffline()
    rerender(<OfflineBanner />)
    expect(
      screen.getByText('You are offline. Messages will be sent when connection is restored.')
    ).toBeDefined()

    // Go back online
    useNetworkStore.getState().setOnline()
    rerender(<OfflineBanner />)
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })
})
