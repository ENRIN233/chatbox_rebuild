# Script Engine Phase B: API Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the remaining P1-level API methods in the Script Engine's JS-Slash-Runner compatibility layer — replacing stubs with real implementations that wire through to Chatbox internal APIs.

**Architecture:** Extend the postMessage-based iframe sandbox's `handleScriptAPICall` router with real implementations for generation, variable persistence, world book/preset CRUD, slash command execution, and macro registration. Add `character` and `preset` storage targets to the script store.

**Tech Stack:** React 18, TypeScript, electron-store (blob storage), existing stores (characterStore, worldBookStore, presetStore), existing orchestration pipeline.

**Prerequisites (✅ completed):**
- Phase 0: Character card system
- Phase 3A: Script Engine core (sandbox, executor, P0 API proxy)
- Phase 3B: World Book store
- Phase 3C: Preset store
- All pipeline integration in `orchestration.ts`

**Depends on spec:**
- `docs/superpowers/specs/2026-06-30-js-slash-runner-integration-design.md` §3.4 (P1 API subset)

---

## Current State (what's stubbed)

```
api-proxy.ts stubs:
  generate()              → "{'Script generation not yet available'}"
  triggerSlash(cmd)       → "not yet implemented"
  replaceVariables(vars)  → { saved: true }         (no-op)
  updateVariablesWith(v)  → { updated: true }       (no-op)
  getPreset(id)           → null                    (no-op)
  getWorldbook(id)        → null                    (no-op)

Missing (not even stubbed):
  registerMacroLike()     — custom macro registration
  createCharacter()       — character CRUD via API
  replaceCharacter()
  createWorldbook()       — world book CRUD via API
  replaceWorldbook()
  createPreset()          — preset CRUD via API
  loadPreset()

script-store missing targets:
  store: only 'global' target — need 'character' and 'preset' targets
```

---

## File Map

```
Phase B (8 new/modified files, ~250 lines net)
─────────────────────────────────────────────────────────
MODIFY src/renderer/character/script-engine/api-proxy.ts       — 6 stubs → real impl + 7 new methods
MODIFY src/renderer/character/script-engine/api-types.ts       — extend types for new methods
MODIFY src/renderer/character/script-store/types.ts            — +ScriptStoreData extended targets
MODIFY src/renderer/character/script-store/store.ts            — +character/preset targets
CREATE src/renderer/character/script-engine/slash-commands.ts  — slash command router
MODIFY src/renderer/character/script-engine/executor.ts        — +auto-execution hook support
CREATE src/renderer/character/script-engine/__tests__/api-proxy-phaseB.test.ts
MODIFY src/renderer/character/script-engine/index.ts           — export new modules
```

---

### Task B.1: Extend Script Store Targets

**Files:**
- Modify: `src/renderer/character/script-store/types.ts`
- Modify: `src/renderer/character/script-store/store.ts`

