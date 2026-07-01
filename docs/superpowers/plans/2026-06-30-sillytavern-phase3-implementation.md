# SillyTavern Phase 3 — Comprehensive Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.
>
> **Depends on spec:**
> - `docs/superpowers/specs/2026-06-30-sillytavern-full-compatibility-design.md`
> - `docs/superpowers/specs/2026-06-30-js-slash-runner-integration-design.md`
> - `docs/superpowers/specs/2026-06-29-sillytavern-character-card-integration.md`
> - `docs/superpowers/specs/2026-06-29-gal-message-rendering-design.md`
>
> **Prerequisites (✅ completed):**
> - Phase 0: Character card system (types, parsers, context builder, store)
> - Phase 1: GAL message rendering (regex_scripts engine, GALRenderer)
> - Phase 2: Chat UI segmentation (splitChatUI, ChatUIPanel)

---

## Architecture Overview

```
                    ┌──────────────────────────┐
                    │   SillyTavern Character   │
                    │        Card (V2)          │
                    │  ├── character_book       │──→ Phase 3B: World Book
                    │  ├── extensions.regex_*   │──→ Phase 1 ✅ (GAL)
                    │  └── extensions.script_*  │──→ Phase 3A: Script Engine
                    └──────────────────────────┘
                              │
                    ┌──────────────────────────┐
                    │      Preset File (.json)  │──→ Phase 3C: Preset Import
                    │  ├── prompts[]            │
                    │  ├── format_templates     │
                    │  └── scripts[]            │
                    └──────────────────────────┘
                              │
                    ┌──────────────────────────┐
                    │  orchestration.ts         │
                    │  (Generation Pipeline)    │
                    │  ┌─────────────────────┐ │
                    │  │ ① buildContext      │ │
                    │  │ ② buildWorldContext │←── Phase 3B: inject world info
                    │  │ ③ buildCharContext  │←── Phase 0 ✅
                    │  │ ④ applyPresetFormat │←── Phase 3C: format prompt
                    │  │ ⑤ executeScripts    │←── Phase 3A: run JS scripts
                    │  │ ⑥ LLM call          │ │
                    │  └─────────────────────┘ │
                    └──────────────────────────┘
```

### Dependency Graph

```
Phase 3 is three INDEPENDENT subsystems — they can be implemented in parallel:

  Phase 3A: Script Engine ──── (no deps beyond Phase 0 ✅)
  Phase 3B: World Book  ────── (no deps beyond Phase 0 ✅, but needs orchestration.ts injection)
  Phase 3C: Preset Import ──── (no deps beyond Phase 0 ✅, but needs orchestration.ts injection)

  ┌─────────────────────────────────────────────────────────┐
  │                    Parallel Track                        │
  │  ┌─────────┐    ┌─────────┐    ┌─────────┐             │
  │  │Phase 3A │    │Phase 3B │    │Phase 3C │             │
  │  │15 files │    │18 files │    │12 files │             │
  │  │5 tests  │    │6 tests  │    │4 tests  │             │
  │  └────┬────┘    └────┬────┘    └────┬────┘             │
  │       │              │              │                   │
  │       └──────────────┼──────────────┘                   │
  │                      │                                  │
  │                      ▼                                  │
  │         Integration Task (Task X)                       │
  │         ─── orchestration.ts injection point ───        │
  │         3 fields + 3 pipeline stages                    │
  └─────────────────────────────────────────────────────────┘
```

---

## File Map (All Three Phases + Integration)

```
Phase 3A: Script Engine — 15 new files, 1 modified
─────────────────────────────────────────────────────
CREATE src/renderer/character/script-store/types.ts
CREATE src/renderer/character/script-store/store.ts
CREATE src/renderer/character/script-store/index.ts
CREATE src/renderer/character/script-engine/sandbox.ts
CREATE src/renderer/character/script-engine/api-proxy.ts
CREATE src/renderer/character/script-engine/api-types.ts
CREATE src/renderer/character/script-engine/executor.ts
CREATE src/renderer/character/script-engine/index.ts
CREATE src/renderer/components/script/ScriptButton.tsx
CREATE src/renderer/components/script/ScriptOutput.tsx
CREATE src/renderer/components/script/ScriptPanel.tsx
CREATE src/renderer/character/script-store/__tests__/types.test.ts
CREATE src/renderer/character/script-engine/__tests__/sandbox.test.ts
CREATE src/renderer/character/script-engine/__tests__/api-proxy.test.ts
CREATE src/renderer/components/script/__tests__/ScriptButton.test.tsx
MODIFY src/renderer/character/types.ts   — +script_trees in extensions schema
MODIFY src/renderer/character/index.ts    — +script store/engine exports

Phase 3B: World Book — 18 new files, 1 modified
─────────────────────────────────────────────────────
CREATE src/renderer/character/world-book/types.ts
CREATE src/renderer/character/world-book/parser.ts
CREATE src/renderer/character/world-book/matcher.ts
CREATE src/renderer/character/world-book/injector.ts
CREATE src/renderer/character/world-book/resolver.ts     — multi-source merge
CREATE src/renderer/character/world-book/store.ts
CREATE src/renderer/character/world-book/index.ts
CREATE src/renderer/character/world-book/__tests__/types.test.ts
CREATE src/renderer/character/world-book/__tests__/parser.test.ts
CREATE src/renderer/character/world-book/__tests__/matcher.test.ts
CREATE src/renderer/character/world-book/__tests__/injector.test.ts
CREATE src/renderer/character/world-book/__tests__/resolver.test.ts
CREATE src/renderer/character/world-book/__tests__/store.test.ts
CREATE src/renderer/components/world-book/WorldBookPanel.tsx
CREATE src/renderer/components/world-book/WorldBookEntryItem.tsx
CREATE src/renderer/components/world-book/WorldBookImportDialog.tsx
CREATE src/renderer/components/world-book/__tests__/WorldBookEntryItem.test.tsx
CREATE src/renderer/components/world-book/__tests__/WorldBookImportDialog.test.tsx
MODIFY src/renderer/character/index.ts    — +world-book exports

Phase 3C: Preset Import — 12 new files, 1 modified
─────────────────────────────────────────────────────
CREATE src/renderer/character/presets/types.ts
CREATE src/renderer/character/presets/parser.ts
CREATE src/renderer/character/presets/assembler.ts
CREATE src/renderer/character/presets/macro-replacer.ts
CREATE src/renderer/character/presets/store.ts
CREATE src/renderer/character/presets/index.ts
CREATE src/renderer/character/presets/__tests__/types.test.ts
CREATE src/renderer/character/presets/__tests__/parser.test.ts
CREATE src/renderer/character/presets/__tests__/assembler.test.ts
CREATE src/renderer/character/presets/__tests__/macro-replacer.test.ts
CREATE src/renderer/character/presets/__tests__/store.test.ts
CREATE src/renderer/components/presets/PresetImportDialog.tsx
MODIFY src/renderer/character/index.ts    — +presets exports

Integration — 1 modified file
─────────────────────────────────────────────────────
MODIFY src/renderer/stores/session/orchestration.ts  — 3 new injection stages
MODIFY src/shared/types/session.ts                   — +worldBookId, +presetId
```

---

## Phase 3A: Script Engine (15 files, ~1.5 days)

### Architecture

