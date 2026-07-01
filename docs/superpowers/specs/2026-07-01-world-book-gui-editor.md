# World Book GUI Editor Design

**Status:** Design Document
**Date:** 2026-07-01
**Priority:** P2

---

## 1. Problem

The World Book system is fully implemented for matching, injection, and storage (Phase 3B), but all management is **import-only**. Users cannot:

- View individual entries of an imported world book
- Create new entries from scratch
- Edit entry fields (keywords, content, position, probability, etc.)
- Delete or reorder entries
- Test which entries would match a given message
- Edit world book settings (scanDepth, budget, etc.)
- Export a world book back to JSON

The current `WorldBookPanel` lists books, `WorldBookEntryItem` shows only name + entry count + delete button. `WorldBookImportDialog` imports files but has no editor. The `store.ts` has no individual entry CRUD — only full-book `update()` which replaces everything.

---

## 2. Goals

1. **Entry list view**: Display all entries of a selected world book in a sortable table/list
2. **Entry editor**: Full form to edit all 32 `WorldEntry` fields
3. **Entry creator**: Form to create new entries from scratch
4. **Entry deletion**: Delete individual entries with confirmation
5. **Settings editor**: Edit `WorldBookSettings` (scanDepth, budget, etc.)
6. **Test matching**: Input test text and see which entries would activate
7. **Export**: Export world book to SillyTavern-compatible JSON

**Non-goals:**
- Drag-and-drop reordering (future iteration)
- Bulk operations (future iteration)
- Visual keyword highlight in test (future iteration)

---

## 3. Architecture

```
Page Layout:
  ┌─────────────────────────────────────────────────────┐
  │  World Book: "Fantasy World"  [Settings] [Export]   │  ← header
  ├──────────────────┬──────────────────────────────────┤
  │  Entry List      │  Entry Editor                    │
  │  ─────────────   │  ───────────────                 │
  │  🔍 Search...    │  ┌─ Keywords ────────────────┐  │
  │                  │  │ [keyword1] [keyword2] [×] │  │
  │  □ Entry A       │  │ [+ Add keyword]           │  │
  │  □ Entry B       │  └────────────────────────────┘  │
  │  □ Entry C       │  ┌─ Content ─────────────────┐  │
  │  [Create New]    │  │ (textarea, markdown)       │  │
  │                  │  └────────────────────────────┘  │
  │                  │  ┌─ Position ────────────────┐  │
  │                  │  │ [after_char_defs ▼]       │  │
  │                  │  │ Depth: [0]                │  │
  │                  │  │ Role: [system ▼]          │  │
  │                  │  └────────────────────────────┘  │
  │                  │  ┌─ Advanced ────────────────┐  │
  │                  │  │ [Expand] ...               │  │
  │                  │  └────────────────────────────┘  │
  │                  │  [Save] [Delete Entry]          │
  ├──────────────────┴──────────────────────────────────┤
  │  ┌─ Test Matching ──────────────────────────────┐    │
  │  │ Input: [_______________________________] [Go]│    │
  │  │ Matched: Entry A (score 85%), Entry C (42%) │    │
  │  └──────────────────────────────────────────────┘    │
  └──────────────────────────────────────────────────────┘
```

---

## 4. Data Model Changes

### Store — Add Entry CRUD

```typescript
// Add to WorldBookStore interface:
export interface WorldBookStore {
  // ... existing methods ...

  // NEW: Individual entry CRUD
  addEntry(bookId: string, entry: WorldEntry): Promise<string>   // returns entry ID
  updateEntry(bookId: string, entryId: string, updates: Partial<WorldEntry>): Promise<void>
  deleteEntry(bookId: string, entryId: string): Promise<void>
  getEntry(bookId: string, entryId: string): Promise<WorldEntry | null>
  listEntries(bookId: string): Promise<WorldEntry[]>

  // NEW: Settings
  updateSettings(bookId: string, settings: Partial<WorldBookSettings>): Promise<void>

  // NEW: Export
  exportToJSON(bookId: string): Promise<Blob>

  // NEW: Test matching
  testMatch(bookId: string, text: string): Promise<ActivatedEntry[]>
}
```

**Implementation approach**: Instead of loading the full `WorldBookFile` for entry operations, add targeted methods that modify `entries[id]` directly on the stored object, avoiding read-modify-write race conditions.

