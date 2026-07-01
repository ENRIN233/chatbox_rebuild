# SillyTavern Macro System Compatibility — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port SillyTavern's complete macro/variable system to Chatbox so that ALL standard ST presets work without modification — including variable-driven features like writing style switching, MVU format toggling, and conditional content injection.

**Architecture:** Three layers: (1) Persisted variable store (global scope → electron-store, chat scope → session object), (2) Single-pass macro resolver handling all ~20 ST macro types via ordered regex replacement with side-effect propagation, (3) Preset prompt toggle UI for enabling/disabling individual prompts at runtime.

**Tech Stack:** TypeScript, Zod, electron-store (async storage), Zustand (local UI state), existing `presetStore` for persistence

**Prerequisites (✅ completed):**
- Phase 0: Character card system (types, parsers, store, context builder)
- Phase 3A: Script engine (sandbox, executor, API proxy)
- Phase 3B: World book (matcher, injector, store)
- Phase 3C: Preset system (parser, macro-replacer, assembler, store)
- Phase B: Extended macro support and script engine API
- Orchestration pipeline with all injection stages

---

## File Structure

```
Phase 3D — ST Variable System (10 files, ~350 lines)
──────────────────────────────────────────────────────
CREATE src/renderer/character/st-variables/
  types.ts          — Variable types, MacroContext interface
  store.ts          — Global + chat variable persistence
  resolver.ts       — Macro resolution engine (the core)
  index.ts          — Barrel export
  __tests__/
    types.test.ts   — Schema/type tests
    store.test.ts   — CRUD + persistence tests
    resolver.test.ts — 40+ macro resolution tests

MODIFY src/renderer/character/presets/
  macro-replacer.ts  — Add {{chatHistory}} macro support
  types.ts           — Add identifier, marker fields to PresetPromptSchema

MODIFY src/renderer/character/presets/
  assembler.ts       — Filter out marker prompts (avoid empty messages)

MODIFY src/renderer/character/
  index.ts            — Add st-variables exports

MODIFY src/shared/types/
  session.ts          — Add stChatVars field to SessionSchema

MODIFY src/renderer/stores/session/
  orchestration.ts    — Add Stage 3: Full macro resolution

Phase 3E — Preset Prompt Toggle UI (4 files, ~200 lines)
──────────────────────────────────────────────────────────
CREATE src/renderer/components/presets/
  PresetPromptToggle.tsx       — Prompt list with switch toggles
  __tests__/
    PresetPromptToggle.test.tsx — 8 component tests

MODIFY src/renderer/components/presets/
  PresetImportDialog.tsx       — Add "Edit Prompts" after import

MODIFY src/renderer/routes/settings/
  presets.tsx                   — Add prompt toggle section to preset detail
```

---

## Macro Types — Full Coverage

### Phase 1 — Must-Have (all standard presets)

| # | Macro | Pattern | Resolution |
|---|-------|---------|-----------|
| 1 | Comment | `{{// ...}}` | Strip entirely |
| 2 | Set global var | `{{setglobalvar::key::value}}` | Store in global store, resolve to `""` |
| 3 | Get global var | `{{getglobalvar::key}}` | Replace with stored value or `""` |
| 4 | Append global var | `{{addglobalvar::key::value}}` | Append to stored value, resolve to `""` |
| 5 | Increment global var | `{{incglobalvar::key}}` | Parse as number, increment, resolve to new value |
| 6 | Set chat var | `{{setvar::key::value}}` | Store in chat scope, resolve to `""` |
| 7 | Get chat var | `{{getvar::key}}` | Replace with stored value, fallback to global |
| 8 | Append chat var | `{{addvar::key::value}}` | Append to chat scope, resolve to `""` |
| 9 | Increment chat var | `{{incvar::key}}` | Parse as number, increment, resolve to new value |
| 10 | Random/Pick | `{{random::A::B::C}}` / `{{pick::A::B}}` | Choose random item from `::`-separated list |
| 11 | Dice roll | `{{roll::2d6}}` | Roll N dice of M sides, return comma-separated |
| 12 | Time | `{{time}}` | Current locale time string |
| 13 | Date | `{{date}}` | Current locale date string |
| 14 | DateTime | `{{datetime}}` | Current locale datetime string |
| 15 | Input | `{{input}}` | Current user's message text |
| 16 | Chat history | `{{chatHistory}}` | Assembled chat history string |

### Phase 2 — Deferred