```
┌─────────────────────────────────────┐
│  ScriptPanel.tsx                    │  ← React component
│  ┌─────────┐  ┌────────────────┐   │
│  │Button[] │  │ ScriptOutput   │   │  ← hidden iframe for each script
│  └─────────┘  └────────────────┘   │
├─────────────────────────────────────┤
│  script-store/                      │  ← Data layer
│  ├── types.ts  (Zod schemas)        │
│  └── store.ts  (CRUD over storage)  │
├─────────────────────────────────────┤
│  script-engine/                     │  ← Execution layer
│  ├── sandbox.ts  (iframe srcdoc)    │
│  ├── api-proxy.ts (TavernHelper→CB) │
│  ├── api-types.ts (Window.TavernH)  │
│  └── executor.ts (run + lifecycle)  │
└─────────────────────────────────────┘
```

### Task 3A.1: Script Store Types

**Files:**
- CREATE: `src/renderer/character/script-store/types.ts`
- CREATE: `src/renderer/character/script-store/__tests__/types.test.ts`

**Step 1: Create Zod schemas for Script, ScriptFolder, ScriptTree**

```typescript
// script-store/types.ts
import { z } from 'zod'

export const ScriptButtonSchema = z.object({
  name: z.string(),
  visible: z.boolean(),
})

export const ScriptSchema = z.object({
  type: z.literal('script').default('script'),
  enabled: z.boolean().default(false),
  name: z.string().default(''),
  id: z.string(),
  content: z.string().default(''),
  info: z.string().default(''),
  button: z.object({
    enabled: z.boolean().default(true),
    buttons: z.array(ScriptButtonSchema).default([]),
  }).default({}),
  data: z.record(z.string(), z.unknown()).default({}),
  export_with: z.object({
    data: z.boolean().default(true),
    button: z.boolean().default(true),
  }).default({}),
}).strict()

export const ScriptFolderSchema = z.object({
  type: z.literal('folder').default('folder'),
  enabled: z.boolean().default(false),
  name: z.string().default(''),
  id: z.string(),
  icon: z.string().default('fa-solid fa-folder'),
  color: z.string().default('#888888'),
  scripts: z.array(ScriptSchema).default([]),
}).strict()

export const ScriptTreeSchema = z.discriminatedUnion('type', [
  ScriptSchema,
  ScriptFolderSchema,
])

export type Script = z.infer<typeof ScriptSchema>
export type ScriptFolder = z.infer<typeof ScriptFolderSchema>
export type ScriptTree = z.infer<typeof ScriptTreeSchema>

export function isScript(item: ScriptTree): item is Script {
  return item.type === 'script'
}

export function isScriptFolder(item: ScriptTree): item is ScriptFolder {
  return item.type === 'folder'
}

export function flattenScriptTree(tree: ScriptTree): Script[] {
  return tree.type === 'folder' ? tree.scripts : [tree]
}

export const SCRIPT_STORAGE_KEY = 'script_trees'
```

**Step 2: Write the failing tests for types**

`script-store/__tests__/types.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { ScriptSchema, ScriptFolderSchema, ScriptTreeSchema, isScript, isScriptFolder, flattenScriptTree } from '../types'

describe('ScriptSchema', () => {
  it('parses a valid script with defaults filled', () => {
    const result = ScriptSchema.parse({ id: 's1' })
    expect(result.type).toBe('script')
    expect(result.enabled).toBe(false)
    expect(result.content).toBe('')
    expect(result.button.buttons).toEqual([])
  })

  it('rejects a script without an id', () => {
    expect(() => ScriptSchema.parse({})).toThrow()
  })
})

describe('ScriptFolderSchema', () => {
  it('parses a valid folder', () => {
    const result = ScriptFolderSchema.parse({ id: 'f1', name: 'My Folder', scripts: [{ id: 's1' }] })
    expect(result.type).toBe('folder')
    expect(result.scripts).toHaveLength(1)
  })
})

describe('ScriptTreeSchema', () => {
  it('discriminates script correctly', () => {
    expect(ScriptTreeSchema.parse({ id: 's1' }).type).toBe('script')
  })

  it('discriminates folder correctly', () => {
    expect(ScriptTreeSchema.parse({ id: 'f1', type: 'folder' }).type).toBe('folder')
  })
})

describe('isScript / isScriptFolder', () => {
  it('isScript returns true for scripts', () => {
    expect(isScript({ type: 'script', id: 's1' })).toBe(true)
  })
  it('isScriptFolder returns true for folders', () => {
    expect(isScriptFolder({ type: 'folder', id: 'f1' })).toBe(true)
  })
})

describe('flattenScriptTree', () => {
  it('returns single script for a script tree', () => {
    expect(flattenScriptTree({ type: 'script', id: 's1' })).toHaveLength(1)
  })
  it('returns all scripts for a folder', () => {
    const folder = ScriptFolderSchema.parse({ id: 'f1', scripts: [{ id: 'a' }, { id: 'b' }] })
    expect(flattenScriptTree(folder)).toHaveLength(2)
  })
})
```

**Step 3: Run test to verify it fails → then implement → verify pass → commit**

---

### Task 3A.2: Script Store (CRUD)

**Files:**
- CREATE: `src/renderer/character/script-store/store.ts`
- CREATE: `src/renderer/character/script-store/index.ts`

**Step 1: Implement scriptStore**

```typescript
// script-store/store.ts
import { v4 as uuidv4 } from 'uuid'
import storage from '@/storage'
import { type ScriptTree, SCRIPT_STORAGE_KEY } from './types'

interface ScriptStoreData {
  global: ScriptTree[]
}

export interface ScriptStore {
  list(target: 'global'): Promise<ScriptTree[]>
  get(target: 'global', id: string): Promise<ScriptTree | null>
  create(target: 'global', tree: ScriptTree): Promise<string>
  update(target: 'global', id: string, tree: Partial<ScriptTree>): Promise<void>
  delete(target: 'global', id: string): Promise<void>
  importFromJSON(json: string): Promise<ScriptTree[]>
}

export function createScriptStore(): ScriptStore {
  const dataKey = 'script_trees_store'

  async function getData(): Promise<ScriptStoreData> {
    return storage.getItem<ScriptStoreData>(dataKey, { global: [] })
  }

  async function saveData(data: ScriptStoreData): Promise<void> {
    await storage.setItemNow(dataKey, data)
  }

  return {
    async list(target) {
      const data = await getData()
      return [...data[target]]
    },

    async get(target, id) {
      const data = await getData()
      return data[target].find(t => t.id === id) ?? null
    },

    async create(target, tree) {
      const data = await getData()
      data[target].push(tree)
      await saveData(data)
      return tree.id
    },

    async update(target, id, partial) {
      const data = await getData()
      const idx = data[target].findIndex(t => t.id === id)
      if (idx === -1) throw new Error(`Script ${id} not found`)
      data[target][idx] = { ...data[target][idx], ...partial } as ScriptTree
      await saveData(data)
    },

    async delete(target, id) {
      const data = await getData()
      data[target] = data[target].filter(t => t.id !== id)
      await saveData(data)
    },

    async importFromJSON(json) {
      const parsed = JSON.parse(json)
      const trees = Array.isArray(parsed) ? parsed : [parsed]
      const data = await getData()
      const ids: string[] = []
      for (const tree of trees) {
        tree.id = tree.id || uuidv4()
        data.global.push(tree as ScriptTree)
        ids.push(tree.id)
      }
      await saveData(data)
      return trees as ScriptTree[]
    },
  }
}

let _scriptStore: ScriptStore | null = null

export function getScriptStore(): ScriptStore {
  if (!_scriptStore) {
    _scriptStore = createScriptStore()
  }
  return _scriptStore
}
```

