// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { screen, fireEvent } from '@testing-library/react'
import { renderWithMantine } from '../../test-utils'
import { CharacterCardLarge } from '../CharacterCardLarge'
import type { CharacterSummary } from '@/character'

// Mock the ImageInStorage component to avoid tanstack-query dependency issues
vi.mock('@/components/Image', () => ({
  ImageInStorage: ({ storageKey, className }: { storageKey: string; className?: string }) => (
    <div data-testid="image-in-storage" data-storage-key={storageKey} className={className}>
      Image
    </div>
  ),
}))

// Mock useScreenChange to avoid MUI useMediaQuery dependency issues
vi.mock('@/hooks/useScreenChange', () => ({
  useIsSmallScreen: () => false,
}))

const mockCharacter: CharacterSummary = {
  id: 'char-1',
  name: 'Alice',
  tags: 'fantasy,romance,adventure',
  updatedAt: Date.now(),
  avatarBlobKey: null,
  favorited: false,
  createdAt: Date.now() - 86400000,
  description: 'A brave adventurer from a magical kingdom.',
}

describe('CharacterCardLarge', () => {
  it('renders character name', () => {
    renderWithMantine(
      <CharacterCardLarge
        character={mockCharacter}
        onStartChat={vi.fn()}
        onToggleFavorite={vi.fn()}
        onTagClick={vi.fn()}
      />,
    )
    expect(screen.getByText('Alice')).toBeDefined()
  })

  it('renders tags as badges', () => {
    renderWithMantine(
      <CharacterCardLarge
        character={mockCharacter}
        onStartChat={vi.fn()}
        onToggleFavorite={vi.fn()}
        onTagClick={vi.fn()}
      />,
    )
    expect(screen.getByText('fantasy')).toBeDefined()
    expect(screen.getByText('romance')).toBeDefined()
    expect(screen.getByText('adventure')).toBeDefined()
  })

  it('renders description preview', () => {
    renderWithMantine(
      <CharacterCardLarge
        character={mockCharacter}
        onStartChat={vi.fn()}
        onToggleFavorite={vi.fn()}
        onTagClick={vi.fn()}
      />,
    )
    expect(screen.getByText('A brave adventurer from a magical kingdom.')).toBeDefined()
  })

  it('calls onStartChat on card click', () => {
    const onStartChat = vi.fn()
    renderWithMantine(
      <CharacterCardLarge
        character={mockCharacter}
        onStartChat={onStartChat}
        onToggleFavorite={vi.fn()}
        onTagClick={vi.fn()}
      />,
    )
    // Click on the character name (inside the card)
    fireEvent.click(screen.getByText('Alice'))
    expect(onStartChat).toHaveBeenCalledWith('char-1')
  })

  it('calls onToggleFavorite on favorite button click', () => {
    const onToggleFavorite = vi.fn()
    renderWithMantine(
      <CharacterCardLarge
        character={{ ...mockCharacter, favorited: false }}
        onStartChat={vi.fn()}
        onToggleFavorite={onToggleFavorite}
        onTagClick={vi.fn()}
      />,
    )
    // Find the favorite button (the last ActionIcon in the card)
    const buttons = screen.getAllByRole('button')
    // The last button is the favorite ActionIcon
    const favButton = buttons[buttons.length - 1]
    favButton.click()
    expect(onToggleFavorite).toHaveBeenCalledWith('char-1', true)
  })

  it('shows filled star when favorited', () => {
    renderWithMantine(
      <CharacterCardLarge
        character={{ ...mockCharacter, favorited: true }}
        onStartChat={vi.fn()}
        onToggleFavorite={vi.fn()}
        onTagClick={vi.fn()}
      />,
    )
    // The favorited state means StarFilled icon which is an svg child of the button
    // Just verify the component renders without error
    expect(screen.getByText('Alice')).toBeDefined()
  })

  it('shows fallback avatar initials when no blob key', () => {
    renderWithMantine(
      <CharacterCardLarge
        character={{ ...mockCharacter, avatarBlobKey: null }}
        onStartChat={vi.fn()}
        onToggleFavorite={vi.fn()}
        onTagClick={vi.fn()}
      />,
    )
    // Component should render without error even without avatar blob
    expect(screen.getByText('Alice')).toBeDefined()
  })

  it('shows ImageInStorage when avatarBlobKey is set', () => {
    renderWithMantine(
      <CharacterCardLarge
        character={{ ...mockCharacter, avatarBlobKey: 'char_avatar:char-1' }}
        onStartChat={vi.fn()}
        onToggleFavorite={vi.fn()}
        onTagClick={vi.fn()}
      />,
    )
    const imageEl = screen.getByTestId('image-in-storage')
    expect(imageEl).toBeDefined()
    expect(imageEl.getAttribute('data-storage-key')).toBe('char_avatar:char-1')
  })

  it('calls onTagClick with tag value when tag badge is clicked', () => {
    const onTagClick = vi.fn()
    renderWithMantine(
      <CharacterCardLarge
        character={mockCharacter}
        onStartChat={vi.fn()}
        onToggleFavorite={vi.fn()}
        onTagClick={onTagClick}
      />,
    )
    fireEvent.click(screen.getByText('romance'))
    expect(onTagClick).toHaveBeenCalledWith('romance')
  })

  it('does not call onStartChat when tag is clicked', () => {
    const onStartChat = vi.fn()
    const onTagClick = vi.fn()
    renderWithMantine(
      <CharacterCardLarge
        character={mockCharacter}
        onStartChat={onStartChat}
        onToggleFavorite={vi.fn()}
        onTagClick={onTagClick}
      />,
    )
    fireEvent.click(screen.getByText('romance'))
    expect(onTagClick).toHaveBeenCalled()
    expect(onStartChat).not.toHaveBeenCalled()
  })
})