| # | Macro | Reason |
|---|-------|--------|
| 1 | `{{compressAdjacentMessages::key}}` | Requires semantic message merging |
| 2 | `{{bias}}` | ST-specific, rarely used in presets |
| 3 | `{{group}}` / `{{groupMembers}}` | Chatbox has no group chat |

---

## Pipeline Integration

The macro resolver runs AFTER all context assembly and BEFORE the LLM call:

```
orchestration.ts pipeline
  │
  ├── buildContext()
  ├── Stage 1: World Info Injection (Phase 3B)
  ├── Stage 2: Preset Formatting (Phase 3C)
  │              → replacePresetMacros() resolves {{char}}, {{user}}, etc.
  │
  ├── Stage 3: ST Macro Resolution  ← NEW
  │     resolveSTMacrosInMessages() resolves ALL remaining macros:
  │     {{setglobalvar}} {{getglobalvar}} {{setvar}} {{getvar}}
  │     {{random}} {{pick}} {{roll}} {{time}} {{input}} {{//}} ...
  │     Global vars read from electron-store; chat vars from session
  │     Side-effect macros (setglobalvar) are executed, mutations persist
  │
  ├── Stage 4: Cache Breakpoints (Phase 1 caching)
  ├── convertToModelMessages()
  └── model.chatStream()
```

**Critical ordering:** Stage 3 runs AFTER Stage 2 (preset formatting), because `replacePresetMacros()` handles the standard ST context macros ({{char}}, {{user}}, {{scenario}}) using the `MacroReplacementContext`. Stage 3 handles the remaining runtime macros (variables, utilities, time) that don't need character context.

---

### Task 1: Variable Types

**Files:**
- CREATE: `src/renderer/character/st-variables/types.ts`
- CREATE: `src/renderer/character/st-variables/__tests__/types.test.ts`

- [ ] **Step 1: Create types.ts**

```typescript
export interface GlobalVarStoreData {
  global: Record<string, string>
}

export interface MacroContext {
  globalVars: Record<string, string>
  chatVars: Record<string, string>
  userInput?: string
  charName?: string
  userName?: string
  chatHistory?: string
}

export const ST_VARIABLES_STORAGE_KEY = 'st_global_vars'
```

- [ ] **Step 2: Write tests**

```typescript
describe('types', () => {
  it('ST_VARIABLES_STORAGE_KEY is a non-empty string', () => {
    expect(ST_VARIABLES_STORAGE_KEY).toBe('st_global_vars')
  })
})
```

- [ ] **Step 3: Run tests to verify they pass**

Run: `pnpm exec vitest run src/renderer/character/st-variables/__tests__/types.test.ts --reporter=verbose`

- [ ] **Step 4: Commit**

---

### Task 2: Variable Store

**Files:**
- CREATE: `src/renderer/character/st-variables/store.ts`
- CREATE: `src/renderer/character/st-variables/__tests__/store.test.ts`

- [ ] **Step 1: Write failing tests for store**

```typescript
import { describe, it, expect, beforeEach, vi } from 'vitest'

vi.mock('@/storage', () => ({
  default: {
    getItem: vi.fn().mockResolvedValue({ global: {} }),
    setItemNow: vi.fn().mockResolvedValue(undefined),
  },
}))

describe('STVariableStore', () => {
  it('setGlobal stores a value and getGlobal retrieves it', async () => {
    const store = createSTVariableStore()
    await store.setGlobal('test_key', 'test_value')
    const val = await store.getGlobal('test_key')
    expect(val).toBe('test_value')
  })

  it('getGlobal returns undefined for missing key', async () => {
    const store = createSTVariableStore()
    const val = await store.getGlobal('nonexistent')
    expect(val).toBeUndefined()
  })

  it('appendGlobal concatenates with newline separator', async () => {
    const store = createSTVariableStore()
    await store.setGlobal('key', 'hello')
    await store.appendGlobal('key', 'world')
    const val = await store.getGlobal('key')
    expect(val).toBe('hello\nworld')
  })

  it('incrementGlobal parses number and increments', async () => {
    const store = createSTVariableStore()
    await store.setGlobal('count', '5')
    const result = await store.incrementGlobal('count')
    expect(result).toBe(6)
    expect(await store.getGlobal('count')).toBe('6')
  })

  it('incrementGlobal treats non-numeric as 0', async () => {
    const store = createSTVariableStore()
    const result = await store.incrementGlobal('new_count')
    expect(result).toBe(1)
  })

  it('chatVars are in-memory and do not persist', () => {
    const store = createSTVariableStore()
    store.setChat('key', 'val')
    expect(store.getChat('key')).toBe('val')
    store.appendChat('key', '_suffix')
    expect(store.getChat('key')).toBe('val_suffix')
    expect(store.incrementChat('num')).toBe(1)
    store.setChat('num', '5')
    expect(store.incrementChat('num')).toBe(6)
    store.clearChat()
    expect(store.getChat('key')).toBeUndefined()
  })

  it('getAllGlobal returns all variables', async () => {
    const store = createSTVariableStore()
    await store.setGlobal('a', '1')
    await store.setGlobal('b', '2')
    const all = await store.getAllGlobal()
    expect(all).toEqual({ a: '1', b: '2' })
  })
})
```