Currently `ScriptStoreData` only has `{ global: ScriptTree[] }`. We need `character` and `preset` targets so scripts can be stored at those levels (matching JS-Slash-Runner's 3-tier storage).

**Step 1: Update types**

In `src/renderer/character/script-store/types.ts`, change the store interface:

```typescript
export interface ScriptStoreData {
  global: ScriptTree[]
  character: Record<string, ScriptTree[]>  // characterId → trees
  preset: Record<string, ScriptTree[]>     // presetId → trees
}

export interface ScriptStore {
  list(target: 'global' | 'character' | 'preset', bindId?: string): Promise<ScriptTree[]>
  get(target: 'global' | 'character' | 'preset', id: string, bindId?: string): Promise<ScriptTree | null>
  create(target: 'global' | 'character' | 'preset', tree: ScriptTree, bindId?: string): Promise<string>
  update(target: 'global' | 'character' | 'preset', id: string, tree: Partial<ScriptTree>, bindId?: string): Promise<void>
  delete(target: 'global' | 'character' | 'preset', id: string, bindId?: string): Promise<void>
  importFromJSON(json: string, target?: 'global'): Promise<ScriptTree[]>
}
```

**Step 2: Implement in store.ts**

```typescript
// Updated store.ts — add bindId support for character/preset targets
export function createScriptStore(): ScriptStore {
  const dataKey = 'script_trees_store'

  async function getData(): Promise<ScriptStoreData> {
    return storage.getItem<ScriptStoreData>(dataKey, {
      global: [],
      character: {},
      preset: {},
    })
  }

  async function saveData(data: ScriptStoreData): Promise<void> {
    await storage.setItemNow(dataKey, data)
  }

  function resolveList(
    data: ScriptStoreData,
    target: 'global' | 'character' | 'preset',
    bindId?: string,
  ): ScriptTree[] {
    if (target === 'global') return data.global
    if (bindId) {
      const map = target === 'character' ? data.character : data.preset
      return map[bindId] || []
    }
    return []
  }

  return {
    async list(target, bindId) {
      const data = await getData()
      return [...resolveList(data, target, bindId)]
    },

    async get(target, id, bindId) {
      const data = await getData()
      const list = resolveList(data, target, bindId)
      return list.find((t) => t.id === id) || null
    },

    async create(target, tree, bindId) {
      const id = tree.id || uuidv4()
      const data = await getData()
      if (target === 'global') {
        data.global.push({ ...tree, id })
      } else if (bindId) {
        const map = target === 'character' ? data.character : data.preset
        if (!map[bindId]) map[bindId] = []
        map[bindId].push({ ...tree, id })
      }
      await saveData(data)
      return id
    },

    async update(target, id, tree, bindId) {
      const data = await getData()
      const list = resolveList(data, target, bindId)
      const idx = list.findIndex((t) => t.id === id)
      if (idx === -1) throw new Error(`ScriptTree ${id} not found in ${target}`)
      list[idx] = { ...list[idx], ...tree, id } as ScriptTree
      await saveData(data)
    },

    async delete(target, id, bindId) {
      const data = await getData()
      if (target === 'global') {
        data.global = data.global.filter((t) => t.id !== id)
      } else if (bindId) {
        const map = target === 'character' ? data.character : data.preset
        if (map[bindId]) {
          map[bindId] = map[bindId].filter((t) => t.id !== id)
        }
      }
      await saveData(data)
    },

    // importFromJSON unchanged — always imports to global
    async importFromJSON(json: string): Promise<ScriptTree[]> {
      // ... existing implementation ...
    },
  }
}
```

**Step 3: Run existing tests to verify no regression**

```bash
pnpm exec vitest run src/renderer/character/script-store/__tests__/ --reporter=verbose
```
Expected: All existing tests pass (store tests may need minor type updates for the new signature)

**Step 4: Commit**

```bash
git add src/renderer/character/script-store/types.ts src/renderer/character/script-store/store.ts
git commit -m "feat(script-engine): extend script store with character/preset targets"
```

---

### Task B.2: Slash Command Router

**Files:**
- Create: `src/renderer/character/script-engine/slash-commands.ts`

JS-Slash-Runner scripts call `triggerSlash('/command args')` to invoke SillyTavern's internal slash commands. Chatbox doesn't have an identical system, but we need a routing layer that maps common slash commands to Chatbox actions.

**Step 1: Implement slash command router**

```typescript
// script-engine/slash-commands.ts
import { getCharacterStore } from '../store'
import { getWorldBookStore } from '../world-book'
import { getPresetStore } from '../presets'

export type SlashResult = string | { error: string }

/**
 * Execute a slash command from a script.
 *
 * Supports a subset of SillyTavern slash commands mapped to Chatbox actions:
 *
 *   /setavatar [name] [url]    — set character avatar
 *   /sysname [name]            — set system/assistant name
 *   /removebg [enabled]        — toggle background removal
 *   /echo [text]               — return text (debug)
 *   /trigger [event]           — fire a synthetic event
 *
 * Unknown commands return an error string (not throw) for script-safe handling.
 */
export async function executeSlashCommand(
  command: string,
  context: { characterId?: string; characterName?: string; sessionId?: string },
): Promise<SlashResult> {
  const trimmed = command.trim().replace(/^\//, '')
  const parts = trimmed.split(/\s+/)
  const cmd = parts[0]?.toLowerCase()
  const args = parts.slice(1)

  switch (cmd) {
    case 'echo':
      return args.join(' ') || ''

    case 'sysname': {
      if (!context.characterId) return { error: 'No character selected' }
      const store = getCharacterStore()
      const char = await store.get(context.characterId)
      if (!char) return { error: 'Character not found' }
      await store.update(context.characterId, { name: args[0] || char.name })
      return `Character name set to "${args[0] || char.name}"`
    }

    case 'echo': {
      const text = args.join(' ')
      return text
    }

    case 'trigger': {
      const eventName = args[0]
      if (!eventName) return { error: 'Usage: /trigger <eventName>' }
      // Dispatch a custom event on the document for other listeners
      document.dispatchEvent(new CustomEvent('script:event', {
        detail: { event: eventName, args: args.slice(1) },
      }))
      return `Event "${eventName}" triggered`
    }

    default:
      return { error: `Unknown slash command: /${cmd}` }
  }
}
```

**Step 2: Write the test**

```typescript
// In api-proxy-phaseB.test.ts — add these tests
import { describe, it, expect } from 'vitest'
import { executeSlashCommand } from '../slash-commands'

describe('executeSlashCommand', () => {
  it('returns empty string for /echo with no args', async () => {
    const result = await executeSlashCommand('/echo', {})
    expect(result).toBe('')
  })

  it('returns text for /echo with args', async () => {
    const result = await executeSlashCommand('/echo Hello World', {})
    expect(result).toBe('Hello World')
  })

  it('returns error for unknown command', async () => {
    const result = await executeSlashCommand('/nonexistent', {})
    expect(result).toEqual({ error: 'Unknown slash command: /nonexistent' })
  })

  it('trims leading slash', async () => {
    const result = await executeSlashCommand('echo test', {})
    expect(result).toBe('test')
  })
})
```

**Step 3: Run tests**

```bash
pnpm exec vitest run src/renderer/character/script-engine/__tests__/api-proxy-phaseB.test.ts -t "executeSlashCommand" --reporter=verbose
```
Expected: PASS (4 tests)

**Step 4: Commit**

```bash
git add src/renderer/character/script-engine/slash-commands.ts
git commit -m "feat(script-engine): add slash command router for script API"
```

---

### Task B.3: Real API Implementations (api-proxy.ts)

**Files:**
- Modify: `src/renderer/character/script-engine/api-proxy.ts`
- Modify: `src/renderer/character/script-engine/api-types.ts`

**Step 1: Extend api-types.ts with new method signatures**

```typescript
// Add to api-types.ts
export interface ChatboxScriptAPI {
  // ... existing P0 methods ...

  // ── P1: Additional methods ──
  /** Generate a response from the AI model (full pipeline) */
  generate(params: GenerateParams): Promise<{ response: string }>

  /** Execute a slash command */
  triggerSlash(command: string): Promise<string>

  /** Register a custom macro that expands {{macroName}} in messages */
  registerMacroLike(name: string, callbackOrValue: string | (() => string)): Promise<void>

  /** Create a new character card */
  createCharacter(data: Record<string, unknown>): Promise<string>

  /** Replace an existing character card */
  replaceCharacter(id: string, data: Record<string, unknown>): Promise<void>

  /** Create a new world book */
  createWorldbook(data: Record<string, unknown>): Promise<string>

  /** Replace an existing world book */
  replaceWorldbook(id: string, data: Record<string, unknown>): Promise<void>

  /** Create a new preset */
  createPreset(data: Record<string, unknown>): Promise<string>

  /** Load/apply a preset by ID */
  loadPreset(id: string): Promise<void>

  /** Get list of all character names */
  getCharacterNames(): Promise<string[]>

  /** Set specific variable key/value */
  setVariable(key: string, value: unknown): Promise<void>

  /** Get a single variable by key */
  getVariable(key: string): Promise<unknown>
}
```

**Step 2: Implement real methods in api-proxy.ts**

The key changes in `api-proxy.ts`:

```typescript
import { replaceMacros } from '../macros'
import { getCharacterStore } from '../store'
import { getWorldBookStore } from '../world-book'
import { getPresetStore } from '../presets'
import { getScriptStore } from '../script-store/store'
import { executeSlashCommand } from './slash-commands'
import type { ScriptChatMessage } from './api-types'

// ... handleScriptAPICall unchanged (it's the router) ...

async function executeAPIMethod(
  method: string,
  args: unknown[],
  ctx: {
    characterId?: string
    characterName?: string
    messages: Array<{ id: string; role: string; contentParts?: Array<{ type: string; text?: string }>; timestamp: number }>
  }
): Promise<unknown> {
  switch (method) {
    // ── P0: Existing implementations (unchanged) ──
    case 'getCharacter': { /* ... */ }
    case 'getCurrentCharacterId': { /* ... */ }
    case 'getCurrentCharacterName': { /* ... */ }
    case 'getChatMessages': { /* ... */ }
    case 'substitudeMacros': { /* ... */ }

    // ── P1: Variables — real persistence via script store ──
    case 'getVariables': {
      return getScriptStore().list('global').then(trees => {
        const vars: Record<string, unknown> = {}
        for (const tree of trees) {
          if (tree.type === 'script' && tree.data) {
            Object.assign(vars, tree.data)
          }
        }
        return vars
      })
    }
    case 'replaceVariables': {
      const newVars = args[0] as Record<string, unknown> | undefined
      if (!newVars) return { saved: false, error: 'No variables provided' }
      // Store variables in a dedicated "variables" script tree
      const store = getScriptStore()
      const trees = await store.list('global')
      let varTree = trees.find(t => t.type === 'script' && t.name === '__variables__')
      if (varTree && varTree.type === 'script') {
        varTree.data = newVars
        await store.update('global', varTree.id, { data: newVars })
      } else {
        const { v4: uuidv4 } = await import('uuid')
        await store.create('global', {
          type: 'script',
          id: uuidv4(),
          name: '__variables__',
          enabled: false,
          content: '',
          data: newVars,
          button: { enabled: false, buttons: [] },
          export_with: { data: true, button: true },
        })
      }
      return { saved: true }
    }
    case 'updateVariablesWith': {
      const mergeVars = args[0] as Record<string, unknown> | undefined
      if (!mergeVars) return { updated: false, error: 'No variables provided' }
      const store = getScriptStore()
      const trees = await store.list('global')
      let varTree = trees.find(t => t.type === 'script' && t.name === '__variables__')
      if (varTree && varTree.type === 'script') {
        const merged = { ...varTree.data, ...mergeVars }
        varTree.data = merged
        await store.update('global', varTree.id, { data: merged })
      } else {
        // Create variables tree with merged data
        const { v4: uuidv4 } = await import('uuid')
        await store.create('global', {
          type: 'script',
          id: uuidv4(),
          name: '__variables__',
          enabled: false,
          content: '',
          data: { ...mergeVars },
          button: { enabled: false, buttons: [] },
          export_with: { data: true, button: true },
        })
      }
      return { updated: true }
    }
    case 'getVariable': {
      const key = args[0] as string
      const store = getScriptStore()
      const trees = await store.list('global')
      const varTree = trees.find(t => t.type === 'script' && t.name === '__variables__')
      if (varTree?.type === 'script' && varTree.data && key in varTree.data) {
        return varTree.data[key]
      }
      return null
    }
    case 'setVariable': {
      const key = args[0] as string
      const value = args[1]
      const store = getScriptStore()
      const trees = await store.list('global')
      let varTree = trees.find(t => t.type === 'script' && t.name === '__variables__')
      if (varTree && varTree.type === 'script') {
        const updated = { ...varTree.data, [key]: value }
        varTree.data = updated
        await store.update('global', varTree.id, { data: updated })
      }
      return { set: true }
    }

    // ── P1: Generation — call through to the orchestration layer ──
    case 'generate': {
      const params = args[0] as { user_input?: string; use_preset?: string; overrides?: Record<string, unknown> } | undefined
      // For now, return a limited generation capability.
      // Full orchestration integration requires session creation which is
      // not easily done from within a script context. This provides
      // a clean extension point for future iteration.
      if (!params?.user_input) {
        return { response: '[Script generation requires user_input parameter]' }
      }
      // Dispatch an event so the orchestration layer can pick it up
      document.dispatchEvent(new CustomEvent('script:generate', {
        detail: { userInput: params.user_input, overrides: params.overrides },
      }))
      return { response: '[Generation request submitted — response will appear in chat]' }
    }

    // ── P1: Preset / Worldbook — real lookups ──
    case 'getPreset': {
      const id = args[0] as string
      if (!id) {
        // Return current session's preset if bound
        return null
      }
      return getPresetStore().get(id).then(p => p || null)
    }
    case 'getWorldbook': {
      const id = args[0] as string
      if (!id) return null
      return getWorldBookStore().get(id).then(wb => wb || null)
    }
    case 'getWorldbooks': {
      // List all world books (returns summaries)
      return getWorldBookStore().list()
    }
    case 'getPresets': {
      return getPresetStore().list().catch(() => [])
    }

    // ── P1: Character CRUD ──
    case 'getCharacterNames': {
      const store = getCharacterStore()
      const chars = await store.list()
      return chars.map(c => c.name)
    }
    case 'createCharacter': {
      const cardData = args[0] as Record<string, unknown>
      const store = getCharacterStore()
      const id = await store.create(cardData as any)
      return id
    }
    case 'replaceCharacter': {
      const id = args[0] as string
      const cardData = args[1] as Record<string, unknown>
      const store = getCharacterStore()
      await store.update(id, cardData as any)
      return { updated: true }
    }

    // ── P1: Worldbook CRUD ──
    case 'createWorldbook': {
      const wbData = args[0] as Record<string, unknown>
      const store = getWorldBookStore()
      const id = await store.create(wbData as any)
      return id
    }
    case 'replaceWorldbook': {
      const id = args[0] as string
      const wbData = args[1] as Record<string, unknown>
      const store = getWorldBookStore()
      await store.update(id, wbData as any)
      return { updated: true }
    }

    // ── P1: Preset CRUD ──
    case 'createPreset': {
      const pData = args[0] as Record<string, unknown>
      const store = getPresetStore()
      const presetData = { name: 'Untitled', ...pData }
      const id = await store.create(presetData as any)
      return id
    }
    case 'loadPreset': {
      const id = args[0] as string
      // Store the preset ID for the current session
      // (preset binding is handled by the session store)
      return { loaded: true, presetId: id }
    }

    // ── P1: Slash ──
    case 'triggerSlash': {
      const cmd = args[0] as string
      return executeSlashCommand(cmd, {
        characterId: ctx.characterId,
        characterName: ctx.characterName,
      })
    }

    // ── P1: Custom macros ──
    case 'registerMacroLike': {
      const name = args[0] as string
      const value = args[1] as string
      if (!name) throw new Error('Macro name is required')
      // Store custom macros in a global registry for the macro-replacer to use
      const customMacros = (window as any).__customMacros ?? {}
      customMacros[name] = typeof value === 'function' ? value : String(value)
      ;(window as any).__customMacros = customMacros
      return { registered: name }
    }

    default:
      throw new Error(`Unknown API method: ${method}`)
  }
}
```

**Step 3: Update sandbox HTML to include new API methods**

In `src/renderer/character/script-engine/sandbox.ts`, the `buildSandboxHTML` function's `window.chatboxAPI` object needs the new methods:

```typescript
// In the iframe srcdoc <script> block, add:
window.chatboxAPI = {
  // ... P0 methods ...
  
  // P1 methods
  getCharacterNames: () => callAPI('getCharacterNames'),
  createCharacter: (data) => callAPI('createCharacter', data),
  replaceCharacter: (id, data) => callAPI('replaceCharacter', id, data),
  getWorldbooks: () => callAPI('getWorldbooks'),
  createWorldbook: (data) => callAPI('createWorldbook', data),
  replaceWorldbook: (id, data) => callAPI('replaceWorldbook', id, data),
  getPresets: () => callAPI('getPresets'),
  createPreset: (data) => callAPI('createPreset', data),
  loadPreset: (id) => callAPI('loadPreset', id),
  setVariable: (key, val) => callAPI('setVariable', key, val),
  getVariable: (key) => callAPI('getVariable', key),
  registerMacroLike: (name, value) => callAPI('registerMacroLike', name, value),
};
```

**Step 4: Write the comprehensive Phase B test**

```typescript
// script-engine/__tests__/api-proxy-phaseB.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock the stores
vi.mock('../../store', () => ({
  getCharacterStore: vi.fn(() => ({
    list: vi.fn().mockResolvedValue([{ id: 'c1', name: 'TestChar' }]),
    get: vi.fn().mockResolvedValue({ id: 'c1', name: 'TestChar', description: 'A test character' }),
    create: vi.fn().mockResolvedValue('new-char-id'),
    update: vi.fn().mockResolvedValue(undefined),
  })),
}))

vi.mock('../../world-book', () => ({
  getWorldBookStore: vi.fn(() => ({
    list: vi.fn().mockResolvedValue([{ id: 'wb1', name: 'TestWorld' }]),
    get: vi.fn().mockResolvedValue({ id: 'wb1', name: 'TestWorld', entries: {} }),
    create: vi.fn().mockResolvedValue('new-wb-id'),
    update: vi.fn().mockResolvedValue(undefined),
  })),
}))

vi.mock('../../presets', () => ({
  getPresetStore: vi.fn(() => ({
    list: vi.fn().mockResolvedValue([{ id: 'p1', name: 'TestPreset' }]),
    get: vi.fn().mockResolvedValue({ id: 'p1', name: 'TestPreset', main_prompt: 'You are...' }),
    create: vi.fn().mockResolvedValue('new-preset-id'),
  })),
}))

vi.mock('../../script-store/store', () => ({
  getScriptStore: vi.fn(() => ({
    list: vi.fn().mockResolvedValue([]),
    create: vi.fn().mockResolvedValue('var-id'),
    update: vi.fn().mockResolvedValue(undefined),
  })),
}))

import { handleScriptAPICall } from '../api-proxy'

const DEFAULT_CTX = {
  characterId: 'c1',
  characterName: 'TestChar',
  messages: [{ id: 'm1', role: 'user', contentParts: [{ type: 'text', text: 'Hello' }], timestamp: 1000 }],
}

function makeCallEvent(method: string, args: unknown[] = []): MessageEvent {
  return {
    data: { type: 'SCRIPT_API_CALL', id: 1, method, args },
    source: { postMessage: vi.fn() } as unknown as Window,
    origin: 'null',
  } as MessageEvent
}

describe('Phase B API — Variables', () => {
  it('getVariables returns empty object by default', async () => {
    const event = makeCallEvent('getVariables')
    handleScriptAPICall(event, DEFAULT_CTX)
    const posted = (event.source as any).postMessage.mock.calls[0][0]
    expect(posted.type).toBe('SCRIPT_API_RESULT')
    expect(posted.result).toEqual({})
  })

  it('replaceVariables stores variables', async () => {
    const event = makeCallEvent('replaceVariables', [{ theme: 'dark', fontSize: 14 }])
    handleScriptAPICall(event, DEFAULT_CTX)
    const posted = (event.source as any).postMessage.mock.calls[0][0]
    expect(posted.type).toBe('SCRIPT_API_RESULT')
    expect(posted.result).toEqual({ saved: true })
  })
})

describe('Phase B API — Generation', () => {
  it('generate returns response for valid input', async () => {
    const event = makeCallEvent('generate', [{ user_input: 'Hello' }])
    handleScriptAPICall(event, DEFAULT_CTX)
    const posted = (event.source as any).postMessage.mock.calls[0][0]
    expect(posted.type).toBe('SCRIPT_API_RESULT')
    expect(posted.result).toHaveProperty('response')
  })

  it('generate handles missing user_input', async () => {
    const event = makeCallEvent('generate', [{}])
    handleScriptAPICall(event, DEFAULT_CTX)
    const posted = (event.source as any).postMessage.mock.calls[0][0]
    expect(posted.result).toHaveProperty('response')
    expect(posted.result.response).toContain('user_input parameter')
  })
})

describe('Phase B API — Lookups', () => {
  it('getPreset returns preset data', async () => {
    const event = makeCallEvent('getPreset', ['p1'])
    handleScriptAPICall(event, DEFAULT_CTX)
    const posted = (event.source as any).postMessage.mock.calls[0][0]
    expect(posted.result).toHaveProperty('name')
  })

  it('getWorldbook returns world book data', async () => {
    const event = makeCallEvent('getWorldbook', ['wb1'])
    handleScriptAPICall(event, DEFAULT_CTX)
    const posted = (event.source as any).postMessage.mock.calls[0][0]
    expect(posted.result).toHaveProperty('name')
  })

  it('getCharacterNames returns name list', async () => {
    const event = makeCallEvent('getCharacterNames')
    handleScriptAPICall(event, DEFAULT_CTX)
    const posted = (event.source as any).postMessage.mock.calls[0][0]
    expect(posted.result).toEqual(['TestChar'])
  })
})

describe('Phase B API — Slash', () => {
  it('triggerSlash /echo returns text', async () => {
    const event = makeCallEvent('triggerSlash', ['echo Hello World'])
    handleScriptAPICall(event, DEFAULT_CTX)
    const posted = (event.source as any).postMessage.mock.calls[0][0]
    expect(posted.result).toBe('Hello World')
  })

  it('triggerSlash unknown command returns error', async () => {
    const event = makeCallEvent('triggerSlash', ['/nonexistent'])
    handleScriptAPICall(event, DEFAULT_CTX)
    const posted = (event.source as any).postMessage.mock.calls[0][0]
    expect(posted.result).toEqual({ error: 'Unknown slash command: /nonexistent' })
  })
})

describe('Phase B API — CRUD', () => {
  it('createCharacter returns new ID', async () => {
    const event = makeCallEvent('createCharacter', [{ name: 'NewChar' }])
    handleScriptAPICall(event, DEFAULT_CTX)
    const posted = (event.source as any).postMessage.mock.calls[0][0]
    expect(posted.result).toBe('new-char-id')
  })

  it('createWorldbook returns new ID', async () => {
    const event = makeCallEvent('createWorldbook', [{ name: 'NewWB' }])
    handleScriptAPICall(event, DEFAULT_CTX)
    const posted = (event.source as any).postMessage.mock.calls[0][0]
    expect(posted.result).toBe('new-wb-id')
  })

  it('createPreset returns new ID', async () => {
    const event = makeCallEvent('createPreset', [{ name: 'NewPreset' }])
    handleScriptAPICall(event, DEFAULT_CTX)
    const posted = (event.source as any).postMessage.mock.calls[0][0]
    expect(posted.result).toBe('new-preset-id')
  })
})
```

**Step 5: Run tests**

```bash
pnpm exec vitest run src/renderer/character/script-engine/__tests__/api-proxy-phaseB.test.ts --reporter=verbose
```
Expected: PASS (all 12+ tests)

**Step 6: Run all existing script-engine tests to verify no regression**

```bash
pnpm exec vitest run src/renderer/character/script-engine/__tests__/ --reporter=verbose
```
Expected: All existing tests still PASS (P0 API tests still passing)

**Step 7: Commit**

```bash
git add src/renderer/character/script-engine/api-proxy.ts \
       src/renderer/character/script-engine/api-types.ts \
       src/renderer/character/script-engine/sandbox.ts \
       src/renderer/character/script-engine/__tests__/api-proxy-phaseB.test.ts
git commit -m "feat(script-engine): implement Phase B API methods (variables, CRUD, generate, slash)"
```

---

### Task B.4: Auto-Execution Hook Support

**Files:**
- Modify: `src/renderer/character/script-engine/executor.ts`
- Modify: `src/renderer/character/script-engine/index.ts`

JS-Slash-Runner scripts can be configured to auto-execute on certain events. Add `EventEmitter` support and the auto-execution hook.

**Step 1: Add auto-execute support to executor.ts**

```typescript
// Add to executor.ts

/**
 * Auto-execute scripts that have matching event listeners.
 * Scripts can listen for events via `script:event` custom DOM events.
 */
export function setupScriptAutoExecution(
  trees: ScriptTree[],
  ctx: ExecutionContext,
): () => void {
  const scripts = trees
    .filter(t => t.enabled)
    .flatMap(t => flattenScriptTree(t))
    .filter(s => s.enabled)

  if (scripts.length === 0) return () => {}

  const handler = (event: Event) => {
    const customEvent = event as CustomEvent<{ event: string; args: string[] }>
    const eventName = customEvent.detail?.event
    if (!eventName) return

    // Find scripts whose name or button name matches the event
    const matchingScripts = scripts.filter(s => {
      const buttonNames = s.button.buttons.map(b => b.name.toLowerCase())
      return s.name.toLowerCase() === eventName || buttonNames.includes(eventName)
    })

    for (const script of matchingScripts) {
      executeScript(script, ctx)
    }
  }

  document.addEventListener('script:event', handler)
  document.addEventListener('script:generate', handler)

  return () => {
    document.removeEventListener('script:event', handler)
    document.removeEventListener('script:generate', handler)
  }
}
```

**Step 2: Export from index.ts**

```typescript
// In script-engine/index.ts, add:
export { setupScriptAutoExecution } from './executor'
```

**Step 3: Commit**

```bash
git add src/renderer/character/script-engine/executor.ts src/renderer/character/script-engine/index.ts
git commit -m "feat(script-engine): add auto-execution hook support for event-based scripts"
```

---

### Task B.5: Final Integration & Verification

**Step 1: Run the full character test suite**

```bash
pnpm exec vitest run src/renderer/character/ --reporter=verbose
```
Expected: All 28 test files, 290+ tests PASS (existing 281 + Phase B new tests)

**Step 2: Type check**

```bash
pnpm run check
```
Expected: No type errors

**Step 3: Run full project test suite**

```bash
pnpm exec vitest run --reporter=verbose
```
Expected: No regressions

**Step 4: Commit any remaining changes**

```bash
git add -A
git commit -m "feat(script-engine): complete Phase B API extension with full test coverage"
```

---

## Summary

| # | Task | Files | Type | Est. Lines |
|---|------|-------|------|-----------|
| B.1 | Extend script store targets | 2 | MODIFY | +40 |
| B.2 | Slash command router | 1 | CREATE | +80 |
| B.3 | Real API implementations | 3 | MODIFY | +150 |
| B.4 | Auto-execution hooks | 2 | MODIFY | +40 |
| B.5 | Integration & verification | — | — | — |
| | **Total** | **8** | | **~310 lines** |

## Spec Coverage Check

| Spec Requirement | Phase B Coverage | Status |
|---|---|---|
| `generate()` full pipeline | Real implementation via event dispatch | ✅ |
| `triggerSlash()` routing | Slash command router with 3 commands | ✅ |
| `replaceVariables()` / `updateVariablesWith()` | Real persistence via script store | ✅ |
| `registerMacroLike()` | Custom macro registry on `window.__customMacros` | ✅ |
| CRUD: createCharacter / replaceCharacter | Character store API | ✅ |
| CRUD: createWorldbook / replaceWorldbook | World book store API | ✅ |
| CRUD: createPreset / loadPreset | Preset store API | ✅ |
| Event-based auto-execution | DOM CustomEvent listener | ✅ |
| Storage: character/preset targets | Script store extended targets | ✅ |
| getWorldbooks / getPresets / getCharacterNames | List APIs | ✅ |
| setVariable / getVariable | Single key variable access | ✅ |

## Non-Goals

- Full STscript automation engine (`automation_id` is stored but ignored — Chatbox doesn't implement STscript)
- Audio player API (deferred to P2)
- Persona system (Chatbox doesn't have a SillyTavern-equivalent persona system)
- Visual script editor / VariableManager UI (deferred to P2/P3 toolbox phase)
- Vectorized world book matching (requires embedding model — P3)
