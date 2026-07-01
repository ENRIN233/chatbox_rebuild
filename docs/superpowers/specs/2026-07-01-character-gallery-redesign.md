# Vertical Character Gallery (Chub-Style) Design

**Status:** Design Document
**Date:** 2026-07-01
**Priority:** P1

---

## 1. Problem

The current character gallery at `/characters` is a bare-bones grid with compact cards (36px avatars, name, tags). It lacks the visual polish and discoverability features that SillyTavern's Chub-style gallery offers:

- **No search** — users must scroll through all characters
- **No tag filtering** — tags exist in the data model but can't be used to filter
- **No sorting** — only `updatedAt` desc, no name/creation/favorites sort
- **Compact cards** — small avatars, no description preview, no visual prominence
- **No hover preview** — no quick way to see character details without opening the modal
- **No tag cloud** — no way to discover characters by theme/topic
- **No favorites** — no bookmarking frequently used characters

---

## 2. Goals

1. **Large card design**: 150-200px avatars, name overlay, tag pills, optional description excerpt
2. **Search bar**: Real-time text search across name, tags, description, personality
3. **Tag filtering**: Clickable tag pills that filter the grid; tag autocomplete
4. **Sorting**: Sort by name, updatedAt, createdAt; ascending/descending
5. **Hover preview**: Tooltip/popover with character summary on hover
6. **Favorite/bookmark**: Toggle favorite status, filter by favorites
7. **Responsive**: 1-2-3-4 column breakpoints as before, but with larger cards

---

## 3. Architecture

### Data Flow

```
CharacterStore.list()  →  CharacterSummary[]
  ↓
filterBySearch(query, summaries)    ← TextInput (debounced 300ms)
filterByTags(selectedTags, filtered)
sortBy(sortKey, sortDir, filtered)
  ↓
filteredSummaries  →  Grid of CharacterCardLarge components
  ↓
onClick card  →  CharacterDetailModal (existing)
onHover card  →  HoverCard popover with summary
```

### New/Modified Types

```typescript
// Add to CharacterSummary (minimal change)
export type CharacterSummary = {
  // ... existing fields ...
  favorited?: boolean       // NEW: user bookmark
  createdAt?: number        // NEW: creation timestamp (for sorting by creation date)
}

// Search state
interface GalleryFilterState {
  query: string
  selectedTags: string[]
  sortBy: 'name' | 'updatedAt' | 'createdAt' | 'favorited'
  sortDir: 'asc' | 'desc'
  showFavoritesOnly: boolean
}
```

---

## 4. UI Design

### Page Layout

```
┌──────────────────────────────────────────────────────────┐
│  Characters                          [Import] [+ Create] │
│                                                          │
│  ┌────────────────────────────────────────────────────┐  │
│  │ 🔍 Search characters...          [⋮ Sort ▼] [☆]   │  │
│  └────────────────────────────────────────────────────┘  │
│                                                          │
│  Tags: [fantasy] [romance] [action] [comedy] [+more]    │
│        click to filter, click again to remove            │
│                                                          │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐      │
│  │ ┌─────┐ │ │ ┌─────┐ │ │ ┌─────┐ │ │ ┌─────┐ │      │
│  │ │ img │ │ │ │ img │ │ │ │ img │ │ │ │ img │ │      │
│  │ └─────┘ │ │ └─────┘ │ │ └─────┘ │ │ └─────┘ │      │
│  │  Name   │ │  Name   │ │  Name   │ │  Name   │      │
│  │  tags.. │ │  tags.. │ │  tags.. │ │  tags.. │      │
│  │  desc.. │ │  desc.. │ │  desc.. │ │  desc.. │      │
│  │  [☆]    │ │  [★]    │ │  [☆]    │ │  [☆]    │      │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘      │
│                                                          │
│  Showing 12 of 48 characters                             │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

### CharacterCardLarge Component

Each card:

```
┌─────────────────────┐
│                     │
│   ┌───────────┐    │
│   │  Avatar   │    │  150-200px
│   │  (fills)  │    │
│   └───────────┘    │
│                     │
│  ┌────────────────┐ │
│  │ Character Name │ │  semibold, white text overlay
│  └────────────────┘ │
│                     │
│  [tag1] [tag2] ...  │  clickable tag pills
│                     │
│  A brief descript.. │  2-line clamp of description
│                     │
│  [☆ Favorite]       │  favorite toggle button
└─────────────────────┘
```

Props:
```typescript
interface CharacterCardLargeProps {
  character: CharacterSummary
  onStartChat: (id: string) => void
  onToggleFavorite: (id: string, favorited: boolean) => void
  onTagClick: (tag: string) => void
}
```

### Search Bar

- Mantine `TextInput` with search icon
- Debounced 300ms before filtering
- Searches across: `name`, `tags`, `description`, `personality`, `scenario`
- Clear button (X) when query is non-empty

### Tag Filter

- Extract all unique tags from displayed characters
- Show as a horizontal scrollable row of `Chip` components
- Click to toggle filter; selected chips are highlighted
- "Clear all" button when any tag is selected
- Limit initial display to ~10 tags, "+N more" expand button

### Sort Menu

Dropdown with options:
- Recently updated (default)
- Name A-Z / Z-A
- Newest first / Oldest first
- Favorites first

### Hover Preview

Mantine `HoverCard` wrapping each card:

```tsx
<HoverCard width={280} shadow="md">
  <HoverCard.Target>
    <CharacterCardLarge ... />
  </HoverCard.Target>
  <HoverCard.Dropdown>
    <Stack gap="xs">
      <Group><Avatar size="md" /> <Text fw={600}>{name}</Text></Group>
      <Text size="sm" lineClamp={4}>{description}</Text>
      <Group gap="xs">{tags.map(t => <Badge>{t}</Badge>)}</Group>
      {creator && <Text size="xs" c="dimmed">by {creator}</Text>}
    </Stack>
  </HoverCard.Dropdown>