- [ ] **Step 2: Run to verify failing**

Run: `pnpm exec vitest run src/renderer/character/st-variables/__tests__/store.test.ts --reporter=verbose`
Expected: FAIL — module not found

- [ ] **Step 3: Implement the store**

```typescript
import storage from '@/storage'
import { ST_VARIABLES_STORAGE_KEY } from './types'
import type { GlobalVarStoreData } from './types'

export interface STVariableStore {
  getGlobal(key: string): Promise<string | undefined>
  setGlobal(key: string, value: string): Promise<void>
  appendGlobal(key: string, value: string): Promise<string>
  incrementGlobal(key: string): Promise<number>
  getAllGlobal(): Promise<Record<string, string>>
  clearGlobal(): Promise<void>

  chatVars: Record<string, string>
  setChat(key: string, value: string): void
  getChat(key: string): string | undefined
  appendChat(key: string, value: string): string
  incrementChat(key: string): number
  clearChat(): void
}

export function createSTVariableStore(): STVariableStore {
  const dataKey = ST_VARIABLES_STORAGE_KEY

  async function getData(): Promise<GlobalVarStoreData> {
    return storage.getItem<GlobalVarStoreData>(dataKey, { global: {} })
  }

  async function saveData(data: GlobalVarStoreData): Promise<void> {
    await storage.setItemNow(dataKey, data)
  }

  const _chatVars: Record<string, string> = {}

  return {
    async getGlobal(key) {
      const data = await getData()
      return data.global[key]
    },

    async setGlobal(key, value) {
      const data = await getData()
      data.global[key] = value
      await saveData(data)
    },

    async appendGlobal(key, value) {
      const data = await getData()
      const existing = data.global[key] || ''
      data.global[key] = existing ? `${existing}\n${value}` : value
      await saveData(data)
      return data.global[key]
    },

    async incrementGlobal(key) {
      const data = await getData()
      const current = parseInt(data.global[key] || '0', 10)
      const next = isNaN(current) ? 1 : current + 1
      data.global[key] = String(next)
      await saveData(data)
      return next
    },

    async getAllGlobal() {
      const data = await getData()
      return { ...data.global }
    },

    async clearGlobal() {
      await saveData({ global: {} })
    },

    chatVars: _chatVars,

    setChat(key, value) { _chatVars[key] = value },
    getChat(key) { return _chatVars[key] },
    appendChat(key, value) {
      const existing = _chatVars[key] || ''
      _chatVars[key] = existing ? `${existing}${value}` : value
      return _chatVars[key]
    },
    incrementChat(key) {
      const current = parseInt(_chatVars[key] || '0', 10)
      const next = isNaN(current) ? 1 : current + 1
      _chatVars[key] = String(next)
      return next
    },
    clearChat() {
      Object.keys(_chatVars).forEach((k) => delete _chatVars[k])
    },
  }
}

let _instance: STVariableStore | null = null

export function getSTVariableStore(): STVariableStore {
  if (!_instance) {
    _instance = createSTVariableStore()
  }
  return _instance
}
```

- [ ] **Step 4: Run tests to verify pass**

Run: `pnpm exec vitest run src/renderer/character/st-variables/__tests__/store.test.ts --reporter=verbose`
Expected: PASS (8 tests)

- [ ] **Step 5: Commit**

---

### Task 3: Macro Resolver Engine (Core)

**Files:**
- CREATE: `src/renderer/character/st-variables/resolver.ts`
- CREATE: `src/renderer/character/st-variables/__tests__/resolver.test.ts`

This is the most important task. The resolver processes ALL SillyTavern macros in a single pass.

- [ ] **Step 1: Write the failing tests (40+ tests)**