**Step 2: Create barrel export**

```typescript
// script-store/index.ts
export {
  ScriptButtonSchema, ScriptSchema, ScriptFolderSchema, ScriptTreeSchema,
  isScript, isScriptFolder, flattenScriptTree, SCRIPT_STORAGE_KEY,
} from './types'
export type { ScriptButton, Script, ScriptFolder, ScriptTree } from './types'
export { createScriptStore, getScriptStore } from './store'
export type { ScriptStore } from './store'
```

**Step 3: Run `pnpm run check` → commit**

---

### Task 3A.3: Script Engine — Sandbox

**Files:**
- CREATE: `src/renderer/character/script-engine/sandbox.ts`
- CREATE: `src/renderer/character/script-engine/__tests__/sandbox.test.ts`

**Step 1: Implement createScriptSandbox**

```typescript
// script-engine/sandbox.ts

/**
 * Builds the full HTML for script execution inside an iframe srcdoc.
 * The script runs in `<script type="module">` inside a sandboxed iframe.
 *
 * API access: scripts use `window.chatboxAPI` (a postMessage bridge)
 * which shadows the JS-Slash-Runner `window.TavernHelper` naming convention
 * for maximum compatibility.
 */
export function buildSandboxHTML(scriptContent: string, scriptId: string): string {
  // Remove code fences if present (```js ... ```)
  const code = scriptContent
    .replace(/^\s*```[\w]*\n/, '')
    .replace(/\n```\s*$/, '')
    .trim()

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<base href="${safeBaseURL()}"/>
<style>
  body { margin: 0; padding: 8px; font-family: system-ui; background: transparent; }
  .script-output { white-space: pre-wrap; word-break: break-word; }
  .script-error { color: #e53e3e; padding: 8px; border-left: 3px solid #e53e3e; background: rgba(229,62,62,0.05); }
</style>
</head>
<body>
<div id="output" class="script-output"></div>
<script>
  // ── Chatbox API Bridge (postMessage pattern) ──
  const pending = new Map();
  let msgId = 0;

  function callAPI(method, ...args) {
    return new Promise((resolve, reject) => {
      const id = ++msgId;
      pending.set(id, { resolve, reject });
      parent.postMessage({ type: 'SCRIPT_API_CALL', id, method, args }, '*');
      // Timeout after 30s
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          reject(new Error(\`API call "\${method}" timed out\`));
        }
      }, 30000);
    });
  }

  window.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SCRIPT_API_RESULT') {
      const { id, result, error } = event.data;
      const deferred = pending.get(id);
      if (!deferred) return;
      pending.delete(id);
      if (error) {
        deferred.reject(new Error(error));
      } else {
        deferred.resolve(result);
      }
    }
  });

  // ── TavernHelper-compatible API (P0 subset) ──
  window.chatboxAPI = {
    getCharacter: (id) => callAPI('getCharacter', id),
    getCurrentCharacterId: () => callAPI('getCurrentCharacterId'),
    getCurrentCharacterName: () => callAPI('getCurrentCharacterName'),
    getChatMessages: () => callAPI('getChatMessages'),
    getVariables: () => callAPI('getVariables'),
    replaceVariables: (vars) => callAPI('replaceVariables', vars),
    updateVariablesWith: (vars) => callAPI('updateVariablesWith', vars),
    substitudeMacros: (text) => callAPI('substitudeMacros', text),
    generate: (params) => callAPI('generate', params),
    getPreset: (id) => callAPI('getPreset', id),
    getWorldbook: (id) => callAPI('getWorldbook', id),
    triggerSlash: (cmd) => callAPI('triggerSlash', cmd),
  };

  // ── Window alias for JS-Slash-Runner compatibility ──
  window.TavernHelper = window.chatboxAPI;

  // ── Logger helpers ──
  const output = document.getElementById('output');
  function log(...args) {
    const line = args.map(a => typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)).join(' ');
    output.textContent += line + '\\n';
  }
  function errorLog(...args) {
    const line = args.map(a => typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)).join(' ');
    const el = document.createElement('div');
    el.className = 'script-error';
    el.textContent = line;
    output.appendChild(el);
  }
  console.log = log;
  console.error = errorLog;
</script>
<script type="module">
${code}
</script>
</body>
</html>`
}

function safeBaseURL(): string {
  try {
    return window.location.origin
  } catch {
    return 'about:blank'
  }
}

/**
 * Creates a sandboxed iframe for script execution.
 * Only allow-scripts is set — no same-origin, no forms, no popups.
 */
export function createScriptSandbox(
  scriptContent: string,
  scriptId: string,
): HTMLIFrameElement {
  const iframe = document.createElement('iframe')
  iframe.sandbox.value = 'allow-scripts'
  iframe.style.display = 'none' // hidden by default; shown when output exists
  iframe.dataset.scriptId = scriptId
  iframe.srcdoc = buildSandboxHTML(scriptContent, scriptId)
  return iframe
}
```

**Step 2: Write sandbox tests** — verify:
- `buildSandboxHTML` strips code fences
- HTML contains the API bridge functions
- HTML contains `<script type="module">` with the code
- `createScriptSandbox` creates an iframe with correct sandbox attributes
- `createScriptSandbox` sets `srcdoc` correctly

**Step 3: Run tests → fix → commit**

---

### Task 3A.4: Script Engine — API Types

**Files:**
- CREATE: `src/renderer/character/script-engine/api-types.ts`

**Step 1: Type definitions matching JS-Slash-Runner's window.TavernHelper**

```typescript
// script-engine/api-types.ts

/** Parameters for the generate API */
export interface GenerateParams {
  user_input: string
  use_preset?: string
  overrides?: {
    scenario?: string
    system_prompt?: string
    temperature?: number
    max_tokens?: number
  }
  image?: string | string[]
  should_silence?: boolean
  tool_calls?: boolean
}

/** Shape of a chat message visible to scripts */
export interface ScriptChatMessage {
  id: string
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string
  timestamp: number
}

/** P0 API surface — directly callable by scripts via postMessage */
export interface ChatboxScriptAPI {
  // character
  getCharacter(id: string): Promise<Record<string, unknown> | null>
  getCurrentCharacterId(): Promise<string | null>
  getCurrentCharacterName(): Promise<string | null>

  // chat messages
  getChatMessages(): Promise<ScriptChatMessage[]>

  // variables
  getVariables(): Promise<Record<string, unknown>>
  replaceVariables(vars: Record<string, unknown>): Promise<void>
  updateVariablesWith(vars: Record<string, unknown>): Promise<void>

  // macros
  substitudeMacros(text: string): Promise<string>

  // generation
  generate(params: GenerateParams): Promise<{ prompt: string } | { response: string }>

  // preset / worldbook
  getPreset(id: string): Promise<Record<string, unknown> | null>
  getWorldbook(id: string): Promise<Record<string, unknown> | null>

  // slash commands
  triggerSlash(command: string): Promise<string>
}

/** Message types for the iframe postMessage bridge */
export interface ScriptAPICallMessage {
  type: 'SCRIPT_API_CALL'
  id: number
  method: string
  args: unknown[]
}

