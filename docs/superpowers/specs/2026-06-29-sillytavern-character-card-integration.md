# SillyTavern Integration: Character Card & Roleplay System

**Date**: 2026-06-29
**Status**: Draft
**Author**: Claude Fable 5

## Overview

Integrate SillyTavern-compatible character card (V2 spec) support into Chatbox as a first-class feature. This enables Chatbox to parse, store, and utilize character cards for immersive AI roleplay, while preserving all existing functionality for non-character sessions.

**Key design decisions** (confirmed with user):
- Deep integration (B): Character features permeate the core architecture, not just a plugin mode
- Independent Character Library: Characters are first-class entities decoupled from sessions
- 6-layer context structure aligned with SillyTavern's message ordering
- Dynamic token budget: Character overhead is estimated first, remaining budget allocated to chat history
- Robust macro replacement: Case-insensitive, whitespace-tolerant regex for {{user}}/{{char}}
- Phased delivery: P0 (character parsing + prompt builder) → P1 (world info) → P2 (UI polish)

---

## Architecture

### Existing Data Flow (unchanged for non-character sessions)

```
User Input → InputBox → submitNewUserMessage() → orchestrateGeneration()
    → buildContext() → injectSystemPrompt() → convertToModelMessages() → model.chatStream()
```

### Modified Data Flow (character sessions)

```
User Input → InputBox → submitNewUserMessage() → orchestrateGeneration()
    │
    ├─ Estimate character overhead tokens     ← NEW: 优先估算角色固定开销
    ├─ Calculate history budget                ← NEW: 模型窗口 - 输出 - 角色固定 - 安全缓存
    │
    → buildContext({ maxContextTokens: budget })  ← MODIFIED: 按 token 预算截断历史
    → buildCharacterContext()                     ← NEW: 6-layer context assembly
    → injectSystemPrompt()
    → convertToModelMessages()
    → model.chatStream()
```

### Module Boundaries

```
character/
  types.ts           → Data models & Zod schemas
  store.ts           → CRUD over electron-store
  png-parser.ts      → PNG tEXt chunk extraction
  json-parser.ts     → JSON character card parsing
  png-builder.ts     → Export character as PNG
  context-builder.ts → 6-layer context assembly logic
  macros.ts          → {{user}}/{{char}} replacement
```

---

## Phase 0: Character Card Parsing & Prompt Builder

### 1. Character Data Model

```typescript
// === Character Card (V2 Spec aligned) ===

interface CharacterCard {
  // Core V2 fields
  name: string
  description: string
  personality: string
  scenario: string
  first_mes: string
  mes_example: string

  // SillyTavern extended fields
  system_prompt: string
  post_history_instructions: string
  alternate_greetings: string[]

  // Metadata
  tags: string
  creator: string
  character_version: string
  extensions: Record<string, unknown>
}

interface CharacterSummary {
  id: string
  name: string
  tags: string
  updatedAt: number
  avatarBlobKey: string | null
}
```

**Storage**: Characters stored as JSON in electron-store under key `characters` (list index + detail map). Avatar images stored as electron-store blobs with key pattern `char_avatar:{id}`. Session model gains two optional fields: `characterId?: string` and `characterName?: string`.

### 2. Character Store (CRUD Interface)

```typescript
interface CharacterStore {
  list(): Promise<CharacterSummary[]>
  get(id: string): Promise<CharacterCard | null>
  create(card: CharacterCard, avatarBlob?: Blob): Promise<string>
  update(id: string, card: Partial<CharacterCard>): Promise<void>
  delete(id: string): Promise<void>

  // Import/Export
  importFromPNG(file: File): Promise<{ card: CharacterCard; avatarBlob: Blob }>
  importFromJSON(file: File): Promise<CharacterCard>
  exportToJSON(id: string): Promise<Blob>

  // Avatar
  getAvatarBlob(id: string): Promise<Blob | null>
  setAvatarBlob(id: string, blob: Blob): Promise<string>

  // Session binding helpers
  bindToSession(sessionId: string, characterId: string): Promise<void>
  unbindFromSession(sessionId: string): Promise<void>
}
```

**Implementation notes**:
- `create()` generates UUID v4 ID, stores summary in index array, detail in map
- PNG import extracts both the JSON metadata (from tEXt chunk) and the raw image data (as avatar)
- JSON import has no avatar — user can set one separately
- `list()` returns sorted-by-updatedAt summaries for the character gallery UI

### 3. PNG Parser (`png-parser.ts`)

PNG structure for SillyTavern V2 character cards:

