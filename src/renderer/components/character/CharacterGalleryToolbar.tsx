import {
  ActionIcon,
  Chip,
  Flex,
  Group,
  Select,
  Stack,
  Text,
  TextInput,
} from '@mantine/core'
import { IconSearch, IconStar, IconStarFilled, IconX } from '@tabler/icons-react'
import { useEffect, useState } from 'react'

export interface CharacterGalleryToolbarProps {
  searchQuery: string
  onSearchChange: (query: string) => void
  selectedTags: string[]
  availableTags: string[]
  onTagToggle: (tag: string) => void
  onClearTags: () => void
  sortBy: 'name' | 'updatedAt'
  sortDir: 'asc' | 'desc'
  onSortChange: (by: string, dir: string) => void
  showFavoritesOnly: boolean
  onFavoritesToggle: () => void
  totalCount: number
  filteredCount: number
}

export function CharacterGalleryToolbar({
  searchQuery,
  onSearchChange,
  selectedTags,
  availableTags,
  onTagToggle,
  onClearTags,
  sortBy,
  sortDir,
  onSortChange,
  showFavoritesOnly,
  onFavoritesToggle,
  totalCount,
  filteredCount,
}: CharacterGalleryToolbarProps) {
  const [localQuery, setLocalQuery] = useState(searchQuery)

  // Debounce: sync local state to parent after 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      if (localQuery !== searchQuery) {
        onSearchChange(localQuery)
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [localQuery, searchQuery, onSearchChange])

  // Sync external changes into local state
  useEffect(() => {
    setLocalQuery(searchQuery)
  }, [searchQuery])

  const sortValue = sortBy === 'name' && sortDir === 'asc'
    ? 'name-asc'
    : sortBy === 'name' && sortDir === 'desc'
      ? 'name-desc'
      : sortBy === 'updatedAt' && sortDir === 'desc'
        ? 'updated-desc'
        : 'updated-asc'

  const handleSortChange = (val: string | null) => {
    if (!val) return
    const [by, dir] = val.split('-')
    onSortChange(by, dir)
  }

  const displayedTags = availableTags.slice(0, 8)
  const extraTagCount = availableTags.length - 8

  return (
    <Stack gap="sm">
      {/* Search + Favorites + Sort row */}
      <Flex gap="sm" align="center" wrap="wrap">
        <TextInput
          placeholder="Search characters..."
          leftSection={<IconSearch size={16} />}
          value={localQuery}
          onChange={(e) => setLocalQuery(e.currentTarget.value)}
          className="flex-1 min-w-[200px]"
          rightSection={
            localQuery ? (
              <ActionIcon
                variant="transparent"
                size="sm"
                onClick={() => {
                  setLocalQuery('')
                  onSearchChange('')
                }}
              >
                <IconX size={14} />
              </ActionIcon>
            ) : null
          }
        />
        <ActionIcon
          variant={showFavoritesOnly ? 'filled' : 'outline'}
          color={showFavoritesOnly ? 'yellow' : 'gray'}
          size="lg"
          onClick={onFavoritesToggle}
          title={showFavoritesOnly ? 'Show all characters' : 'Show favorites only'}
        >
          {showFavoritesOnly ? <IconStarFilled size={18} /> : <IconStar size={18} />}
        </ActionIcon>
        <Select
          value={sortValue}
          onChange={handleSortChange}
          data={[
            { value: 'updated-desc', label: 'Recently Updated' },
            { value: 'name-asc', label: 'Name A-Z' },
            { value: 'name-desc', label: 'Name Z-A' },
            { value: 'updated-asc', label: 'Oldest First' },
          ]}
          w={180}
        />
      </Flex>

      {/* Tags */}
      <Group gap={4}>
        {displayedTags.map((tag) => (
          <Chip
            key={tag}
            checked={selectedTags.includes(tag)}
            onChange={() => onTagToggle(tag)}
            size="xs"
            variant="outline"
            value={tag}
          >
            {tag}
          </Chip>
        ))}
        {extraTagCount > 0 && (
          <Text size="xs" c="dimmed" span>
            +{extraTagCount} more
          </Text>
        )}
        {selectedTags.length > 0 && (
          <ActionIcon
            variant="transparent"
            size="sm"
            onClick={onClearTags}
            title="Clear all tags"
          >
            <IconX size={14} />
          </ActionIcon>
        )}
      </Group>

      {/* Count */}
      <Text size="xs" c="dimmed">
        Showing {filteredCount} of {totalCount} characters
      </Text>
    </Stack>
  )
}

export default CharacterGalleryToolbar
