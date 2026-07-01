# SillyTavern Integration — Phase 2 Implementation Plan (UI)

**Date:** 2026-06-29
**Depends on:** Phase 0 complete (`docs/superpowers/plans/2026-06-29-sillytavern-phase0.md`)
**Spec:** `docs/superpowers/specs/2026-06-29-sillytavern-character-card-integration.md`

## Overview

Phase 2 delivers the UI layer for the SillyTavern character card system. After this phase, users can import character cards (PNG/JSON), browse them in a gallery, start character-bound chat sessions, and see the character's avatar in message bubbles.

## Architecture

```
src/renderer/routes/characters/          ← NEW: character gallery route (TanStack file-based)
  route.tsx                              ← Layout route with Outlet
  index.tsx                              ← Gallery page: grid + import button + empty state
  -components/
    CharacterItem.tsx                    ← Card component (avatar, name, tags, actions)
    CharacterDetailModal.tsx             ← Full detail + "Start Chat" button
    CharacterImportDialog.tsx            ← File picker/drop-zone + preview + confirm

src/renderer/components/character/       ← NEW: reusable character UI components (small)
  AvatarDisplay.tsx                      ← Handles storage-key avatar for characters

Already exists (no changes needed):
  src/renderer/components/common/Avatar.tsx       ← AssistantAvatar handles avatarKey already
  src/renderer/components/chat/Message.tsx        ← Passes assistantAvatarKey to AssistantAvatar
  src/renderer/stores/chatStore.ts                ← createSession() for creating character sessions
```

## Files to CREATE

### 1. `src/renderer/routes/characters/route.tsx`

TanStack Router layout route. Provides the `<Outlet>` for child routes (currently just `index`). No special tabs needed initially — the copilots route has tab structure but we start simple.

```typescript
import { createFileRoute, Outlet } from '@tanstack/react-router'

export const Route = createFileRoute('/characters')({
  component: CharactersLayout,
})

function CharactersLayout() {
  return (
    <div className="h-full overflow-y-auto">
      <Outlet />
    </div>
  )
}
```

### 2. `src/renderer/routes/characters/index.tsx`

Main character gallery page. Responsibilities:
- Load character list via `getCharacterStore().list()`
- Display grid of `CharacterItem` cards
- "Import Character" button in header
- Empty state when no characters exist
- Wire import dialog and detail modal

Key patterns (from `copilots/index.tsx`):
- `const { t } = useTranslation()` for i18n
- `getCharacterStore()` singleton for data loading
- Grid layout: `span={{ base: 12, md: 6, lg: 4, xl: 3 }}`
- Character data loaded via React Query or direct store call

**States to handle:**
- **Loading**: Skeleton or spinner while character list loads
- **Empty**: "No characters yet. Import a character card to get started!" message with import button
- **Error**: Error message with retry option
- **List**: Grid of CharacterItem components

### 3. `src/renderer/routes/characters/-components/CharacterItem.tsx`

Card component for a single character in the gallery. Modeled after `CopilotItem.tsx`.

**Props:**
```typescript
interface CharacterItemProps {
  character: CharacterSummary
  onStartChat: (id: string) => void
  onDelete: (id: string) => void
}
```

**Display:**
- Avatar: uses `avatarBlobKey` with `<ImageInStorage>` (same pattern as `AssistantAvatar` / `CopilotItem`)
- Name: bold title
- Tags: colored pill badges
- Description: 2-line clamp of card description
- Hover actions: "Start Chat" button, "Delete" from menu

**States:**
- Normal: full card display
- Without avatar: fallback to character name initial
- Without tags: hide tag row
- Long name: text overflow with ellipsis

**Avatar loading:** Same pattern as `AssistantAvatar`:
```tsx
{avatarBlobKey ? (
  <ImageInStorage storageKey={avatarBlobKey} className="object-cover object-center w-full h-full" />
) : (
  // Fallback: first character of name
  name?.charAt(0)?.toUpperCase()
)}
```

### 4. `src/renderer/routes/characters/-components/CharacterDetailModal.tsx`

Modal showing full character details. Used when user clicks a character card.

**Props:**
```typescript
interface CharacterDetailModalProps {
  characterId: string
  opened: boolean
  onClose: () => void
}
```

**Display fields** (loaded from store):
- Avatar (large)
- Name
- Description (full, scrollable)
- Personality
- Scenario
- Tags
- Creator / Version (metadata)

**Actions:**
- "Start Chat" button → calls `onStartChat` callback
- "Delete" → confirmation dialog → delete from store → close modal

**States:**
- Loading: skeleton while loading full card data from store
- Loaded: full display
- Error: "Failed to load character" with retry
- Not found: show error message

### 5. `src/renderer/routes/characters/-components/CharacterImportDialog.tsx`

Import dialog for PNG/JSON character cards.

**Props:**
```typescript
interface CharacterImportDialogProps {
  opened: boolean
  onClose: () => void
  onImported: (characterId: string) => void
}
```