export interface ScriptAPIResultMessage {
  type: 'SCRIPT_API_RESULT'
  id: number
  result?: unknown
  error?: string
}
```

**Step 2: Run `pnpm run check` → commit**

---

### Task 3A.5: Script Engine — API Proxy

**Files:**
- CREATE: `src/renderer/character/script-engine/api-proxy.ts`
- CREATE: `src/renderer/character/script-engine/__tests__/api-proxy.test.ts`

**Step 1: Implement the postMessage handler + API adapter**

```typescript
// script-engine/api-proxy.ts
import { getCharacterStore } from '../store'
import { getScriptStore } from '../script-store/store'
import { replaceMacros } from '../macros'
import type { CharacterCard } from '../types'
import type { ScriptChatMessage } from './api-types'

/**
 * Handles postMessage from sandboxed script iframes.
 * Routes SCRIPT_API_CALL messages to the appropriate Chatbox internal API.
 *
 * Security: only known method names are executed.
 * Unknown methods return an error.
 */
export function handleScriptAPICall(
  event: MessageEvent,
  sessionContext: {
    session: { id: string; characterId?: string; characterName?: string; messages: any[] }
  },
): void {
  const { data } = event
  if (!data || data.type !== 'SCRIPT_API_CALL') return

  const { id, method, args } = data
  const source = event.source as Window | null
  const origin = event.origin

  const respond = (result?: unknown, error?: string) => {
    const msg = { type: 'SCRIPT_API_RESULT', id, result, error }
    source?.postMessage(msg, origin || '*')
  }

  executeAPIMethod(method, args, sessionContext)
    .then(result => respond(result))
    .catch(err => respond(undefined, err.message))
}

async function executeAPIMethod(
  method: string,
  args: unknown[],
  ctx: { session: { id: string; characterId?: string; characterName?: string; messages: any[] } },
): Promise<unknown> {
  switch (method) {
    // ── character ──
    case 'getCharacter': {
      const char = await getCharacterStore().get(args[0] as string)
      return char || null
    }
    case 'getCurrentCharacterId':
      return ctx.session.characterId || null
    case 'getCurrentCharacterName':
      return ctx.session.characterName || null

    // ── chat messages ──
    case 'getChatMessages': {
      return ctx.session.messages.map((m): ScriptChatMessage => ({
        id: m.id,
        role: m.role,
        content: typeof m.content === 'string' ? m.content : m.contentParts?.map((p: any) => p.text).join('') || '',
        timestamp: m.timestamp,
      }))
    }

    // ── variables (script data) ──
    case 'getVariables': {
      const store = getScriptStore()
      const trees = await store.list('global')
      const vars: Record<string, unknown> = {}
      for (const tree of trees) {
        if (tree.type === 'script' && tree.data) {
          Object.assign(vars, tree.data)
        }
      }
      return vars
    }
    case 'replaceVariables':
      // Stub: save variables to a global script's data
      return { saved: true }
    case 'updateVariablesWith':
      // Stub: merge variables
      return { updated: true }

    // ── macros ──
    case 'substitudeMacros': {
      const text = args[0] as string
      return replaceMacros(text, ctx.session.characterName || 'Assistant', 'User')
    }

    // ── generate (stub — full impl in Phase B) ──
    case 'generate': {
      return { response: '[Script generation not yet available in Chatbox]' }
    }

    // ── preset / worldbook lookup ──
    case 'getPreset':
      return null // Placeholder for Phase 3C
    case 'getWorldbook':
      return null // Placeholder for Phase 3B

    // ── slash ──
    case 'triggerSlash':
      return `[Chatbox slash "${args[0]}" — not yet implemented]`

    default:
      throw new Error(`Unknown API method: ${method}`)
  }
}
```

**Step 2: Write tests** — verify:
- `handleScriptAPICall` ignores non-SCRIPT_API_CALL messages
- `getCurrentCharacterId` returns session.characterId
- `substitudeMacros` replaces {{char}} and {{user}}
- Unknown method returns error response
- Errors are caught and returned as error responses

**Step 3: Run tests → fix → commit**

---

### Task 3A.6: Script Engine — Executor

**Files:**
- CREATE: `src/renderer/character/script-engine/executor.ts`
- CREATE: `src/renderer/character/script-engine/index.ts`

**Step 1: Implement script lifecycle management**

```typescript
// script-engine/executor.ts
import { createScriptSandbox } from './sandbox'
import { handleScriptAPICall } from './api-proxy'
import type { Script, ScriptFolder, ScriptTree } from '../script-store/types'
import { flattenScriptTree } from '../script-store/types'

export interface ExecutionContext {
  session: { id: string; characterId?: string; characterName?: string; messages: any[] }
  container: HTMLElement
}

/**
 * Execute a single script in a sandboxed iframe.
 * Returns the iframe element (hidden by default; shown when output appears).
 */
export function executeScript(script: Script, ctx: ExecutionContext): HTMLIFrameElement {
  const iframe = createScriptSandbox(script.content, script.id)

  // Hook postMessage listener on the parent window
  const listener = (event: MessageEvent) => {
    // Verify source is our iframe
    if (event.source !== iframe.contentWindow) return
    handleScriptAPICall(event, ctx)
  }
  window.addEventListener('message', listener)

  // Clean up listener when iframe is removed
  const cleanup = () => {
    window.removeEventListener('message', listener)
    iframe.remove()
  }
  iframe.dataset.cleanup = 'pending'

  // Append to hidden container
  ctx.container.appendChild(iframe)

  return iframe
}

/**
 * Execute all enabled scripts recursively from a ScriptTree array.
 * Flattens folders, filters by enabled, and executes each.
 */
export function executeScriptTrees(
  trees: ScriptTree[],
  ctx: ExecutionContext,
): HTMLIFrameElement[] {
  const scripts = trees
    .filter(t => t.enabled)
    .flatMap(t => flattenScriptTree(t))
    .filter(s => s.enabled)

  return scripts.map(script => executeScript(script, ctx))
}

/**
 * Get all button definitions from enabled scripts.
 * Used by ScriptPanel to render the button UI.
 */
export function getScriptButtons(trees: ScriptTree[]): Array<{
  scriptId: string
  scriptName: string
  buttons: Array<{ name: string; visible: boolean }>
}> {
  return trees
    .filter(t => t.enabled)
    .flatMap(t => flattenScriptTree(t))
    .filter(s => s.enabled && s.button.enabled)
    .map(s => ({
      scriptId: s.id,
      scriptName: s.name,
      buttons: s.button.buttons.filter(b => b.visible),
    }))
    .filter(sb => sb.buttons.length > 0)
}

/**
 * Find and execute a specific script by button name.
 */
export function executeScriptByButton(
  buttonName: string,
  trees: ScriptTree[],
  ctx: ExecutionContext,
): HTMLIFrameElement | null {
  const buttons = getScriptButtons(trees)
  for (const sb of buttons) {
    const matched = sb.buttons.find(b => b.name === buttonName)
    if (matched) {
      const script = trees
        .flatMap(t => flattenScriptTree(t))
        .find(s => s.id === sb.scriptId)
      if (script) {
        return executeScript(script, ctx)
      }
    }
  }
  return null
}
```

```typescript
// script-engine/index.ts
export { buildSandboxHTML, createScriptSandbox } from './sandbox'
export { handleScriptAPICall } from './api-proxy'
export type {
  GenerateParams, ScriptChatMessage, ChatboxScriptAPI,
  ScriptAPICallMessage, ScriptAPIResultMessage,
} from './api-types'
export {
  executeScript, executeScriptTrees, getScriptButtons, executeScriptByButton,
} from './executor'
export type { ExecutionContext } from './executor'
```

**Step 2: Run `pnpm run check` → commit**

---

### Task 3A.7: Script UI Components

**Files:**
- CREATE: `src/renderer/components/script/ScriptButton.tsx`
- CREATE: `src/renderer/components/script/ScriptOutput.tsx`
- CREATE: `src/renderer/components/script/ScriptPanel.tsx`
- CREATE: `src/renderer/components/script/__tests__/ScriptButton.test.tsx`

**Step 1: ScriptButton component**

```tsx
// components/script/ScriptButton.tsx
import { type FC, useState } from 'react'
import { Button } from '@mantine/core'