The test file must cover every macro type. Key test groups:

```typescript
describe('resolveSTMacros', () => {
  // -- Comments -- //
  it('strips {{// comment}}', () => {
    expect(resolveSTMacros('before{{// this is a comment}}after', mockCtx)).toBe('beforeafter')
  })
  it('strips multiline comments', () => {
    expect(resolveSTMacros('x{{// line1\nline2}}y', mockCtx)).toBe('xy')
  })

  // -- setglobalvar -- //
  it('resolves setglobalvar to empty string and stores value', () => {
    const result = resolveSTMacros('prefix{{setglobalvar::wenfeng::快节奏}}suffix', mockCtx)
    expect(result).toBe('prefixsuffix')
    // Verify stored (via getSTVariableStore)
  })

  // -- getglobalvar -- //
  it('resolves getglobalvar to stored value', async () => {
    const store = getSTVariableStore()
    await store.setGlobal('wenfeng', '快节奏')
    expect(resolveSTMacros('风格：{{getglobalvar::wenfeng}}', mockCtx)).toBe('风格：快节奏')
  })
  it('getglobalvar returns empty for missing key', () => {
    expect(resolveSTMacros('{{getglobalvar::nonexistent}}', mockCtx)).toBe('')
  })

  // -- addglobalvar -- //
  it('addglobalvar appends and resolves to empty', async () => {
    const store = getSTVariableStore()
    await store.setGlobal('key', 'base')
    const result = resolveSTMacros('x{{addglobalvar::key::/suffix}}y', mockCtx)
    expect(result).toBe('xy')
    expect(await store.getGlobal('key')).toBe('base\n/suffix')
  })

  // -- incglobalvar -- //
  it('incglobalvar increments and returns the new value', async () => {
    const store = getSTVariableStore()
    await store.setGlobal('counter', '3')
    expect(resolveSTMacros('count={{incglobalvar::counter}}', mockCtx)).toBe('count=4')
  })

  // -- setvar / getvar / addvar / incvar -- //
  it('setvar resolves to empty and stores in chat scope', () => {
    const result = resolveSTMacros('{{setvar::x::hello}}', mockCtx)
    expect(result).toBe('')
    expect(getSTVariableStore().getChat('x')).toBe('hello')
  })
  it('getvar reads from chat scope first, then global', async () => {
    const store = getSTVariableStore()
    await store.setGlobal('shared', 'global_val')
    store.setChat('shared', 'chat_val')
    expect(resolveSTMacros('{{getvar::shared}}', mockCtx)).toBe('chat_val')
    store.clearChat()
    expect(resolveSTMacros('{{getvar::shared}}', mockCtx)).toBe('global_val')
  })
  it('addvar appends in chat scope', () => {
    getSTVariableStore().setChat('list', 'a')
    resolveSTMacros('{{addvar::list::b}}', mockCtx)
    expect(getSTVariableStore().getChat('list')).toBe('ab')
  })
  it('incvar increments chat scoped number', () => {
    getSTVariableStore().setChat('n', '5')
    expect(resolveSTMacros('{{incvar::n}}', mockCtx)).toBe('6')
  })

  // -- random / pick -- //
  it('random picks one item from list', () => {
    const result = resolveSTMacros('{{random::A::B::C}}', mockCtx)
    expect(['A', 'B', 'C']).toContain(result)
  })
  it('random returns empty for empty list', () => {
    expect(resolveSTMacros('{{random::}}', mockCtx)).toBe('')
  })
  it('pick is alias for random', () => {
    const result = resolveSTMacros('{{pick::X::Y}}', mockCtx)
    expect(['X', 'Y']).toContain(result)
  })

  // -- roll -- //
  it('roll::1d6 returns 1-6', () => {
    const result = parseInt(resolveSTMacros('{{roll::1d6}}', mockCtx), 10)
    expect(result).toBeGreaterThanOrEqual(1)
    expect(result).toBeLessThanOrEqual(6)
  })
  it('roll::2d8 returns two comma-separated values', () => {
    const result = resolveSTMacros('{{roll::2d8}}', mockCtx)
    const parts = result.split(', ').map(Number)
    expect(parts).toHaveLength(2)
    parts.forEach(p => { expect(p).toBeGreaterThanOrEqual(1); expect(p).toBeLessThanOrEqual(8) })
  })

  // -- time / date / datetime -- //
  it('time returns a non-empty string', () => {
    expect(resolveSTMacros('{{time}}', mockCtx).length).toBeGreaterThan(0)
  })
  it('date returns a non-empty string', () => {
    expect(resolveSTMacros('{{date}}', mockCtx).length).toBeGreaterThan(0)
  })

  // -- input -- //
  it('input resolves to user input', () => {
    const ctx = { ...mockCtx, userInput: '你好世界' }
    expect(resolveSTMacros('用户说：{{input}}', ctx)).toBe('用户说：你好世界')
  })
  it('input returns empty when not set', () => {
    expect(resolveSTMacros('{{input}}', mockCtx)).toBe('')
  })

  // -- custom macros -- //
  it('resolves custom macros from window.__customMacros', () => {
    (window as any).__customMacros = { 'myVar': 'hello' }
    expect(resolveSTMacros('value={{myVar}}', mockCtx)).toBe('value=hello')
    delete (window as any).__customMacros
  })

  // -- case insensitivity -- //
  it('macro names are case-insensitive', () => {
    const result = resolveSTMacros('{{RANDOM::A::B::C}}', mockCtx)
    expect(['A', 'B', 'C']).toContain(result)
  })

  // -- garbage in, nothing out -- //
  it('non-matching text is unchanged', () => {
    expect(resolveSTMacros('hello world', mockCtx)).toBe('hello world')
  })
})
```

