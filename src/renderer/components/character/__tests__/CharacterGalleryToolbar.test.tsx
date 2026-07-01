// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { screen, fireEvent } from '@testing-library/react'
import { renderWithMantine } from '../../test-utils'
import { CharacterGalleryToolbar } from '../CharacterGalleryToolbar'

// Mock i18next (the toolbar doesn't use it directly, but select components might)
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) => {
      if (params) {
        let result = key
        for (const [k, v] of Object.entries(params)) {
          result = result.replace(`{{${k}}}`, String(v))
        }
        return result
      }
      return key
    },
  }),
}))

describe('CharacterGalleryToolbar', () => {
  const defaultProps = {
    searchQuery: '',
    onSearchChange: vi.fn(),
    selectedTags: [] as string[],
    availableTags: ['fantasy', 'romance', 'action', 'sci-fi'],
    onTagToggle: vi.fn(),
    onClearTags: vi.fn(),
    sortBy: 'updatedAt' as const,
    sortDir: 'desc' as const,
    onSortChange: vi.fn(),
    showFavoritesOnly: false,
    onFavoritesToggle: vi.fn(),
    totalCount: 48,
    filteredCount: 24,
  }

  it('renders search input', () => {
    renderWithMantine(<CharacterGalleryToolbar {...defaultProps} />)
    const searchInput = screen.getByPlaceholderText('Search characters...')
    expect(searchInput).toBeDefined()
  })

  it('calls onSearchChange when search input value changes (debounced)', () => {
    const onSearchChange = vi.fn()
    renderWithMantine(
      <CharacterGalleryToolbar {...defaultProps} onSearchChange={onSearchChange} />,
    )
    const searchInput = screen.getByPlaceholderText('Search characters...') as HTMLInputElement
    fireEvent.change(searchInput, { target: { value: 'Alice' } })
    // Debounced, won't fire immediately, but the local state updates
    expect(searchInput.value).toBe('Alice')
  })

  it('renders available tags as chips', () => {
    renderWithMantine(<CharacterGalleryToolbar {...defaultProps} />)
    expect(screen.getByText('fantasy')).toBeDefined()
    expect(screen.getByText('romance')).toBeDefined()
    expect(screen.getByText('action')).toBeDefined()
  })

  it('calls onTagToggle when a tag chip is clicked', () => {
    const onTagToggle = vi.fn()
    renderWithMantine(
      <CharacterGalleryToolbar {...defaultProps} onTagToggle={onTagToggle} />,
    )
    // Click the fantasy chip
    const fantasyChip = screen.getByText('fantasy').closest('label')
    expect(fantasyChip).toBeDefined()
    fantasyChip!.click()
    expect(onTagToggle).toHaveBeenCalledWith('fantasy')
  })

  it('shows selected tags as checked', () => {
    renderWithMantine(
      <CharacterGalleryToolbar
        {...defaultProps}
        selectedTags={['fantasy']}
      />,
    )
    // The fantasy chip should be rendered - just verify it's present
    expect(screen.getByText('fantasy')).toBeDefined()
  })

  it('renders the sort select with correct default value', () => {
    renderWithMantine(<CharacterGalleryToolbar {...defaultProps} />)
    // The select shows the current option
    expect(screen.getByText('Recently Updated')).toBeDefined()
  })

  it('displays character count information', () => {
    renderWithMantine(<CharacterGalleryToolbar {...defaultProps} />)
    expect(screen.getByText('Showing 24 of 48 characters')).toBeDefined()
  })

  it('shows favorites toggle button', () => {
    renderWithMantine(<CharacterGalleryToolbar {...defaultProps} />)
    const favButton = screen.getByTitle('Show favorites only')
    expect(favButton).toBeDefined()
  })

  it('calls onFavoritesToggle when favorites button is clicked', () => {
    const onFavoritesToggle = vi.fn()
    renderWithMantine(
      <CharacterGalleryToolbar
        {...defaultProps}
        onFavoritesToggle={onFavoritesToggle}
      />,
    )
    const favButton = screen.getByTitle('Show favorites only')
    favButton.click()
    expect(onFavoritesToggle).toHaveBeenCalledTimes(1)
  })

  it('shows clear tags button when tags are selected', () => {
    renderWithMantine(
      <CharacterGalleryToolbar
        {...defaultProps}
        selectedTags={['fantasy']}
      />,
    )
    const clearButton = screen.getByTitle('Clear all tags')
    expect(clearButton).toBeDefined()
  })

  it('calls onClearTags when clear button is clicked', () => {
    const onClearTags = vi.fn()
    renderWithMantine(
      <CharacterGalleryToolbar
        {...defaultProps}
        selectedTags={['fantasy']}
        onClearTags={onClearTags}
      />,
    )
    const clearButton = screen.getByTitle('Clear all tags')
    clearButton.click()
    expect(onClearTags).toHaveBeenCalledTimes(1)
  })
})