```
┌─ PNG Signature (8 bytes)
├─ IHDR chunk
├─ tEXt chunk: keyword="chara", text=Base64(JSON)
├─ IDAT chunk(s)  ← this IS the avatar image
└─ IEND chunk
```

**Algorithm**:

```typescript
async function parseCharacterPNG(file: File): Promise<ParseResult> {
  // 1. Validate PNG header (89 50 4E 47)
  // 2. Walk PNG chunks manually (4 bytes length + 4 bytes type + data + 4 bytes CRC)
  // 3. Find tEXt chunk with keyword "chara"
  // 4. Extract text, Base64 decode → JSON string
  // 5. Parse V2 JSON (handle both {chara:{...}} V2 and flat V1)
  // 6. Return { card: CharacterCard, avatarBlob: Blob }
}
```

**Library choice**: Use `png-chunk-text` (lightweight, ~200 bytes gzipped, reads tEXt chunks specifically). For avatar extraction, pair with `pngjs` if already in dependency tree, or re-read the original file as blob.

**V1/V2 compatibility**:
- V2 standard: `{ spec: "chara_card_v2", chara: { name, description, ... }, ... }` → unwrap `chara`
- V1 legacy: `{ name, description, ... }` (flat structure) → use as-is
- Malformed: reject with descriptive error

### 4. Character Context Builder (`context-builder.ts`)

**Entry point**: Called in `orchestrateGeneration()` before `buildContext()` for token estimation, and after `buildContext()` for message assembly. Only activates when `session.characterId` is set.

```typescript
function buildCharacterContext(
  messages: Message[],           // output from buildContext()
  character: CharacterCard,
  options: CharacterContextOptions
): Message[]

function estimateCharacterOverhead(character: CharacterCard): number
// Estimates the token cost of Layers 1-4 + Layer 6 + greeting.
// This is called BEFORE buildContext() to calculate the history budget.
// Uses the same tokenizer as the target model (tiktoken for GPT, etc.).

interface CharacterContextOptions {
  userName?: string              // default: 'User'
  isNewConversation?: boolean    // auto-detect from messages
  tokenBudget?: number           // Available tokens for chat history (Layer 5)
}
```

**6-layer output structure**:

| Layer | Role | Content | Condition |
|-------|------|---------|-----------|
| 1. System Prompt | `system` | `character.system_prompt` or default format rules | Always |
| 2. World Info Top | *(reserved for Phase 1)* | | |
| 3. Character Definition | `system` | `description` + `personality` + `scenario` | Always |
| 3b. Dialogue Examples | `system` | `mes_example` with `{{user}}`/`{{char}}` replaced | If `mes_example` exists |
| 4. Lorebooks Depth | *(reserved for Phase 1)* | | |
| 5. Chat History | *(passthrough)* | Unmodified `messages[]` | Always |
| 6. Author's Note | `system` | `post_history_instructions` | If `post_history_instructions` exists |
| Greeting | `assistant` | `first_mes` with macro replacement | New conversation only |

**Key helper functions**:

```typescript
// Layer 3: build character definition block
function buildCharacterDef(c: CharacterCard): string

// Layer 6: inject author's note before last user message
function injectAuthorNote(msgs: Message[], note: string): Message[]
// Position: right before the last user message in the array
// This gives it high weight as it's close to the generation point

// Greeting: inject first message only when no assistant messages exist
function injectFirstMessage(msgs: Message[], firstMes: string, charName: string, userName: string): Message[]

// Macro replacement: {{user}} → userName, {{char}} → characterName
// Uses case-insensitive, whitespace-tolerant regex for robustness
function replaceMacros(text: string, charName: string, userName: string): string
// Internally:
//   text.replace(/{{\s*user\s*}}/gi, userName)
//       .replace(/{{\s*char\s*}}/gi, charName)
// Covers: {{user}}, {{ user }}, {{User}}, {{USER}}, {{  user  }}
```

### 5. Session Integration

**In `orchestration.ts`**, replace the fixed `maxContextMessageCount` with token-budget-aware logic:

```typescript
// ── Step 1: Estimate character overhead (if character session) ──
let historyBudget: number | undefined
let characterData: CharacterCard | undefined

if (session.characterId) {
  characterData = await characterStore.get(session.characterId)

  if (characterData) {
    // Estimate token cost of Layers 1-4 + Layer 6 + greeting
    const overheadTokens = estimateCharacterOverhead(characterData)
    const modelWindow = getModelContextWindow(modelId)
    const maxOutput = session.settings?.maxTokens ?? 4096
    // Budget = model window - output tokens - overhead - 1K safety buffer
    historyBudget = modelWindow - maxOutput - overheadTokens - 1024
  }
}

// ── Step 2: Build context with dynamic budget ──
const contextMessages = await buildContext(messages, {
  ...options,
  maxContextTokens: historyBudget,          // ← token-aware truncation
  maxContextMessageCount: historyBudget      // ← fallback if undefined
    ? undefined                              //    (let token budget govern)
    : options.maxContextMessageCount,
})

// ── Step 3: Build character context (only if characterId set) ──
const characterMessages = characterData
  ? buildCharacterContext(contextMessages, characterData, {
      userName: settingsStore.getUserName(),
    })
  : contextMessages
```