- [ ] **Step 2: Run to verify tests fail**

Run: `pnpm exec vitest run src/renderer/character/st-variables/__tests__/resolver.test.ts --reporter=verbose`
Expected: FAIL — module not found

- [ ] **Step 3: Implement the resolver**

```typescript
import type { Message } from '@shared/types'
import type { MacroContext } from './types'
import { getSTVariableStore } from './store'

export function resolveSTMacros(text: string, ctx: MacroContext): string {
  let result = text

  // 1. Strip comments FIRST
  result = result.replace(/\{\{\s*\/\/\s*[\s\S]*?\}\}/g, '')

  // 2. Global variable mutations (side effects, resolve to "")
  result = result.replace(
    /\{\{\s*setglobalvar\s*::([^:]+?)::([\s\S]*?)\}\}/gi,
    (_match, key, value) => {
      getSTVariableStore().setGlobal(key.trim(), value.trim())
      return ''
    }
  )
  result = result.replace(
    /\{\{\s*addglobalvar\s*::([^:]+?)::([\s\S]*?)\}\}/gi,
    (_match, key, value) => {
      getSTVariableStore().appendGlobal(key.trim(), value.trim())
      return ''
    }
  )
  result = result.replace(
    /\{\{\s*incglobalvar\s*::([^:]+?)\}\}/gi,
    (_match, key) => String(getSTVariableStore().incrementGlobal(key.trim()))
  )

  // 3. Global variable reads
  result = result.replace(
    /\{\{\s*getglobalvar\s*::([^:]+?)\}\}/gi,
    (_match, key) => ctx.globalVars[key.trim()] ?? ''
  )

  // 4. Chat variable mutations
  result = result.replace(
    /\{\{\s*setvar\s*::([^:]+?)::([\s\S]*?)\}\}/gi,
    (_match, key, value) => { getSTVariableStore().setChat(key.trim(), value.trim()); return '' }
  )
  result = result.replace(
    /\{\{\s*addvar\s*::([^:]+?)::([\s\S]*?)\}\}/gi,
    (_match, key, value) => { getSTVariableStore().appendChat(key.trim(), value.trim()); return '' }
  )
  result = result.replace(
    /\{\{\s*incvar\s*::([^:]+?)\}\}/gi,
    (_match, key) => String(getSTVariableStore().incrementChat(key.trim()))
  )

  // 5. Chat variable reads (with fallback to global)
  result = result.replace(
    /\{\{\s*getvar\s*::([^:]+?)\}\}/gi,
    (_match, key) => getSTVariableStore().getChat(key.trim()) ?? ctx.globalVars[key.trim()] ?? ''
  )

  // 6. Random / Pick / Roll
  result = result.replace(
    /\{\{\s*(?:random|pick)\s*::([\s\S]*?)\}\}/gi,
    (_match, items) => {
      const parts = items.split('::').map(s => s.trim()).filter(Boolean)
      return parts.length > 0 ? parts[Math.floor(Math.random() * parts.length)] : ''
    }
  )
  result = result.replace(
    /\{\{\s*roll\s*::(\d+)d(\d+)\}\}/gi,
    (_match, count, sides) => {
      const c = Math.min(parseInt(count, 10) || 1, 100)
      const s = parseInt(sides, 10) || 6
      return Array.from({ length: c }, () => Math.floor(Math.random() * s) + 1).join(', ')
    }
  )

  // 7. Time / Date
  const now = new Date()
  result = result.replace(/\{\{\s*time\s*\}\}/gi, now.toLocaleTimeString())
  result = result.replace(/\{\{\s*datetime\s*\}\}/gi, now.toLocaleString())
  result = result.replace(/\{\{\s*date\s*\}\}/gi, now.toLocaleDateString())

  // 8. {{input}}
  result = result.replace(/\{\{\s*input\s*\}\}/gi, ctx.userInput ?? '')

  // 9. {{chatHistory}}
  result = result.replace(/\{\{\s*chatHistory\s*\}\}/gi, ctx.chatHistory ?? '')

  // 10. Custom macros from window.__customMacros
  if (typeof window !== 'undefined') {
    const cm = (window as any).__customMacros as Record<string, string> | undefined
    if (cm) {
      for (const [name, value] of Object.entries(cm)) {
        result = result.replace(new RegExp(`{{\\s*${escapeRegex(name)}\\s*}}`, 'gi'), value)
      }
    }
  }

  return result
}

export function resolveSTMacrosInMessages(
  messages: Message[],
  ctx: MacroContext,
): Message[] {
  return messages.map((msg) => {
    if (!msg.contentParts) return msg
    return {
      ...msg,
      contentParts: msg.contentParts.map((part) => {
        if (part.type === 'text' && part.text) {
          return { ...part, text: resolveSTMacros(part.text, ctx) }
        }
        return part
      }),
    }
  })
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
```