**Flow:**
1. Initial state: drop zone or "Select File" button (accept `.png`, `.json`)
2. File selected → parse via `parseCharacterPNG()` or `parseCharacterJSON()`
3. Parsing → show loading spinner
4. Success → show preview of parsed card (name, description, avatar preview)
5. Confirm → `characterStore.importFromPNG()` or `importFromJSON()` → save to store
6. Error → show error message with "Try Again" option

**States:**
- **Idle**: Drop zone with dashed border, "Drag & drop a character card or click to select" text
- **Parsing**: Spinner overlay while file is being processed
- **Preview**: Show card preview with avatar, name, description, personality, scenario
- **Confirming**: "Import" button active → save to store → close → refresh gallery
- **Error**: Error banner with message (corrupted file, not a character card, etc.)
- **Duplicate**: If character with same name exists, show confirmation to overwrite or skip

**File validation:**
- PNG: check PNG signature, look for `chara` tEXt chunk
- JSON: parse JSON, validate against CharacterCardSchema
- Both: reject with clear error messages

## Files to MODIFY

### 6. `src/renderer/routes/__root.tsx` — Add route registration

Add this route to the TanStack Router auto-registration. With file-based routing, adding files under `src/renderer/routes/characters/` should auto-register. Verify the route tree regeneration works.

Also add page tracking for the new route:
```typescript
} else if (pathname.startsWith('/copilots')) {
  pageName = JK_PAGE_NAMES.COPILOTS_PAGE
} else if (pathname.startsWith('/characters')) {       // ← ADD
  pageName = JK_PAGE_NAMES.CHARACTERS_PAGE              // ← ADD
} else if (pathname.startsWith('/settings')) {
```

### 7. Sidebar — Add navigation link

The sidebar should include a link to the character gallery. Need to find sidebar component and add a "Characters" item.

**Location:** Find the sidebar navigation items in `src/renderer/Sidebar.tsx` or similar.

**Pattern:** Look for how "Copilots" is linked in sidebar and replicate for "Characters".

### 8. Session Creation from Character Gallery

When user clicks "Start Chat" on a character:

```typescript
async function createCharacterSession(character: CharacterSummary, fullCard: CharacterCard) {
  const session = await createSession({
    type: 'chat',
    name: character.name,
    messages: [],
    characterId: character.id,
    characterName: character.name,
    assistantAvatarKey: character.avatarBlobKey || undefined,
  })
  return session
}
```

Then navigate to the new session:
```typescript
navigate({
  to: '/session/$sessionId',
  params: { sessionId: session.id },
})
```

### 9. i18n — Add translation keys

Add new translation keys for the character gallery:
- `characters.title` → "Characters"
- `characters.import` → "Import Character"
- `characters.empty` → "No characters yet. Import a character card to get started!"
- `characters.startChat` → "Start Chat"
- `characters.delete` → "Delete"
- `characters.deleteConfirm` → "Are you sure you want to delete this character?"
- `characters.importDialog.title` → "Import Character Card"
- `characters.importDialog.dropzone` → "Drag & drop a character card or click to select"
- `characters.importDialog.parsing` → "Parsing character card..."
- `characters.importDialog.preview` → "Preview"
- `characters.importDialog.confirm` → "Import"
- `characters.importDialog.error` → "Failed to import character card"

## No Changes Needed

- **Message.tsx** — Already passes `assistantAvatarKey` to `AssistantAvatar`, which uses `ImageInStorage` to load blobs from storage. Setting `session.assistantAvatarKey` is sufficient.
- **Avatar.tsx** — `AssistantAvatar` already handles storage-key images correctly.
- **chatStore.ts** — `createSession()` already accepts all session fields.
- **Character data model** — Already complete from Phase 0.

## Testing

### Component Tests (Vitest + React Testing Library)
- CharacterItem: render with/without avatar, with/without tags, click handler fires
- CharacterDetailModal: renders character fields, start chat button, delete action
- CharacterImportDialog: file selection triggers parse, preview shows parsed data, confirm imports

### Manual Test Scenarios
1. Navigate to /characters — empty state shown
2. Click "Import" — dialog opens with drop zone
3. Drop a valid PNG character card — preview shown
4. Click "Import" — card saved, gallery shows new card
5. Click "Start Chat" — new session created, navigated to chat
6. Message bubble shows character avatar
7. Send message — character context injected (Phase 0 verification)
8. Import invalid file — error message shown
9. Delete character — confirmation, removed from gallery

## Implementation Order

1. **CharacterImportDialog** (parsing + preview + save) — can be tested in isolation
2. **CharacterItem** (card component) — can be tested in isolation
3. **CharacterDetailModal** (detail view + actions)
4. **Characters route + gallery** (index.tsx, route.tsx) — wires everything together
5. **Session creation** — "Start Chat" → navigate to session
6. **Sidebar link** — add navigation entry
7. **i18n keys** — translations
8. **Final integration test** — full flow from import to chat