// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithMantine } from '../../test-utils'
import { WorldBookEntryItem } from '../WorldBookEntryItem'

// Mock i18next
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: any) => {
      if (opts?.count) return `${opts.count} ${opts.count === 1 ? 'entry' : 'entries'}`
      return key
    },
  }),
}))

describe('WorldBookEntryItem', () => {
  it('renders the world book name', () => {
    renderWithMantine(<WorldBookEntryItem id="wb-1" name="Test World" entryCount={5} onDelete={() => {}} />)
    expect(screen.getByText('Test World')).toBeDefined()
  })

  it('renders entry count with correct singular/plural form', () => {
    const { unmount } = renderWithMantine(<WorldBookEntryItem id="wb-1" name="Test" entryCount={1} onDelete={() => {}} />)
    expect(screen.getByText('1 entry')).toBeDefined()
    unmount()

    renderWithMantine(<WorldBookEntryItem id="wb-2" name="Test 2" entryCount={3} onDelete={() => {}} />)
    expect(screen.getByText('3 entries')).toBeDefined()
  })

  it('calls onDelete with the correct id when delete button is clicked', () => {
    const onDelete = vi.fn()
    renderWithMantine(<WorldBookEntryItem id="wb-42" name="Test" entryCount={2} onDelete={onDelete} />)

    const deleteBtn = screen.getByRole('button')
    deleteBtn.click()
    expect(onDelete).toHaveBeenCalledWith('wb-42')
  })

  it('shows a truncated id badge', () => {
    renderWithMantine(<WorldBookEntryItem id="abcdef1234567890" name="Test" entryCount={0} onDelete={() => {}} />)
    expect(screen.getByText('abcdef12…')).toBeDefined()
  })
})