**Creating a character session**:
- Character Gallery → "Start Chat" → create new Session with `type: 'chat'`
- Set `session.characterId`, `session.characterName`, `session.assistantAvatarKey`
- First message generation will automatically inject first_mes as greeting

**Switching characters mid-session**:
- Update `session.characterId` → subsequent generations use new character
- Previous chat history preserved (becomes context in Layer 5)
- No greeting injection (assistant messages already exist)

**Unbinding a character**:
- Set `session.characterId = undefined`
- Session reverts to standard Chatbox behavior immediately

### 6. Feature Guard: Zero Impact on Non-Character Sessions

```typescript
// No characterId → entire branch is dead code at runtime
// No changes to Message, SessionSettings, or Provider types
// No new dependencies in the hot path
```

---

## Phase 1: World Info / Lorebook (Outline)

*Deferred to after Phase 0 implementation*

### Data Model

```typescript
interface LorebookEntry {
  id: string
  name: string
  keys: string[]            // Trigger keywords
  content: string           // Lore text to inject
  priority: number          // Sort order (higher = earlier)
  selective: boolean        // Requires secondary_keys to activate
  secondary_keys: string[]  // Secondary trigger keywords
  constant: boolean         // Always active (Layer 2 placement)
  position: 'top' | 'depth' // Layer 2 or Layer 4
  enabled: boolean
  group?: string
  caseSensitive?: boolean
}
```

### Scanning Engine

- Scan user message + last N history messages for keyword matches
- Use Trie-based matching for O(m) performance with large entry sets
- Deduplication: skip entries injected in the last K turns
- Position: `constant` entries → Layer 2; triggered entries → Layer 4

---

## Phase 2: UI Extensions (Outline)

*Deferred to after Phase 0 implementation*

- Character Gallery page (grid view, search, import/export buttons)
- Character avatar in Message bubble (reuse existing `AssistantAvatar` with `assistantAvatarKey`)
- JSON/structured data content part rendering
- Regex script engine (post-processing of AI output)

---

## Error Handling

| Scenario | Behavior |
|----------|----------|
| Invalid PNG (no chara chunk) | Reject with descriptive error: "Not a valid SillyTavern character card" |
| Corrupted Base64 in tEXt | Catch decode error, show "Corrupted character data" |
| V1 format edge cases | Parser normalizes to V2 field structure |
| characterId points to deleted character | Fall back to standard session (clear characterId) |
| Empty optional fields (first_mes, etc.) | Skip that injection step gracefully |
| Race condition: delete character while session uses it | Show banner: "Character not found" |

---

## Testing Strategy

### Unit Tests
- `png-parser.test.ts`: Valid V2 PNG, V1 PNG, malformed PNG, JPG rejection
- `context-builder.test.ts`: 6-layer structure, macro replacement, first_mes injection, author's note position
- `character-store.test.ts`: CRUD, import/export, avatar blob lifecycle
- Non-character session passthrough (zero modification assertion)

### Integration Tests
- Full flow: import PNG → create session → generate → verify system prompt contains character description

---

## File Organization Summary

```
src/
  renderer/
    character/                          ← NEW
      types.ts                           Data models + Zod schemas
      store.ts                           electron-store CRUD
      png-parser.ts                      PNG tEXt extraction
      json-parser.ts                     JSON card parsing
      png-builder.ts                     Export to PNG
      context-builder.ts                 6-layer context assembly
      token-estimator.ts                 Character overhead token calculation
      macros.ts                          {{user}}/{{char}} robust regex replacement
      __tests__/
        png-parser.test.ts
        context-builder.test.ts
        character-store.test.ts

    stores/
      session/
        orchestration.ts                ← MODIFY: insert character build step

    components/
      character/                        ← NEW (Phase 2)
        CharacterGallery.tsx
        CharacterImportDialog.tsx

    routes/                             ← MODIFY (Phase 2)
      tree.ts                           add /characters route

src/shared/types/
  session.ts                            ← MODIFY: add characterId, characterName fields
```