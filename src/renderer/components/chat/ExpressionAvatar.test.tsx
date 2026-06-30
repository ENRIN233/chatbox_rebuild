// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen, waitFor, act } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import type { ReactElement } from 'react'
import { ExpressionAvatar } from './ExpressionAvatar'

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

describe('ExpressionAvatar', () => {
  it('renders nothing when no expression selected', () => {
    renderWithMantine(
      <ExpressionAvatar expressionName={null} expressionUrl={null} characterName="Test" />,
    )
    expect(screen.queryByAltText('Test - happy')).toBeNull()
  })

  it('renders image when expression is provided', () => {
    renderWithMantine(
      <ExpressionAvatar expressionName="happy" expressionUrl="blob:test" characterName="Test" />,
    )
    const img = screen.getByAltText('Test - happy')
    expect(img).toBeDefined()
    expect(img.getAttribute('src')).toBe('blob:test')
  })

  it('hides image on load error', async () => {
    renderWithMantine(
      <ExpressionAvatar expressionName="happy" expressionUrl="blob:invalid" characterName="Test" />,
    )
    const img = screen.getByAltText('Test - happy')
    // Trigger error event inside act to flush React state update
    await act(async () => {
      img.dispatchEvent(new Event('error'))
    })
    await waitFor(() => {
      expect(screen.queryByAltText('Test - happy')).toBeNull()
    })
  })
})
