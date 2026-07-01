// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithMantine } from '../../test-utils'
import { WorldBookTestPanel } from '../WorldBookTestPanel'

// Mock i18next
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}))

describe('WorldBookTestPanel', () => {
  const defaultProps = {
    bookId: 'book-1',
    onTest: vi.fn().mockResolvedValue([
      {
        entry: { id: 'e1', content: 'Test result', keys: ['key'] },
        position: 'after_char_defs',
        order: 100,
      },
    ]),
  }

  it('renders test textarea', () => {
    renderWithMantine(<WorldBookTestPanel {...defaultProps} />)
    expect(screen.getByPlaceholderText(/enter test text/i)).toBeDefined()
  })

  it('shows run test button', () => {
    renderWithMantine(<WorldBookTestPanel {...defaultProps} />)
    expect(screen.getByText(/run test/i)).toBeDefined()
  })

  it('shows placeholder when no bookId', () => {
    renderWithMantine(<WorldBookTestPanel bookId={null} onTest={vi.fn()} />)
    expect(screen.getByText(/no world book/i)).toBeDefined()
  })
})