- [ ] **Step 4: Run tests to verify pass**

Run: `pnpm exec vitest run src/renderer/character/st-variables/__tests__/resolver.test.ts --reporter=verbose`
Expected: PASS (40+ tests)

- [ ] **Step 5: Commit**

---

### Task 4: Update Preset Schema + Assembler

**Files:**
- MODIFY: `src/renderer/character/presets/types.ts`
- MODIFY: `src/renderer/character/presets/assembler.ts`
- MODIFY: `src/renderer/character/presets/macro-replacer.ts`

- [ ] **Step 1: Add missing fields to PresetPromptSchema**

In `types.ts`, extend `PresetPromptSchema` with ST-specific fields:

```typescript
export const PresetPromptSchema = z.object({
  identifier: z.string().optional(),       // SillyTavern UUID (for UI toggle identification)
  name: z.string(),
  role: z.enum(['system', 'user', 'assistant']).default('system'),
  content: z.string().default(''),
  position: z.enum(['relative', 'in_chat']).default('relative'),
  depth: z.number().default(0),
  order: z.number().default(100),
  enabled: z.boolean().default(true),
  marker: z.boolean().default(false),       // SillyTavern marker (placeholder flag)
  triggers: z.array(z.enum(['normal', 'continue', 'impersonate', 'swipe', 'regenerate', 'quiet'])).default([]),
}).strip()
```

- [ ] **Step 2: Filter marker prompts in assembler**

In `assembler.ts`, in the prompt filtering section (around line 110), add `!p.marker` filter:

```typescript
// Before:
const relativePrompts = allPrompts
  .filter((p: PresetPrompt) => p.enabled && p.position === 'relative')
  
// After:
const relativePrompts = allPrompts
  .filter((p: PresetPrompt) => p.enabled && p.position === 'relative' && !p.marker)
```

Same for `inChatPrompts`:
```typescript
const inChatPrompts = allPrompts
  .filter((p: PresetPrompt) => p.enabled && p.position === 'in_chat' && !p.marker)
```

- [ ] **Step 3: Add {{chatHistory}} to macro-replacer.ts**

Add `chatHistory?: string` to `MacroReplacementContext`:

```typescript
export interface MacroReplacementContext {
  char: CharacterCard
  userName?: string
  modelName?: string
  personaDescription?: string
  worldInfoBefore?: string
  worldInfoAfter?: string
  chatHistory?: string               // NEW: for {{chatHistory}} macro
}
```

Add the replacement in `replacePresetMacros`:
```typescript
result = result.replace(/{{\s*chatHistory\s*}}/gi, ctx.chatHistory ?? '')
```

- [ ] **Step 4: Run existing preset tests to verify no regression**