</HoverCard>
```

---

## 5. State Management

```typescript
// Local state in index.tsx (no global store needed)
const [searchQuery, setSearchQuery] = useState('')
const [selectedTags, setSelectedTags] = useState<string[]>([])
const [sortBy, setSortBy] = useState<'name' | 'updatedAt'>('updatedAt')
const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
const [showFavoritesOnly, setShowFavoritesOnly] = useState(false)

// Derived: filtered list
const filteredCharacters = useMemo(() => {
  let result = characters

  // Search filter
  if (searchQuery) {
    const q = searchQuery.toLowerCase()
    result = result.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.tags.toLowerCase().includes(q)
    )
  }

  // Tag filter
  if (selectedTags.length > 0) {
    result = result.filter(c => {
      const cardTags = c.tags.split(',').map(t => t.trim().toLowerCase())
      return selectedTags.every(t => cardTags.includes(t.toLowerCase()))
    })
  }

  // Favorites filter
  if (showFavoritesOnly) {
    result = result.filter(c => c.favorited)
  }

  // Sort
  result = [...result].sort((a, b) => {
    const dir = sortDir === 'asc' ? 1 : -1
    if (sortBy === 'name') return a.name.localeCompare(b.name) * dir
    return (a.updatedAt - b.updatedAt) * dir
  })

  return result
}, [characters, searchQuery, selectedTags, sortBy, sortDir, showFavoritesOnly])
```

---

## 6. Data Model Changes

### CharacterSummary

Add to `CharacterSummarySchema` in `types.ts`:

```typescript
export const CharacterSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  tags: z.string(),
  updatedAt: z.number(),
  avatarBlobKey: z.string().nullable(),
  favorited: z.boolean().optional().default(false),    // NEW
  createdAt: z.number().optional(),                     // NEW
  description: z.string().optional(),                   // NEW: for card preview
})

export type CharacterSummary = z.infer<typeof CharacterSummarySchema>
```

### CharacterStore

Add to the store interface:

```typescript
interface CharacterStore {
  // ... existing methods ...
  
  // NEW:
  toggleFavorite(id: string): Promise<void>
  getFavoriteIds(): Promise<string[]>
}
```

Store favorites in a separate key (`character_favorites`) to avoid rewriting the full character list on toggle.

---

## 7. File List

| File | Action | Purpose |
|------|--------|---------|
| `src/renderer/character/types.ts` | MODIFY | Add `favorited`, `createdAt`, `description` to summary |
| `src/renderer/character/store.ts` | MODIFY | Add `toggleFavorite()`, `getFavoriteIds()` |
| `src/renderer/components/character/CharacterCardLarge.tsx` | CREATE | New large card component |
| `src/renderer/components/character/CharacterGalleryToolbar.tsx` | CREATE | Search + tag filter + sort toolbar |
| `src/renderer/components/character/__tests__/CharacterCardLarge.test.tsx` | CREATE | Card render tests |
| `src/renderer/components/character/__tests__/CharacterGalleryToolbar.test.tsx` | CREATE | Filter/sort tests |
| `src/renderer/routes/characters/index.tsx` | MODIFY | Replace grid, add toolbar |
| `src/renderer/routes/characters/-components/CharacterItem.tsx` | DELETE | Replace with CharacterCardLarge |

**Total: ~8 files, ~350 lines**

---

## 8. States

| State | Handling |
|-------|----------|
| **Loading** | Skeleton cards (4 placeholder cards with shimmer animation) |
| **Empty (no characters)** | "No characters yet. Import your first character!" + Import button |
| **Empty (filtered)** | "No characters match your search. Try different keywords." + Clear filters button |
| **Error** | Error message + Retry button (existing) |
| **Normal** | Grid of CharacterCardLarge |
| **Paginated** | If > 50 characters, show "Load more" button or virtualized grid |

---

## 9. Edge Cases

| Scenario | Behavior |
|----------|----------|
| Character has no avatar | Show colored initial letter fallback (existing) |
| Character has no tags | No tag pills shown, still searchable by name/description |
| Very long name | `lineClamp={2}` on card, full name in tooltip |
| 100+ characters | Virtualized grid (react-virtuoso) for performance |
| Search query matches nothing | Empty state with "Clear filters" button |
| Tag with special characters | Normalized to lowercase for matching |
| Favorite toggle while searching | Toggle works, favorite state persists independently of filter |

---

## 10. Performance

- Search is local (no API call) — operates on already-loaded `CharacterSummary[]`
- Tag extraction is memoized via `useMemo`
- Sorting is client-side on filtered subset
- For 500+ characters: Add virtualized grid using `react-virtuoso` Grid component (already a dependency)
- Avatar images are cached by `ImageInStorage` + TanStack Query (staleTime: Infinity)
