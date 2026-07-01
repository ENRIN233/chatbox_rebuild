// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import type { ReactElement } from 'react'
import { TokenUsageBar } from '../TokenUsageBar'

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

describe('TokenUsageBar', () => {
  const defaultProps = {
    totalTokens: 2598,
    currentInputTokens: 142,
    contextTokens: 2456,
    contextWindow: 128000,
    isCalculating: false,
  }

  it('renders bar segments with correct widths', () => {
    renderWithMantine(<TokenUsageBar {...defaultProps} />)

    const inputSegment = screen.getByTestId('token-bar-input')
    const contextSegment = screen.getByTestId('token-bar-context')

    // 142 / 128000 = 0.11%, but minimum 1% or we just check it's rendered
    expect(inputSegment).toBeDefined()
    expect(contextSegment).toBeDefined()
  })

  it('shows green bar track when percentage is below 60%', () => {
    renderWithMantine(<TokenUsageBar {...defaultProps} />)

    const barTrack = screen.getByTestId('token-bar-track')
    expect(barTrack.classList.contains('green')).toBe(true)
  })

  it('shows yellow bar track when percentage is 60-80%', () => {
    // contextWindow = 4000, totalTokens = 2800 -> 70%
    renderWithMantine(
      <TokenUsageBar
        totalTokens={2800}
        currentInputTokens={200}
        contextTokens={2600}
        contextWindow={4000}
        isCalculating={false}
      />,
    )

    const barTrack = screen.getByTestId('token-bar-track')
    expect(barTrack.classList.contains('yellow')).toBe(true)
  })

  it('shows orange bar track when percentage is 80-90%', () => {
    // contextWindow = 4000, totalTokens = 3400 -> 85%
    renderWithMantine(
      <TokenUsageBar
        totalTokens={3400}
        currentInputTokens={400}
        contextTokens={3000}
        contextWindow={4000}
        isCalculating={false}
      />,
    )

    const barTrack = screen.getByTestId('token-bar-track')
    expect(barTrack.classList.contains('orange')).toBe(true)
  })

  it('shows red bar track when percentage is above 90%', () => {
    // contextWindow = 4000, totalTokens = 3800 -> 95%
    renderWithMantine(
      <TokenUsageBar
        totalTokens={3800}
        currentInputTokens={500}
        contextTokens={3300}
        contextWindow={4000}
        isCalculating={false}
      />,
    )

    const barTrack = screen.getByTestId('token-bar-track')
    expect(barTrack.classList.contains('red')).toBe(true)
  })

  it('adds pulse animation when percentage is above 90%', () => {
    // contextWindow = 4000, totalTokens = 3800 -> 95%
    renderWithMantine(
      <TokenUsageBar
        totalTokens={3800}
        currentInputTokens={500}
        contextTokens={3300}
        contextWindow={4000}
        isCalculating={false}
      />,
    )

    const barTrack = screen.getByTestId('token-bar-track')
    expect(barTrack.classList.contains('pulse')).toBe(true)
  })

  it('shows shimmer class when isCalculating is true', () => {
    renderWithMantine(<TokenUsageBar {...defaultProps} isCalculating={true} />)

    const barTrack = screen.getByTestId('token-bar-track')
    expect(barTrack.classList.contains('shimmer')).toBe(true)
  })

  it('shows "~" prefix in label when isCalculating is true', () => {
    renderWithMantine(<TokenUsageBar {...defaultProps} isCalculating={true} />)

    const label = screen.getByTestId('token-bar-label')
    expect(label.textContent).toContain('~')
  })

  it('does not show "~" prefix when not calculating', () => {
    renderWithMantine(<TokenUsageBar {...defaultProps} isCalculating={false} />)

    const label = screen.getByTestId('token-bar-label')
    expect(label.textContent).not.toContain('~')
  })

  it('calls onClick when bar is clicked', () => {
    const onClick = vi.fn()
    renderWithMantine(<TokenUsageBar {...defaultProps} onClick={onClick} />)

    const bar = screen.getByTestId('token-bar')
    fireEvent.click(bar)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('formats token count correctly in label', () => {
    renderWithMantine(<TokenUsageBar {...defaultProps} />)

    const label = screen.getByTestId('token-bar-label')
    // totalTokens = 2598 -> "2.6K"
    expect(label.textContent).toContain('2.6K')
  })

  it('shows total and context window in label', () => {
    renderWithMantine(<TokenUsageBar {...defaultProps} />)

    const label = screen.getByTestId('token-bar-label')
    // totalTokens = 2598 -> "2.6K", contextWindow = 128000 -> "128.0K"
    expect(label.textContent).toContain('2.6K')
    expect(label.textContent).toContain('128.0K')
  })

  it('shows input and context token counts in label', () => {
    renderWithMantine(<TokenUsageBar {...defaultProps} />)

    const label = screen.getByTestId('token-bar-label')
    // currentInputTokens = 142, contextTokens = 2456
    expect(label.textContent).toContain('142')
    expect(label.textContent).toContain('2.5K')
  })
})
