// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithMantine } from '../../test-utils'
import { WorldBookEntryForm } from '../WorldBookEntryForm'
import type { WorldEntry } from '@/character/world-book'

// Mock i18next
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}))

const mockEntry: WorldEntry = {
  id: 'e1',
  keys: ['sword', 'magic'],
  content: 'A magical sword',
  enabled: true,
  constant: false,
  position: 'after_char_defs',
  role: 'system',
  probability: 100,
  insertion_order: 100,
  depth: 0,
  group: '',
  groupWeight: 100,
  selective_logic: 'AND_ANY',
  caseSensitive: false,
  matchWholeWords: true,
  delay_until_recursion: false,
  non_recursable: false,
  prevent_recursion: false,
  recursionLevel: 1,
  sticky: 0,
  cooldown: 0,
  delay: 0,
  character_filter: '',
  character_exclude_filter: '',
  scan_depth: null,
  outletName: '',
  automation_id: '',
  title: 'My Entry',
  useGroupScoring: false,
  triggerTypes: ['normal'],
  secondary_keys: [],
  vectorized: false,
  extraSources: {
    characterDescription: false,
    characterPersonality: false,
    scenario: false,
    personaDescription: false,
    characterNote: false,
    creatorNotes: false,
  },
}

describe('WorldBookEntryForm', () => {
  const defaultProps = {
    entry: null,
    onSave: vi.fn(),
    onDelete: vi.fn(),
  }

  it('shows placeholder when no entry selected', () => {
    renderWithMantine(<WorldBookEntryForm {...defaultProps} />)
    expect(screen.getByText(/select an entry/i)).toBeDefined()
  })

  it('renders entry form fields when entry is provided', () => {
    renderWithMantine(<WorldBookEntryForm {...defaultProps} entry={mockEntry} />)
    expect(screen.getByText(/keywords/i)).toBeDefined()
    expect(screen.getByText(/content/i)).toBeDefined()
  })

  it('shows save and delete buttons', () => {
    renderWithMantine(<WorldBookEntryForm {...defaultProps} entry={mockEntry} />)
    expect(screen.getByText(/save/i)).toBeDefined()
    expect(screen.getByText(/delete/i)).toBeDefined()
  })

  it('shows advanced section toggle', () => {
    renderWithMantine(<WorldBookEntryForm {...defaultProps} entry={mockEntry} />)
    expect(screen.getByText(/advanced/i)).toBeDefined()
  })

  it('calls onDelete when delete button clicked', () => {
    const onDelete = vi.fn()
    renderWithMantine(<WorldBookEntryForm {...defaultProps} entry={mockEntry} onDelete={onDelete} />)
    screen.getByText(/delete/i).click()
    expect(onDelete).toHaveBeenCalledWith('e1')
  })
})
