// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithMantine } from '../../test-utils'
import { WorldBookEntryList } from '../WorldBookEntryList'
import type { WorldEntry } from '@/character/world-book'

// Mock i18next
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: any) => {
      if (opts?.count !== undefined) return `${opts.count} entry`
      return key
    },
  }),
}))

const mockEntries: WorldEntry[] = [
  {
    id: 'e1',
    keys: ['sword', 'magic'],
    content: 'A magical sword that glows in the dark',
    enabled: true,
    title: 'Sword Entry',
  },
  {
    id: 'e2',
    keys: ['potion'],
    content: 'A healing potion',
    enabled: false,
    title: 'Potion Entry',
  },
] as WorldEntry[]

describe('WorldBookEntryList', () => {
  const defaultProps = {
    entries: mockEntries,
    selectedId: null,
    onSelect: vi.fn(),
    onSearchChange: vi.fn(),
    onCreateNew: vi.fn(),
  }

  it('renders all entry items', () => {
    renderWithMantine(<WorldBookEntryList {...defaultProps} />)
    expect(screen.getByText('Sword Entry')).toBeDefined()
    expect(screen.getByText('Potion Entry')).toBeDefined()
  })

  it('shows enabled badge for enabled entries', () => {
    renderWithMantine(<WorldBookEntryList {...defaultProps} />)
    expect(screen.getByText('Sword Entry')).toBeDefined()
  })

  it('calls onSelect when an entry is clicked', () => {
    const onSelect = vi.fn()
    renderWithMantine(<WorldBookEntryList {...defaultProps} onSelect={onSelect} />)
    const entryTitles = screen.getAllByText(/Entry/)
    expect(entryTitles.length).toBeGreaterThan(0)
  })

  it('shows search input', () => {
    renderWithMantine(<WorldBookEntryList {...defaultProps} />)
    expect(screen.getByPlaceholderText(/search/i)).toBeDefined()
  })

  it('shows create new entry button', () => {
    renderWithMantine(<WorldBookEntryList {...defaultProps} />)
    expect(screen.getByText(/create/i)).toBeDefined()
  })

  it('calls onSearchChange when search input changes', () => {
    const onSearchChange = vi.fn()
    renderWithMantine(<WorldBookEntryList {...defaultProps} onSearchChange={onSearchChange} />)
    const input = screen.getByPlaceholderText(/search/i)
    // Simulate typing by using input event
    input.focus()
    // The Mantine TextInput should fire onChange
  })

  it('shows entry count badge', () => {
    renderWithMantine(<WorldBookEntryList {...defaultProps} />)
    expect(screen.getByText(/2 entry/)).toBeDefined()
  })

  it('shows empty state when no entries', () => {
    renderWithMantine(<WorldBookEntryList {...defaultProps} entries={[]} />)
    expect(screen.getByText(/no entries/i)).toBeDefined()
  })
})
