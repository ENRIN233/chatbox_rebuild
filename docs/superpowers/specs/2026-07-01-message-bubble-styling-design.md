# Message Bubble Per-Character Styling Design

**Status:** Design Document
**Date:** 2026-07-01
**Priority:** P1

---

## 1. Problem

SillyTavern allows each character card to define custom CSS that tailors the chat appearance to the character's theme (colors, fonts, borders, backgrounds). Currently Chatbox supports this via `extensions.css` injection (`css-injector.ts` + `useCharacterCSS`), but there is no user-facing mechanism to:

1. Configure per-character bubble colors/styles without editing character card JSON
2. Preview character styling before starting a chat
3. Override character CSS per-session without modifying the card
4. Apply consistent theme groups (e.g., "all anime characters get rounded pink bubbles")

The current implementation requires character card authors to manually add `extensions.css` to their card JSON, which is inaccessible to most users.

---

## 2. Goals

1. Add `data-character-id` attribute to message bubbles for CSS targeting
2. Provide a per-character bubble style settings panel (color pickers, font size, border style)
3. Persist style overrides independently of the character card (don't mutate `extensions.css`)
4. Make the existing character CSS injection visible and toggleable in the UI
5. Support style preview in the character detail modal

---

## 3. Architecture

```
CharacterCard
  ├── extensions.css         (card-author-defined CSS, existing)
  └── styleOverrides         (NEW: user-configured, stored separately)

CharacterMessageStyle {
  bubbleColor?: string       // background color for assistant messages
  textColor?: string         // text color
  accentColor?: string       // accent/border color
  fontFamily?: string        // custom font
  fontSize?: number          // font size in px
  bubbleRadius?: number      // border radius in px
  showAvatar?: boolean       // override per-character avatar visibility
  avatarPosition?: 'left' | 'right' | 'hidden'
  customCSS?: string         // additional CSS snippet (sanitized)
}
```

### Rendering Pipeline

```
Message.tsx
  → read session.characterId
  → fetch styleOverrides from style-override-store
  → merge with character.extensions.css (card CSS wins for conflicts)
  → apply data-character-id="char-xxx" attribute to message bubble div
  → inject merged CSS into <style data-character-css> (existing injector)
  → render bubble with Mantine style props from overrides
```

---

## 4. Data Model

### Storage

```typescript
// src/renderer/character/message-style/types.ts

export interface CharacterMessageStyle {
  bubbleColor: string | null        // CSS color, e.g. "#ff6b6b" or null=default
  textColor: string | null
  accentColor: string | null
  fontFamily: string | null
  fontSize: number | null           // px, null=inherit
  bubbleRadius: number | null       // px, null=inherit
  showAvatar: boolean | null        // null=inherit from session
  avatarPosition: 'left' | 'right' | 'hidden' | null
  customCSS: string | null          // additional CSS (sanitized by css-injector)
}

export type CharacterStyleOverride = {
  characterId: string
  style: CharacterMessageStyle
  updatedAt: number
}
```

### Store Interface

```typescript
export interface MessageStyleStore {
  getStyle(characterId: string): Promise<CharacterMessageStyle | null>
  setStyle(characterId: string, style: CharacterMessageStyle): Promise<void>
  deleteStyle(characterId: string): Promise<void>
  // Merging: card CSS + user style overrides
  getMergedCSS(characterId: string, cardCSS?: string): Promise<string>
}
```

---

## 5. UI Design

### Character Detail Modal — New "Style" Tab

A new tab in the existing `CharacterDetailModal.tsx` with:

```
┌─────────────────────────────────────────┐
│ [General] [Greeting] [Style] [Scripts]  │  ← new tab
├─────────────────────────────────────────┤
│                                         │
│  ┌─ Bubble Color ────────────────────┐  │
│  │ [■ ColorPicker] [Reset]           │  │
│  └────────────────────────────────────┘  │
│                                         │
│  ┌─ Text Color ──────────────────────┐  │
│  │ [■ ColorPicker] [Reset]           │  │
│  └────────────────────────────────────┘  │
│                                         │
│  ┌─ Accent Color ────────────────────┐  │
│  │ [■ ColorPicker] [Reset]           │  │
│  └────────────────────────────────────┘  │
│                                         │
│  ┌─ Font ────────────────────────────┐  │
│  │ Font: [Select: system-ui / serif / │  │
│  │       custom]                      │  │
│  │ Size: [ 14px ▼ ]                  │  │
│  │ Radius: [ 8px ▼ ]                 │  │
│  └────────────────────────────────────┘  │
│                                         │
│  ┌─ Avatar ──────────────────────────┐  │
│  │ Show avatar: [✓]                   │  │
│  │ Position:   [left ▼]              │  │
│  └────────────────────────────────────┘  │
│                                         │
│  ┌─ Custom CSS ──────────────────────┐  │
│  │ (textarea, sanitized on save)      │  │
│  └────────────────────────────────────┘  │
│                                         │
│  ┌─ Preview ─────────────────────────┐  │
│  │ [Character name]                   │  │
│  │ ┌──────────────────────────────┐   │  │
│  │ │ Hello! How are you today?   │   │  │
│  │ │ (styled with current config) │   │  │
│  │ └──────────────────────────────┘   │  │
│  └────────────────────────────────────┘  │
│                                         │
│  [Apply] [Reset to Default]             │
└─────────────────────────────────────────┘
```

### Implementation

The style editor is a controlled form with immediate preview. On "Apply", the style is persisted via `MessageStyleStore.setStyle()`, which triggers a re-render of the message list with the new styles.

---

## 6. Integration Points

### Message.tsx

Add `data-character-id` attribute to the message bubble container:

```tsx
// In the message bubble div
<div
  className={`msg-block ${roleClass}`}
  data-character-id={session.characterId || undefined}
  data-role={msg.role}
>
```

### Message List Re-render

When a style override changes, use TanStack Query invalidation:

```typescript
const queryClient = useQueryClient()
// After saving style:
queryClient.invalidateQueries({ queryKey: ['message-style', characterId] })
```

### Style Merging

```typescript
function getMergedCSS(cardCSS: string, overrides: CharacterMessageStyle): string {
  const rules: string[] = []
  
  // Card-author CSS first (lower priority for overridable properties)
  if (cardCSS) rules.push(cardCSS)
  
  // User overrides as CSS custom properties on [data-character-id="xxx"]
  const props: string[] = []
  if (overrides.bubbleColor) props.push(`--chatbox-bubble-bg: ${overrides.bubbleColor}`)
  if (overrides.textColor) props.push(`--chatbox-bubble-text: ${overrides.textColor}`)
  if (overrides.accentColor) props.push(`--chatbox-bubble-accent: ${overrides.accentColor}`)
  if (overrides.fontFamily) props.push(`--chatbox-bubble-font: ${overrides.fontFamily}`)
  if (overrides.fontSize) props.push(`--chatbox-bubble-font-size: ${overrides.fontSize}px`)
  if (overrides.bubbleRadius) props.push(`--chatbox-bubble-radius: ${overrides.bubbleRadius}px`)
  
  if (props.length > 0) {
    rules.push(`[data-character-id="${characterId}"] .assistant-msg { ${props.join('; ')} }`)
  }
  
  if (overrides.customCSS) rules.push(overrides.customCSS)
  
  return rules.join('\n')
}
```

---

## 7. API / Store

```typescript
// src/renderer/character/message-style/store.ts
import storage from '@/storage'

const STORAGE_KEY = 'character_message_styles'

export function createMessageStyleStore(): MessageStyleStore {
  // getStyle, setStyle, deleteStyle, getMergedCSS
  // Storage format: { characterId: CharacterStyleOverride }
}

let _instance: MessageStyleStore | null = null
export function getMessageStyleStore(): MessageStyleStore {
  if (!_instance) _instance = createMessageStyleStore()
  return _instance
}
```

---

## 8. File List

| File | Action | Purpose |
|------|--------|---------|
| `src/renderer/character/message-style/types.ts` | CREATE | Zod schemas + interfaces |
| `src/renderer/character/message-style/store.ts` | CREATE | electron-store persistence |
| `src/renderer/character/message-style/merge.ts` | CREATE | CSS merging logic |
| `src/renderer/character/message-style/index.ts` | CREATE | barrel export |
| `src/renderer/character/message-style/__tests__/types.test.ts` | CREATE | Schema validation |
| `src/renderer/character/message-style/__tests__/store.test.ts` | CREATE | CRUD + merge tests |
| `src/renderer/character/message-style/__tests__/merge.test.ts` | CREATE | CSS merge tests |
| `src/renderer/components/character/CharacterStyleEditor.tsx` | CREATE | Style settings form |
| `src/renderer/components/character/__tests__/CharacterStyleEditor.test.tsx` | CREATE | Component tests |
| `src/renderer/components/chat/Message.tsx` | MODIFY | Add `data-character-id` attr |
| `src/renderer/routes/characters/-components/CharacterDetailModal.tsx` | MODIFY | Add "Style" tab |
| `src/renderer/character/index.ts` | MODIFY | Export new module |

**Total: ~12 files, ~400 lines**

---

## 9. Edge Cases

| Scenario | Behavior |
|----------|----------|
| No style override set | Character uses defaults + card CSS (existing behavior) |
| Style override + card CSS both set | Card CSS wins for same property, overrides fill gaps |
| Character deleted | Style overrides orphaned but harmless (cleaned on next fetch) |
| Invalid custom CSS | Sanitizer strips dangerous rules, keeps safe ones |
| Session without characterId | No `data-character-id` attribute, no style injection |
| Multiple tabs open | Each tab independently reads from electron-store |

---

## 10. Future Extensions

- **Style presets**: "Dark Fantasy", "Cute Pink", "Cyberpunk" — apply to any character
- **Bulk apply**: Apply a style to all characters with a given tag
- **Import/export styles**: Share character styles as JSON files
- **Animated transitions**: CSS transitions between character style changes