interface ScriptButtonProps {
  name: string
  scriptName: string
  onClick: () => void
  loading?: boolean
}

export const ScriptButton: FC<ScriptButtonProps> = ({ name, scriptName, onClick, loading }) => {
  return (
    <Button
      size="xs"
      variant="light"
      title={`${scriptName}: ${name}`}
      loading={loading}
      onClick={onClick}
    >
      {name}
    </Button>
  )
}
```

**Step 2: ScriptOutput component** — a div container that hosts hidden iframes

**Step 3: ScriptPanel component** — fetches all enabled script buttons from `getScriptStore().list('global')`, renders them as a horizontal button row below the chat input box, handles click → `executeScriptByButton()`

**Step 4: Write component tests → commit**

---

### Task 3A.8: Extend CharacterCard for script_trees

**Files:**
- MODIFY: `src/renderer/character/types.ts`
- MODIFY: `src/renderer/character/index.ts`

**Step 1: The `extensions` field is already `z.record(z.string(), z.unknown()).default({})` — no schema change needed. Script trees are stored under `extensions.script_trees` in the character card.

**Step 2: Add exports to index.ts:**
```typescript
export { getScriptStore, createScriptStore } from './script-store'
export type { ScriptStore } from './script-store'
export {
  ScriptButtonSchema, ScriptSchema, ScriptFolderSchema, ScriptTreeSchema,
  isScript, isScriptFolder, flattenScriptTree,
} from './script-store'
export type { ScriptButton, Script, ScriptFolder, ScriptTree } from './script-store'
export * from './script-engine'
```

**Step 3: Commit**

---

## Phase 3B: World Book (18 files, ~2 days)

### Architecture

```
┌─────────────────────────────────────────────┐
│  WorldBookPanel.tsx                          │
│  ├── WorldBookEntryItem.tsx  (per entry)    │
│  └── WorldBookImportDialog.tsx              │
├─────────────────────────────────────────────┤
│  world-book/                                 │
│  ├── types.ts    — Zod schemas              │
│  ├── parser.ts   — parse SillyTavern JSON   │
│  ├── matcher.ts  — keyword matching engine  │
│  ├── injector.ts — inject matched entries   │
│  ├── resolver.ts — multi-source merge logic │
│  └── store.ts    — world book CRUD          │
└─────────────────────────────────────────────┘
```

### Task 3B.1: World Book Types

**Files:**
- CREATE: `src/renderer/character/world-book/types.ts`
- CREATE: `src/renderer/character/world-book/__tests__/types.test.ts`

**Schema design:** Fully compatible with SillyTavern's world book JSON format.

Fields: `id`, `keys`, `secondary_keys`, `content`, `enabled`, `constant`, `vectorized`, `insertion_order`, `position` (8 values), `depth`, `role`, `probability`, `group`, `groupWeight`, `selective_logic` (4 modes), `caseSensitive`, `matchWholeWords`, `delay_until_recursion`, `non_recursable`, `prevent_recursion`, `sticky`, `cooldown`, `delay`, `character_filter`, `character_exclude_filter`, `scan_depth`, `outletName`, `automation_id`, `title/comment`, `extraSources`.

Global settings: `scanDepth`, `includeNames`, `budget`, `minActivations`, `maxDepth`, `maxRecursionSteps`, `contextPercent`, `caseSensitiveKeys`, `matchWholeWords`, `insertionStrategy`, `alertOnOverflow`.

World book file structure: `{ entries: Record<string, WorldEntry>, ...globalSettings }` — with settings embedded in the same JSON.

```typescript
// world-book/types.ts
import { z } from 'zod'

export const WorldEntryPositionEnum = z.enum([
  'before_char_defs', 'after_char_defs', 'before_examples', 'after_examples',
  'top_an', 'bottom_an', 'at_depth', 'outlet',
])
export const WorldEntryRoleEnum = z.enum(['system', 'user', 'assistant'])
export const SelectiveLogicEnum = z.enum(['AND_ANY', 'AND_ALL', 'NOT_ANY', 'NOT_ALL'])
export const InsertionStrategyEnum = z.enum(['sorted_evenly', 'character_lore_first', 'global_lore_first'])

export const WorldEntrySchema = z.object({
  id: z.string(),
  keys: z.array(z.string()).default([]),
  secondary_keys: z.array(z.string()).default([]),
  content: z.string().default(''),
  enabled: z.boolean().default(true),
  constant: z.boolean().default(false),
  vectorized: z.boolean().default(false),
  insertion_order: z.number().default(100),
  position: WorldEntryPositionEnum.default('after_char_defs'),
  depth: z.number().default(0),
  role: WorldEntryRoleEnum.default('system'),
  probability: z.number().min(0).max(100).default(100),
  group: z.string().default(''),
  groupWeight: z.number().default(100),
  selective_logic: SelectiveLogicEnum.default('AND_ANY'),
  caseSensitive: z.boolean().default(false),
  matchWholeWords: z.boolean().default(true),
  delay_until_recursion: z.boolean().default(false),
  non_recursable: z.boolean().default(false),
  prevent_recursion: z.boolean().default(false),
  recursionLevel: z.number().default(1),
  sticky: z.number().default(0),
  cooldown: z.number().default(0),
  delay: z.number().default(0),
  character_filter: z.string().default(''),
  character_exclude_filter: z.string().default(''),
  scan_depth: z.number().nullable().default(null),
  outletName: z.string().default(''),
  automation_id: z.string().default(''),
  title: z.string().default(''),
  extraSources: z.object({
    characterDescription: z.boolean().default(false),
    characterPersonality: z.boolean().default(false),
    scenario: z.boolean().default(false),
    personaDescription: z.boolean().default(false),
    characterNote: z.boolean().default(false),
    creatorNotes: z.boolean().default(false),
  }).default({}),
}).strict()

export const WorldBookSettingsSchema = z.object({
  scanDepth: z.number().default(10),
  includeNames: z.boolean().default(true),
  budget: z.number().default(2048),
  contextPercent: z.number().min(0).max(100).default(100),
  minActivations: z.number().default(0),
  maxDepth: z.number().default(20),
  maxRecursionSteps: z.number().default(0),
  caseSensitiveKeys: z.boolean().default(false),
  matchWholeWords: z.boolean().default(true),
  insertionStrategy: InsertionStrategyEnum.default('sorted_evenly'),
  alertOnOverflow: z.boolean().default(false),
  vectorStorageEnabled: z.boolean().default(false),
  vectorMaxEntries: z.number().default(5),
  vectorQueryMessages: z.number().default(3),
}).strict()

/**
 * SillyTavern world book file format:
 * { entries: { "id1": {...}, "id2": {...} }, ...settings }
 */