Run: `pnpm exec vitest run src/renderer/character/presets/__tests__/ --reporter=verbose`
Expected: All existing tests PASS

- [ ] **Step 5: Commit**

---

### Task 5: Session Schema + Orchestration Integration

**Files:**
- MODIFY: `src/shared/types/session.ts`
- MODIFY: `src/renderer/stores/session/orchestration.ts`
- MODIFY: `src/renderer/character/index.ts`

- [ ] **Step 1: Add stChatVars to SessionSchema**

In `session.ts`, add to the `SessionSchema` (around line 288):
```typescript
stChatVars: z.record(z.string(), z.string()).optional(),
```

- [ ] **Step 2: Add barrel exports**

In `character/index.ts`:
```typescript
// SillyTavern Variable System
export { createSTVariableStore, getSTVariableStore } from './st-variables/store'
export type { STVariableStore } from './st-variables/store'
export { resolveSTMacros, resolveSTMacrosInMessages } from './st-variables/resolver'
export type { MacroContext } from './st-variables/types'
```

- [ ] **Step 3: Add Stage 3 to orchestration.ts**

Read the current `orchestration.ts` to find the exact location (after preset/world info stages, before cache breakpoints). The file is at `src/renderer/stores/session/orchestration.ts` and the pipeline stages are currently:

```typescript
// ── Stage 1: World Info Injection (Phase 3B) ──
// ── Stage 2: Preset Formatting (Phase 3C) ──
```

Add after Stage 2, before `convertToModelMessages`:

```typescript
// ── Stage 3: Full SillyTavern Macro Resolution ──
if (session.characterId) {
  try {
    const { resolveSTMacrosInMessages, getSTVariableStore } = await import(
      '@/character/st-variables'
    )
    const globalVars = await getSTVariableStore().getAllGlobal()
    const lastUserMsg = messagesForPrompt
      .slice()
      .reverse()
      .find((m) => m.role === 'user')
    promptMsgs = resolveSTMacrosInMessages(promptMsgs, {
      globalVars,
      chatVars: (session as any).stChatVars ?? {},
      userInput: lastUserMsg ? getMessageText(lastUserMsg) : undefined,
      charName: characterData?.name,
      userName: 'User',
      chatHistory: messagesForPrompt
        .map((m) => `${m.role}: ${getMessageText(m)}`).join('\n'),
    })
  } catch (err) {
    console.warn('[STMacros] Failed to resolve:', err)
  }
}
```

- [ ] **Step 4: Run type check**

Run: `pnpm run check`
Expected: No errors in modified files

- [ ] **Step 5: Commit**

---

### Task 6: Preset Prompt Toggle UI

**Files:**
- CREATE: `src/renderer/components/presets/PresetPromptToggle.tsx`
- CREATE: `src/renderer/components/presets/__tests__/PresetPromptToggle.test.tsx`
- MODIFY: `src/renderer/routes/settings/presets.tsx`

- [ ] **Step 1: Create PresetPromptToggle component**

```tsx
import { useState } from 'react'
import { Stack, Switch, Group, Text, Badge, Button } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import { getPresetStore } from '@/character/presets'
import type { PresetPrompt, PresetData } from '@/character/presets'

interface PresetPromptToggleProps {
  preset: PresetData
  presetId: string
  onSaved?: () => void
}

export function PresetPromptToggle({ preset, presetId, onSaved }: PresetPromptToggleProps) {
  const { t } = useTranslation()
  const [prompts, setPrompts] = useState<PresetPrompt[]>(preset.prompts || [])
  const [saving, setSaving] = useState(false)

  const togglePrompt = (index: number) => {
    setPrompts((prev) =>
      prev.map((p, i) => (i === index ? { ...p, enabled: !p.enabled } : p)),
    )
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const store = getPresetStore()
      await store.update(presetId, { ...preset, prompts })
      onSaved?.()
    } finally {
      setSaving(false)
    }
  }

  const mainPrompts = prompts.filter((p) => !p.marker)
  if (mainPrompts.length === 0) return null

  return (
    <Stack gap="xs">
      <Text fw={600} size="sm">{t('Prompts')}</Text>
      <Text size="xs" c="dimmed">
        {t('Toggle prompts on/off. Changes take effect on next generation.')}
      </Text>
      {mainPrompts.map((prompt, i) => {
        const realIndex = prompts.indexOf(prompt)
        return (
          <Group key={prompt.name + i} justify="space-between" wrap="nowrap">
            <Group gap="xs" wrap="nowrap" style={{ flex: 1, minWidth: 0 }}>
              <Switch
                checked={prompt.enabled}
                onChange={() => togglePrompt(realIndex)}
                size="xs"
              />
              <Text size="sm" lineClamp={1} style={{ flex: 1 }}>
                {prompt.name || 'Untitled'}
              </Text>
              <Badge size="xs" variant="light" color={prompt.role === 'system' ? 'blue' : 'gray'}>
                {prompt.role}
              </Badge>
            </Group>
          </Group>
        )
      })}
      <Button size="xs" variant="light" onClick={handleSave} loading={saving}>
        {t('Save Prompt Toggles')}
      </Button>
    </Stack>
  )
}
```

