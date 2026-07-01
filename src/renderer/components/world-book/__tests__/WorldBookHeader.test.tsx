// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithMantine } from '../../test-utils'
import { WorldBookHeader } from '../WorldBookHeader'

// Mock i18next
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: any) => {
      if (opts?.count !== undefined) return `${opts.count} entries`
      return key
    },
  }),
}))

describe('WorldBookHeader', () => {
  const defaultProps = {
    bookName: 'My World Book',
    entryCount: 5,
    onSettings: vi.fn(),
    onExport: vi.fn(),
  }

  it('renders the book name', () => {
    renderWithMantine(<WorldBookHeader {...defaultProps} />)
    expect(screen.getByDisplayValue('My World Book')).toBeDefined()
  })

  it('shows entry count badge', () => {
    renderWithMantine(<WorldBookHeader {...defaultProps} />)
    expect(screen.getByText(/5 entries/)).toBeDefined()
  })

  it('shows settings button', () => {
    renderWithMantine(<WorldBookHeader {...defaultProps} />)
    expect(screen.getByText(/settings/i)).toBeDefined()
  })

  it('shows export button', () => {
    renderWithMantine(<WorldBookHeader {...defaultProps} />)
    expect(screen.getByText(/export/i)).toBeDefined()
  })
})