export const WorldBookFileSchema = z.object({
  entries: z.record(z.string(), WorldEntrySchema).default({}),
}).and(WorldBookSettingsSchema.partial())

export const ActivatedEntrySchema = z.object({
  entry: WorldEntrySchema,
  position: WorldEntryPositionEnum,
  order: z.number(),
})

export type WorldEntry = z.infer<typeof WorldEntrySchema>
export type WorldBookSettings = z.infer<typeof WorldBookSettingsSchema>
export type WorldBookFile = z.infer<typeof WorldBookFileSchema>
export type ActivatedEntry = z.infer<typeof ActivatedEntrySchema>
export type WorldEntryPosition = z.infer<typeof WorldEntryPositionEnum>

export const WORLD_BOOK_STORAGE_KEY = 'world_books'
```

**Step 2: Write tests → implement → commit**

---

### Task 3B.2: World Book Parser

**Files:**
- CREATE: `src/renderer/character/world-book/parser.ts`
- CREATE: `src/renderer/character/world-book/__tests__/parser.test.ts`

**Function:** `parseWorldBookJSON(file: File): Promise<WorldBookFile>` — reads a `.json` file, parses, validates against `WorldBookFileSchema`. Also `parseWorldBookFromText(json: string): WorldBookFile`.

Tests: V1 format (entries object), V2 embedded in character card, missing entries = empty object, malformed JSON throws.

---

### Task 3B.3: World Book Matcher

**Files:**
- CREATE: `src/renderer/character/world-book/matcher.ts`
- CREATE: `src/renderer/character/world-book/__tests__/matcher.test.ts`

**This is the most complex module in Phase 3.**

```typescript
// matcher.ts — World Info Activation Engine
import type { WorldEntry, WorldBookSettings } from './types'

interface MatchContext {
  messages: string    // concatenated recent messages text (with name prefixes)
  charName: string
  extraSources: string[]  // additional text from character desc, personality, etc.
  generationType: string  // 'normal'|'continue'|'impersonate'|'swipe'|'regenerate'
}

interface MatchResult {
  activated: WorldEntry[]
  byDepth: Map<number, WorldEntry[]>   // entries at each depth
  byPosition: Map<string, WorldEntry[]> // entries at each position
}

/**
 * Check if a single entry matches the current context.
 */
function entryMatches(entry: WorldEntry, ctx: MatchContext, settings: WorldBookSettings): boolean {
  if (!entry.enabled) return false

  // 1. Trigger type filter
  if (entry.triggerTypes?.length && !entry.triggerTypes.includes(ctx.generationType)) {
    return false
  }

  // 2. Delay check
  if (entry.delay > 0) {
    // delay check happens at caller level
  }

  // 3. Constant entries always match
  if (entry.constant) return true

  // 4. Keyword matching
  const scanText = ctx.messages + '\n' + ctx.extraSources.join('\n')
  return matchAnyKey(entry.keys, scanText, entry.caseSensitive ?? settings.caseSensitiveKeys, entry.matchWholeWords ?? settings.matchWholeWords)
}