```typescript
async updateEntry(bookId: string, entryId: string, updates: Partial<WorldEntry>): Promise<void> {
  const data = await getData()
  const book = data.books[bookId]
  if (!book) throw new Error(`World book ${bookId} not found`)
  if (!book.entries[entryId]) throw new Error(`Entry ${entryId} not found in book ${bookId}`)
  
  book.entries[entryId] = { ...book.entries[entryId], ...updates }
  await saveData(data)
}
```

---

## 5. Component Tree

```
WorldBookManagerPage (route: /settings/world-book/:bookId)
├── WorldBookHeader
│   ├── Title (editable world book name)
│   ├── Entry count badge
│   ├── [Settings] button → WorldBookSettingsModal
│   └── [Export] button → file download
│
├── WorldBookEntryList (left panel)
│   ├── SearchInput (filter entries by keyword/title/content)
│   ├── EntryListItem × N (checkbox, order number, title, truncated content, keyword count)
│   └── [Create New Entry] button
│
├── WorldBookEntryForm (right panel)
│   ├── KeywordsEditor
│   │   ├── Tag-style keyword chips (add/remove)
│   │   ├── Case sensitive toggle
│   │   └── Match whole words toggle
│   ├── ContentEditor
│   │   └── Textarea with character count
│   ├── PositionSelector
│   │   ├── Position dropdown (8 values)
│   │   ├── Depth number input (for at_depth)
│   │   └── Role dropdown (for at_depth)
│   ├── AdvancedSection (collapsible)
│   │   ├── Probability slider (0-100)
│   │   ├── Group name input
│   │   ├── Group weight number input
│   │   ├── Include group scoring toggle
│   │   ├── Secondary keys editor (tag-style)
│   │   ├── Selective logic dropdown (AND_ANY/AND_ALL/NOT_ANY/NOT_ALL)
│   │   ├── Insertion order number input
│   │   ├── Constant toggle
│   │   ├── Sticky/cooldown/delay number inputs
│   │   ├── Character filter/exclude filter inputs
│   │   ├── Trigger type checkboxes (normal/continue/impersonate/swipe/etc.)
│   │   ├── Recursion settings (non_recursable, prevent_recursion, etc.)
│   │   └── Extra source checkboxes (description, personality, scenario, etc.)
│   ├── [Save] button
│   └── [Delete Entry] button (with confirmation)
│
└── WorldBookTestPanel (bottom)
    ├── Textarea for test input
    ├── [Run Test] button
    └── MatchResultsList
        ├── MatchResultItem × N (entry name, match score, position, content preview)
        └── No matches state
```

---

## 6. WorldBookSettingsModal

```
┌─ World Book Settings ──────────────────────────────┐
│                                                     │
│  Scan Depth:         [10]  (number of messages)    │
│  Include Names:      [✓]  Include character names  │
│                                                     │
│  Token Budget:       [2048]                         │
│  Context Percent:    [100% ▪▪▪▪▪▪▪▪▪▪]            │
│                                                     │
│  Min Activations:    [0]                            │
│  Max Depth:          [20]                           │
│  Max Recursion Steps:[0]                            │
│                                                     │
│  Case Sensitive:     [ ]                            │
│  Match Whole Words:  [✓]                            │
│                                                     │
│  Insertion Strategy: [sorted_evenly ▼]              │
│                                                     │
│  Alert on Overflow:  [ ]                            │
│                                                     │
│  ┌─ Vector Settings (Experimental) ──────────────┐  │
│  │ Vector Storage:   [ ]                         │  │
│  │ Max Vector Entries:[5]                        │  │
│  │ Query Messages:   [3]                         │  │
│  └────────────────────────────────────────────────┘  │
│                                                     │
│  [Cancel]  [Save]                                    │
└─────────────────────────────────────────────────────┘
```

---

## 7. Test Matching Panel

The test matching panel uses the existing `matchWorldEntries()` function with the user's test text.

```typescript
function runTestMatch(bookId: string, testText: string): ActivatedEntry[] {
  const book = getWorldBookStore().get(bookId)
  if (!book) return []
  
  const entries = Object.values(book.entries)
  return matchWorldEntries(entries, {
    messages: testText,
    charName: 'Test',
    extraSources: [],
    generationType: 'normal',
  }, book as any)
}
```