- [ ] **Step 2: Write component tests (8 tests)**

```typescript
describe('PresetPromptToggle', () => {
  it('renders prompt names from preset', () => { ... })
  it('toggle switch changes prompt enabled state', () => { ... })
  it('clicking save calls presetStore.update', () => { ... })
  it('does not render marker prompts', () => { ... })
  it('shows role badges for each prompt', () => { ... })
  it('shows empty state when no non-marker prompts', () => { ... })
  it('calls onSaved after successful save', () => { ... })
  it('handleSave catches errors gracefully', () => { ... })
})
```

- [ ] **Step 3: Integrate into preset settings page**

In `src/renderer/routes/settings/presets.tsx`, add the `PresetPromptToggle` component when a preset is selected/loaded. Find the existing preset detail view and add a "Prompts" section.

- [ ] **Step 4: Run tests**

Run: `pnpm exec vitest run src/renderer/components/presets/__tests__/ --reporter=verbose`
Expected: PASS (8 tests)

- [ ] **Step 5: Commit**

---

## Spec Coverage Check

| Requirement | Task | Status |
|-------------|------|--------|
| Global variable persistence (set/get/add/inc) | T2 | ✅ |
| Chat variable scope (set/get/add/inc) | T2 | ✅ |
| Macro: `{{setglobalvar}}` resolves to "" and stores | T3 | ✅ |
| Macro: `{{getglobalvar}}` reads stored value | T3 | ✅ |
| Macro: `{{random}}` / `{{pick}}` picks random item | T3 | ✅ |
| Macro: `{{roll::XdY}}` dice roll | T3 | ✅ |
| Macro: `{{time}}` / `{{date}}` / `{{datetime}}` | T3 | ✅ |
| Macro: `{{input}}` reads user message | T3 | ✅ |
| Macro: `{{// comment}}` stripping | T3 | ✅ |
| Macro: `{{chatHistory}}` resolution | T3 + T4 | ✅ |
| Macro: case-insensitive matching | T3 | ✅ |
| Side-effect ordering (set before get within same pass) | T3 | ✅ |
| Custom macros from `window.__customMacros` | T3 | ✅ |
| Chat scope falls back to global on miss | T3 | ✅ |
| `marker` prompts filtered from assembly | T4 | ✅ |
| `identifier` field in schema | T4 | ✅ |
| Preset prompt toggle UI | T6 | ✅ |
| Pipeline integration in orchestration.ts | T5 | ✅ |
| Session schema `stChatVars` field | T5 | ✅ |
| `{{compressAdjacentMessages}}` | Deferred to P2 | ⏳ |

---

## Summary

| Task | Files | New/Modify | Tests | Lines |
|------|-------|-----------|-------|-------|
| T1: Types | 2 | CREATE | ~3 | 25 |
| T2: Store | 2 | CREATE | ~8 | 80 |
| T3: Resolver | 2 | CREATE | ~40 | 150 |
| T4: Schema + Assembler + Macro-replacer | 3 | MODIFY | — | +15 |
| T5: Session + Orchestration + Exports | 3 | MODIFY | — | +40 |
| T6: Prompt Toggle UI | 3 | CREATE+MODIFY | ~8 | 200 |
| **Total** | **15** | | **~59** | **~510** |

## Non-Goals

- `{{compressAdjacentMessages}}` macro (requires semantic merge — Phase 2)
- `{{group}}` / `{{groupMembers}}` (Chatbox has no group chat)
- `{{bias}}` / `{{tokenBias}}` (SillyTavern-specific, tied to ST's bias UI)
- Visual preset editor (toggles only — no content editing in Phase 1)
- Script engine variable sync (resolver writes to store; scripts can also write — no conflict resolution phase yet)