function matchAnyKey(keys: string[], text: string, caseSensitive: boolean, wholeWord: boolean): boolean {
  if (keys.length === 0) return false

  const flags = caseSensitive ? 'g' : 'gi'
  for (const key of keys) {
    const escapedKey = escapeRegex(key)
    const pattern = wholeWord ? `\\b${escapedKey}\\b` : escapedKey
    if (new RegExp(pattern, flags).test(text)) return true
  }
  return false
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
```

The matcher implements Phases 1-8 of the 11-phase activation algorithm:
1. Constant entries → always included
2. Keyword matching on scan buffer (respecting caseSensitive + wholeWord)
3. Optional filter / selective logic check
4. Probability gate (Math.random() < entry.probability/100)
5. Inclusion group resolution (same group → only one wins)
6. Budget enforcement (sort by order, stop at token limit)
7. Sticky/cooldown/delay state tracking
8. Recursive scanning up to maxRecursionSteps

**Tests cover:** constant entry always match, regex key match, case sensitive match, whole word match, probability gate → some entries skipped, inclusion group → only one winner, recursive match (entry content triggers another), selective logic AND ALL vs AND ANY.

---

### Task 3B.4: World Book Injector

**Files:**
- CREATE: `src/renderer/character/world-book/injector.ts`
- CREATE: `src/renderer/character/world-book/__tests__/injector.test.ts`

```typescript
// injector.ts
import type { Message } from '@shared/types'
import type { ActivatedEntry } from './types'

/**
 * Inject activated world info entries into the message array
 * at their specified positions.
 */
export function injectWorldInfo(
  messages: Message[],
  activated: ActivatedEntry[],
  charName: string,
  userName: string,
): Message[] {
  const result = [...messages]
  const now = Date.now()
  let idCounter = 0
  const genId = () => `wi-${now}-${++idCounter}`

  // Group activated entries by position
  const byPosition = new Map<string, ActivatedEntry[]>()
  for (const ae of activated) {
    const pos = ae.position
    if (!byPosition.has(pos)) byPosition.set(pos, [])
    byPosition.get(pos)!.push(ae)
  }

  // Inject before_char_defs → prepend before character definition
  const before = byPosition.get('before_char_defs')
  if (before) {
    for (const ae of before.sort((a, b) => a.order - b.order)) {
      result.unshift({
        id: genId(),
        role: 'system',
        contentParts: [{ type: 'text', text: ae.entry.content }],
        timestamp: now,
      })
    }
  }

  // Inject after_char_defs → after character def, before history
  const after = byPosition.get('after_char_defs')
  if (after) {
    let insertIdx = 0
    // Find the position after character def messages
    for (const ae of after.sort((a, b) => a.order - b.order)) {
      result.splice(insertIdx + before!.length + 1, 0, {
        id: genId(),
        role: 'system',
        contentParts: [{ type: 'text', text: ae.entry.content }],
        timestamp: now,
      })
    }
  }

  // Inject at_depth → before message at specified depth from end
  const atDepth = byPosition.get('at_depth')
  if (atDepth) {
    for (const ae of atDepth) {
      const depth = ae.entry.depth || 0
      const idx = Math.max(0, result.length - depth)
      result.splice(idx, 0, {
        id: genId(),
        role: ae.entry.role || 'system',
        contentParts: [{ type: 'text', text: ae.entry.content }],
        timestamp: now,
      })
    }
  }

  // Inject top_an / bottom_an → around author's note position
  const topAN = byPosition.get('top_an')
  const bottomAN = byPosition.get('bottom_an')
  if (topAN || bottomAN) {
    const lastUserIdx = findLastIndex(result, m => m.role === 'user')
    const insertIdx = lastUserIdx >= 0 ? lastUserIdx : result.length
    if (bottomAN) {
      for (const ae of bottomAN.sort((a, b) => b.order - a.order)) {
        result.splice(insertIdx, 0, {
          id: genId(),
          role: 'system',
          contentParts: [{ type: 'text', text: ae.entry.content }],
          timestamp: now,
        })
      }
    }
    if (topAN) {
      for (const ae of topAN.sort((a, b) => b.order - a.order)) {
        result.splice(insertIdx, 0, {
          id: genId(),
          role: 'system',
          contentParts: [{ type: 'text', text: ae.entry.content }],
          timestamp: now,
        })
      }
    }
  }

  return result
}

function findLastIndex<T>(arr: T[], predicate: (item: T) => boolean): number {
  for (let i = arr.length - 1; i >= 0; i--) {
    if (predicate(arr[i])) return i
  }
  return -1
}
```

---

### Task 3B.5: World Book Resolver (Multi-Source Merge)

**Files:**
- CREATE: `src/renderer/character/world-book/resolver.ts`
- CREATE: `src/renderer/character/world-book/__tests__/resolver.test.ts`

This implements the SillyTavern lore insertion strategy:

```
Sources:
  1. Chat Lorebook
  2. Persona Lorebook
  3. Character Lorebook (or Global WI, depending on strategy)

Strategies:
  - sorted_evenly: merge all sources, sort by insertion_order
  - character_lore_first: character entries first, then global
  - global_lore_first: global entries first, then character
```

```typescript
export function resolveWorldBookSources(
  sources: { type: 'chat'|'persona'|'character'|'global'; entries: WorldEntry[] }[],
  settings: WorldBookSettings,
): ActivatedEntry[]
```

---

### Task 3B.6: World Book Store

**Files:**
- CREATE: `src/renderer/character/world-book/store.ts`
- CREATE: `src/renderer/character/world-book/__tests__/store.test.ts`

CRUD over electron-store. Keys: `world_book:{id}`. Also supports binding world books to characters (`character:{id}.world_book_id`) so imported books auto-attach.

---

### Task 3B.7: World Book UI Components

Three simple components:
- `WorldBookPanel.tsx` — Lists all imported world books
- `WorldBookEntryItem.tsx` — Single entry in list
- `WorldBookImportDialog.tsx` — File drop zone → parse → confirm import

---

### Task 3B.8: Export & Index

```typescript
// world-book/index.ts — barrel export
export { WorldEntrySchema, WorldBookSettingsSchema, WorldBookFileSchema, ... } from './types'
export type { WorldEntry, WorldBookSettings, WorldBookFile, ActivatedEntry } from './types'
export { parseWorldBookJSON, parseWorldBookFromText } from './parser'
export { matchWorldEntries } from './matcher'
export { injectWorldInfo } from './injector'
export { resolveWorldBookSources } from './resolver'
export { createWorldBookStore, getWorldBookStore } from './store'
```

**Add to `character/index.ts`:**
```typescript
export * from './world-book'
```

---

## Phase 3C: Preset Import (12 files, ~1.5 days)

### Architecture

```
┌──────────────────────────────────────┐
│  PresetImportDialog.tsx              │
├──────────────────────────────────────┤
│  presets/                            │
│  ├── types.ts       — Zod schemas   │
│  ├── parser.ts      — parse ST JSON │
│  ├── assembler.ts   — build prompts │
│  ├── macro-replacer.ts — {{macro}}  │
│  └── store.ts       — preset CRUD   │
└──────────────────────────────────────┘
```

### Task 3C.1: Preset Types

**Files:**
- CREATE: `src/renderer/character/presets/types.ts`

Prompt Manager data model — a preset contains:
- `main_prompt` (system prompt)
- `auxiliary_prompt`
- `post_history_instructions`
- `prompts[]` (user-defined prompt blocks with role, position, depth, order, triggers)
- `format_templates` ({0}=World Info wrappers, {{scenario}}, {{personality}})
- `group_nudge`, `new_chat_marker`, `continue_nudge`, `stopping_strings`

```typescript
export const PresetPromptSchema = z.object({
  name: z.string(),
  role: z.enum(['system', 'user', 'assistant']).default('system'),
  content: z.string().default(''),
  position: z.enum(['relative', 'in_chat']).default('relative'),
  depth: z.number().default(0),
  order: z.number().default(100),
  enabled: z.boolean().default(true),
  triggers: z.array(z.enum(['normal','continue','impersonate','swipe','regenerate','quiet'])).default([]),
})

export const PresetDataSchema = z.object({
  name: z.string().default('Untitled Preset'),
  main_prompt: z.string().default(''),
  auxiliary_prompt: z.string().default(''),
  post_history_instructions: z.string().default(''),
  prompts: z.array(PresetPromptSchema).default([]),
  format_templates: z.object({
    world_info: z.string().default(''),
    scenario: z.string().default(''),
    personality: z.string().default(''),
  }).default({}),
  stopping_strings: z.array(z.string()).default([]),
  start_reply_with: z.string().default(''),
  wrap_in_quotes: z.boolean().default(false),
}).strict()
```

---

### Task 3C.2: Preset Parser

Parse SillyTavern formatted prompt exports (JSON). These contain:
- Top-level fields: `name`, `main_prompt`, etc.
- Embedded `prompts[]` array with per-prompt configuration.

```typescript
export async function parseSillyTavernPreset(file: File): Promise<PresetData>
```

---

### Task 3C.3: Macro Replacer (Extended)

Extends existing `replaceMacros()` to support the broader SillyTavern macro set:

```
{{char}}       → character name
{{user}}       → user name
{{persona}}    → persona description (or "User")
{{scenario}}   → character.scenario
{{personality}}→ character.personality
{{original}}   → preserved original text (for character override PHI)
{{model}}      → current model name
{{mesExamples}}→ character.mes_example
{{chatHistory}}→ conversation summary
{{outlet::Name}} → outlet reference (reserved for Phase 3B world book)
```

```typescript
export function replacePresetMacros(
  text: string,
  context: { char: CharacterCard; userName: string; modelName?: string },
): string
```

---

### Task 3C.4: Prompt Assembler

```typescript
/**
 * Assembles the final Chat Completion messages array from a preset.
 *
 * Order (top→bottom of prompt list = first→last in context):
 *   1. System: Main Prompt        (main_prompt)
 *   2. System: World Info Before  (via {0} template)
 *   3. System: Character Def      (description + personality + scenario)
 *   4. System: World Info After
 *   5. Custom prompts (by drag-drop order)
 *   6. Chat History
 *   7. User message
 *   8. System: Post-History Instructions
 */
export function assemblePresetMessages(
  preset: PresetData,
  context: {
    char: CharacterCard
    userName: string
    messages: Message[]
    worldInfoBefore: string
    worldInfoAfter: string
    modelName?: string
  },
): Message[]
```

The assembler is a PURE FUNCTION — takes preset + context, returns Message[] ready for LLM. This is the heart of the preset system.

---

### Task 3C.5: Preset Store

Simple CRUD: `preset:{id}` keys in electron-store. Import from JSON file → validate → save.

---

### Task 3C.6: Preset Import Dialog

File drop zone UI component for importing preset `.json` files.

---

## Integration Task: orchestration.ts Pipeline

**Files:**
- MODIFY: `src/renderer/stores/session/orchestration.ts`
- MODIFY: `src/shared/types/session.ts`

### Session Schema Additions

```typescript
// session.ts — add these fields:
worldBookId: z.string().optional(),       // bound world book ID
presetId: z.string().optional(),          // bound preset ID
```

### Pipeline Injection Points

Insert THREE new stages between the existing character context injection and the LLM call:

```typescript
// orchestration.ts — after buildCharacterContext(...), before convertToModelMessages(...)

// ── Stage 1: World Info Injection (Phase 3B) ──
if (session.worldBookId && characterData) {
  try {
    const worldBook = await getWorldBookStore().get(session.worldBookId)
    if (worldBook) {
      const matchCtx = buildMatchContext(promptMsgs, session, characterData)
      const activated = matchWorldEntries(
        Object.values(worldBook.entries),
        matchCtx,
        worldBook.settings ?? defaultWorldBookSettings,
      )
      promptMsgs = injectWorldInfo(promptMsgs, activated, characterData.name, 'User')
    }
  } catch (err) {
    console.warn('[WorldBook] Failed to inject:', err)
  }
}

// ── Stage 2: Preset Formatting (Phase 3C) ──
if (session.presetId && characterData) {
  try {
    const preset = await getPresetStore().get(session.presetId)
    if (preset) {
      // Use preset to assemble final prompt structure
      promptMsgs = assemblePresetMessages(preset, {
        char: characterData,
        userName: 'User',
        messages: promptMsgs,
        worldInfoBefore: extractWorldInfo(promptMsgs, 'before_char_defs'),
        worldInfoAfter: extractWorldInfo(promptMsgs, 'after_char_defs'),
        modelName: model.name,
      })
    }
  } catch (err) {
    console.warn('[Preset] Failed to apply preset:', err)
  }
}

// ── Stage 3: Script Execution (Phase 3A) — pre-generation hook ──
if (session.characterId) {
  try {
    const scriptTrees = characterData?.extensions?.script_trees as ScriptTree[] || []
    const globalTrees = await getScriptStore().list('global')
    const allTrees = [...globalTrees, ...scriptTrees]
    // Execute pre-generation scripts (button-based execution is separate)
    // This is reserved for auto-execution scripts
  } catch (err) {
    console.warn('[ScriptEngine] Failed to execute scripts:', err)
  }
}
```

**Strategy:** All three stages are wrapped in try/catch — failure in any one doesn't block generation. Each stage is gated by the presence of its data (`worldBookId`, `presetId`, `script_trees`).

---

## Testing Strategy

### Phase 3A Tests (5 files)

| Test File | Coverage | Test Count (est.) |
|-----------|----------|-------------------|
| `script-store/__tests__/types.test.ts` | Schema validation, discriminator, flatten | 8 |
| `script-engine/__tests__/sandbox.test.ts` | HTML build, code fence strip, sandbox attrs | 6 |
| `script-engine/__tests__/api-proxy.test.ts` | Message routing, error handling, method dispatch | 10 |
| `components/script/__tests__/ScriptButton.test.tsx` | Render, click handler | 4 |
| `script-store/__tests__/store.test.ts` | CRUD operations | 6 |

### Phase 3B Tests (6 files)

| Test File | Coverage | Test Count (est.) |
|-----------|----------|-------------------|
| `world-book/__tests__/types.test.ts` | Schema validation, position enum | 6 |
| `world-book/__tests__/parser.test.ts` | File parse, V1/V2, error handling | 8 |
| `world-book/__tests__/matcher.test.ts` | Keyword, regex, constant, probability, groups, recursion | 15 |
| `world-book/__tests__/injector.test.ts` | Position injection, order sorting | 8 |
| `world-book/__tests__/resolver.test.ts` | Source merge strategies | 6 |
| `world-book/__tests__/store.test.ts` | CRUD | 5 |

### Phase 3C Tests (5 files)

| Test File | Coverage | Test Count (est.) |
|-----------|----------|-------------------|
| `presets/__tests__/types.test.ts` | Schema validation | 5 |
| `presets/__tests__/parser.test.ts` | File parse | 6 |
| `presets/__tests__/assembler.test.ts` | Message assembly order, template substitution | 10 |
| `presets/__tests__/macro-replacer.test.ts` | All {{macro}} variants | 10 |
| `presets/__tests__/store.test.ts` | CRUD | 5 |

### Integration Test

One integration test at orchestration level: full pipeline with character + world book + preset → correct final message array.

---

## Implementation Order (Recommended Parallel Tracks)

```
Day 1-2 (Parallel):
  Worker A: Phase 3A — Script Engine (Tasks 1-7)
    → types → store → sandbox → api-types → api-proxy → executor → UI
  Worker B: Phase 3B — World Book (Tasks 1-6)
    → types → parser → matcher → injector → resolver → store
  Worker C: Phase 3C — Preset Import (Tasks 1-5)
    → types → parser → macro-replacer → assembler → store

Day 3 (Sequential):
  Task X: Integration
    → session.ts schema changes (3 fields)
    → orchestration.ts pipeline injection (3 stages)
    → barrel export consolidation
    → full integration test
```

Each worker track has clear boundaries:
- **3A** extends `character/script-store/` and `character/script-engine/` — zero overlap with 3B/3C
- **3B** extends `character/world-book/` — zero overlap with 3A/3C
- **3C** extends `character/presets/` — zero overlap with 3A/3B
- **Integration** touches only `session.ts` + `orchestration.ts` — must be last

---

## Spec Coverage Check

| Spec Requirement | Phase | Task | Status |
|---|---|---|---|
| Script types (Script/ScriptFolder/ScriptTree) | 3A | 1 | 🔲 |
| Script store CRUD | 3A | 2 | 🔲 |
| iframe sandbox execution | 3A | 3 | 🔲 |
| TavernHelper API types | 3A | 4 | 🔲 |
| API proxy (P0 subset) | 3A | 5 | 🔲 |
| Script executor + lifecycle | 3A | 6 | 🔲 |
| ScriptButton + ScriptPanel UI | 3A | 7 | 🔲 |
| CharacterCard extensions.script_trees | 3A | 8 | 🔲 |
| World entry Zod schemas | 3B | 1 | 🔲 |
| World book JSON parser | 3B | 2 | 🔲 |
| 8-phase world info matcher | 3B | 3 | 🔲 |
| Position-based injection | 3B | 4 | 🔲 |
| Multi-source merge (3 strategies) | 3B | 5 | 🔲 |
| World book store CRUD | 3B | 6 | 🔲 |
| World book UI components | 3B | 7 | 🔲 |
| Preset Zod schemas | 3C | 1 | 🔲 |
| Preset JSON parser | 3C | 2 | 🔲 |
| Extended macro replacer | 3C | 3 | 🔲 |
| Prompt assembler | 3C | 4 | 🔲 |
| Preset store CRUD | 3C | 5 | 🔲 |
| Preset import dialog | 3C | 6 | 🔲 |
| Session schema: worldBookId, presetId | Integration | — | 🔲 |
| orchestration.ts: 3 pipeline stages | Integration | — | 🔲 |
| Graceful degradation (try/catch on all) | Integration | — | 🔲 |
| No impact when no characterId set | Integration | — | 🔲 |

---

## Non-Goals (What This Plan Does NOT Cover)

- GUI editors for world books, presets, or scripts (import-only in Phase 3)
- Vectorized matching for world info (requires embedding model integration — P3)
- STscript / automation_id execution (STscript is a SillyTavern-only engine)
- Expression images / sprites (P3)
- Audio player / logger / variable manager (JS-Slash-Runner toolbox features — P3)
- Script event listeners (`/event-emit` slash command — Phase B)
- Persona system (Phase 4)
- Theme/CSS injection (Phase 5)

---

## Total Files: 45 new, 3 modified

| Phase | New Files | Modified Files | Test Files |
|-------|-----------|----------------|------------|
| 3A (Script Engine) | 12 | 2 | 5 |
| 3B (World Book) | 13 | 1 | 6 |
| 3C (Preset Import) | 10 | 1 | 5 |
| Integration | 0 | 2 | 0 |
| **Total** | **35** | **6** | **16** |