Results display:
- Entry name / title
- Match score (number of keywords matched)
- Activation position
- Content preview (first 100 chars + "..." expand)
- Probability roll result (✅ passed / ❌ failed)

---

## 8. Validation Rules

| Field | Validation |
|-------|-----------|
| Keywords | At least 1 keyword required for non-constant entries |
| Content | Required, max 10000 chars |
| Probability | 0-100 integer |
| Insertion order | 0-9999 integer |
| Depth | 0-100 integer (only for at_depth) |
| Group weight | 1-1000 integer |
| Sticky | 0-100 integer |
| Cooldown | 0-100 integer |
| Delay | 0-10000 integer |

---

## 9. Routing

New route: `/settings/world-book/:bookId`

```typescript
// src/renderer/routes/settings/world-book-editor.tsx
export default function WorldBookEditorPage() {
  const { bookId } = useParams()
  const [book, setBook] = useState<WorldBookFile | null>(null)
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null)
  // ...
}
```

Update existing `/settings/world-book` to allow navigation:
- `WorldBookEntryItem` clicks → navigate to `/settings/world-book/:bookId`
- Back button in editor → navigate back to `/settings/world-book`

---

## 10. File List

| File | Action | Purpose |
|------|--------|---------|
| `src/renderer/character/world-book/store.ts` | MODIFY | Add entry CRUD, settings update, export, test match |
| `src/renderer/character/world-book/types.ts` | MODIFY | Add `exportToJSON()` return type |
| `src/renderer/components/world-book/WorldBookEntryList.tsx` | CREATE | Searchable entry list panel |
| `src/renderer/components/world-book/WorldBookEntryForm.tsx` | CREATE | Full entry editor form |
| `src/renderer/components/world-book/WorldBookSettingsModal.tsx` | CREATE | Settings editor modal |
| `src/renderer/components/world-book/WorldBookTestPanel.tsx` | CREATE | Test matching panel |
| `src/renderer/components/world-book/WorldBookEditorPage.tsx` | CREATE | Main editor page (left/right split) |
| `src/renderer/components/world-book/WorldBookHeader.tsx` | CREATE | Header with actions |
| `src/renderer/components/world-book/__tests__/WorldBookEntryForm.test.tsx` | CREATE | Form tests |
| `src/renderer/components/world-book/__tests__/WorldBookEditorPage.test.tsx` | CREATE | Page integration test |
| `src/renderer/routes/settings/world-book-editor.tsx` | CREATE | New route |
| `src/renderer/routes/settings/route.tsx` | MODIFY | Add editor route |
| `src/renderer/components/world-book/WorldBookPanel.tsx` | MODIFY | Make items clickable (navigate to editor) |
| `src/renderer/components/world-book/WorldBookEntryItem.tsx` | MODIFY | Add click handler, entry count |

**Total: ~14 files, ~800 lines**

---

## 11. States

| Component | Loading | Empty | Error | Normal |
|-----------|---------|-------|-------|--------|
| WorldBookEditorPage | Skeleton split panel | "World book not found" | Error alert + retry | Full editor |
| WorldBookEntryList | Skeleton list items | "No entries yet. Create one!" | Error alert | Entry list |
| WorldBookEntryForm | Skeleton form | "Select an entry to edit" | Save error toast | Form fields |
| WorldBookTestPanel | "Running test..." | "Enter text and click Run" | Match error | Results list |
| WorldBookSettingsModal | Spinner | — | Save error toast | Settings form |

---

## 12. Implementation Order

```
Task 1: Store — add entry CRUD + updateSettings + export + testMatch
  → Test: verify entry CRUD works correctly
  → Commit

Task 2: WorldBookEntryList component
  → Test: renders entries, search filters correctly
  → Commit

Task 3: WorldBookEntryForm component (basic fields: keywords, content, position)
  → Test: form validation, save creates entry
  → Commit

Task 4: WorldBookEntryForm AdvancedSection (all remaining fields)
  → Test: all fields save and load correctly
  → Commit

Task 5: WorldBookSettingsModal
  → Test: settings load/save
  → Commit

Task 6: WorldBookTestPanel
  → Test: test matching displays correct results
  → Commit

Task 7: WorldBookEditorPage (split layout + routing)
  → Test: full integration test
  → Commit

Task 8: WorldBookPanel items clickable → navigate to editor
  → Integration test
  → Commit
```
