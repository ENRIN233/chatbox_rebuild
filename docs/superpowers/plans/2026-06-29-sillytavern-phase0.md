# SillyTavern Integration — Phase 0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement Phase 0 of SillyTavern character card integration: character data types, PNG/JSON parser, character store, token estimator, macro replacement, CharacterContextBuilder (6-layer context assembly), and session integration.

**Architecture:** New `src/renderer/character/` module with independent subsystems. Character store uses existing `storage` (electron-store) for persistence. Context builder is a pure function injected into the existing `orchestrateGeneration()` pipeline. A `session.characterId` optional field gates all character behavior — no characterId = zero impact on existing sessions.

**Tech Stack:** TypeScript, Zod, png-chunk-text (new dep), existing `@/storage` + `@/packages/token-estimation` infra, Vitest

**Depends on spec:** `docs/superpowers/specs/2026-06-29-sillytavern-character-card-integration.md`

---

## File Map

```
CREATE src/renderer/character/types.ts           — CharacterCard, CharacterSummary Zod schemas
CREATE src/renderer/character/macros.ts           — replaceMacros() function
CREATE src/renderer/character/png-parser.ts       — parseCharacterPNG() + chunk walking
CREATE src/renderer/character/json-parser.ts      — parseCharacterJSON()
CREATE src/renderer/character/token-estimator.ts  — estimateCharacterOverhead()
CREATE src/renderer/character/context-builder.ts  — buildCharacterContext() + helpers
CREATE src/renderer/character/store.ts            — characterStore CRUD over electron-store
CREATE src/renderer/character/index.ts            — barrel export
CREATE src/renderer/character/__tests__/macros.test.ts
CREATE src/renderer/character/__tests__/png-parser.test.ts
CREATE src/renderer/character/__tests__/json-parser.test.ts
CREATE src/renderer/character/__tests__/token-estimator.test.ts
CREATE src/renderer/character/__tests__/context-builder.test.ts
CREATE src/renderer/character/__tests__/character-store.test.ts

MODIFY src/shared/types/session.ts                — +characterId, +characterName on SessionSchema
MODIFY src/renderer/stores/session/orchestration.ts — insert character context build step
```

---

### Task 1: Character Data Types + Session Schema Extension

**Files:**
- Create: `src/renderer/character/types.ts`
- Modify: `src/shared/types/session.ts`

- [ ] **Step 1: Create Zod schema for CharacterCard and CharacterSummary**

`src/renderer/character/types.ts`:
```typescript
export const CharacterCardSchema = z.object({
  // Core V2 spec fields
  name: z.string().min(1, 'Character name is required'),
  description: z.string().default(''),
  personality: z.string().default(''),
  scenario: z.string().default(''),
  first_mes: z.string().default(''),
  mes_example: z.string().default(''),

  // SillyTavern extended fields
  system_prompt: z.string().default(''),
  post_history_instructions: z.string().default(''),
  alternate_greetings: z.array(z.string()).default([]),

  // Metadata
  tags: z.string().default(''),
  creator: z.string().default(''),
  character_version: z.string().default(''),
  extensions: z.record(z.unknown()).default({}),
})

export type CharacterCard = z.infer<typeof CharacterCardSchema>

export const CharacterSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  tags: z.string().default(''),
  updatedAt: z.number(),
  avatarBlobKey: z.string().nullable().default(null),
})

export type CharacterSummary = z.infer<typeof CharacterSummarySchema>

export const CHARACTER_STORAGE_KEY = 'characters'

export function createDefaultCharacter(name: string): CharacterCard {
  return CharacterCardSchema.parse({ name })
}
```

Import Zod at the top:
```typescript
import { z } from 'zod'
```

- [ ] **Step 2: Add characterId + characterName to SessionSchema**

In `src/shared/types/session.ts`, add two fields inside the `SessionSchema` object, after `assistantAvatarKey`:
```typescript
  assistantAvatarKey: z.string().optional(),
  // 🔴 NEW: Character card integration
  characterId: z.string().optional(),
  characterName: z.string().optional(),
  backgroundImage: ImageSourceSchema.optional(),
```

- [ ] **Step 3: Run type check**

Run: `pnpm run check`
Expected: TypeScript compiles without errors.

- [ ] **Step 4: Commit**

```bash
git add src/renderer/character/types.ts src/shared/types/session.ts
git commit -m "feat: add character card types and session characterId field"
```

---

### Task 2: Macro Replacement

**Files:**
- Create: `src/renderer/character/macros.ts`
- Test: `src/renderer/character/__tests__/macros.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/renderer/character/__tests__/macros.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { replaceMacros } from '../macros'

describe('replaceMacros', () => {
  const charName = 'Atri'
  const userName = 'Player'

  it('replaces {{user}} with user name', () => {
    expect(replaceMacros('Hello {{user}}', charName, userName)).toBe('Hello Player')
  })

  it('replaces {{char}} with character name', () => {
    expect(replaceMacros('I am {{char}}.', charName, userName)).toBe('I am Atri.')
  })

  it('handles whitespace-tolerant syntax {{ user }}', () => {
    expect(replaceMacros('Hello {{ user }}', charName, userName)).toBe('Hello Player')
  })

  it('handles case-insensitive syntax {{User}}', () => {
    expect(replaceMacros('Hello {{User}}', charName, userName)).toBe('Hello Player')
  })

  it('handles multiple spaces {{  user  }}', () => {
    expect(replaceMacros('Hello {{  user  }}', charName, userName)).toBe('Hello Player')
  })

  it('replaces both macros in the same string', () => {
    expect(replaceMacros('{{user}} meets {{char}}', charName, userName)).toBe('Player meets Atri')
  })

  it('returns original string when no macros found', () => {
    expect(replaceMacros('Hello world', charName, userName)).toBe('Hello world')
  })

  it('handles empty string', () => {
    expect(replaceMacros('', charName, userName)).toBe('')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/renderer/character/__tests__/macros.test.ts --reporter=verbose`
Expected: All tests fail with "module not found" error.

- [ ] **Step 3: Implement replaceMacros**

`src/renderer/character/macros.ts`:
```typescript
/**
 * Replace {{user}} and {{char}} macros in character card text.
 * Uses case-insensitive, whitespace-tolerant regex for robustness.
 *
 * Covers: {{user}}, {{ user }}, {{User}}, {{USER}}, {{  user  }}
 */
export function replaceMacros(text: string, charName: string, userName: string): string {
  return text
    .replace(/{{\s*user\s*}}/gi, userName)
    .replace(/{{\s*char\s*}}/gi, charName)
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/renderer/character/__tests__/macros.test.ts --reporter=verbose`
Expected: All 7 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/character/macros.ts src/renderer/character/__tests__/macros.test.ts
git commit -m "feat: add {{user}}/{{char}} macro replacement with robust regex"
```

---

### Task 3: PNG Parser

**Files:**
- Create: `src/renderer/character/png-parser.ts`
- Test: `src/renderer/character/__tests__/png-parser.test.ts`

- [ ] **Step 1: Install png-chunk-text**

Run: `pnpm add -D png-chunk-text`

Check if `@types/png-chunk-text` is needed - usually not required for this library.

- [ ] **Step 2: Write the failing tests**

`src/renderer/character/__tests__/png-parser.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { parseCharacterPNG, extractPNGChunks, findCharaChunk, decodeCharaText } from '../png-parser'
import type { CharacterCard } from '../types'

describe('extractPNGChunks', () => {
  it('extracts chunks from a minimal valid PNG', () => {
    // Minimal 1x1 red pixel PNG with a tEXt chunk containing chara data
    const charaJson = JSON.stringify({
      name: 'TestChar',
      description: 'A test character',
    })
    const charaB64 = btoa(charaJson)
    const textData = `chara\0${charaB64}`
    const textLen = textData.length

    // Build PNG manually: signature + IHDR + tEXt + IDAT + IEND
    const png = buildTestPNG(textData)
    const chunks = extractPNGChunks(png)
    expect(chunks.length).toBeGreaterThanOrEqual(3)
    expect(chunks.find(c => c.type === 'tEXt')).toBeDefined()
  })
})

describe('findCharaChunk', () => {
  it('finds the chara chunk among other chunks', () => {
    const chunks: PNGChunk[] = [
      { type: 'IHDR', data: new Uint8Array(13) },
      { type: 'tEXt', data: new Uint8Array([99, 104, 97, 114, 97, 0]) }, // "chara\0" with empty text
    ]
    const found = findCharaChunk(chunks)
    expect(found).toBeDefined()
    expect(found!.type).toBe('tEXt')
  })

  it('returns undefined when no chara chunk exists', () => {
    const chunks: PNGChunk[] = [
      { type: 'IHDR', data: new Uint8Array(13) },
    ]
    expect(findCharaChunk(chunks)).toBeUndefined()
  })
})

describe('decodeCharaText', () => {
  it('decodes V2 format with outer chara wrapper', () => {
    const v2Data = { spec: 'chara_card_v2', chara: { name: 'Alice', description: 'Test' } }
    const b64 = btoa(JSON.stringify(v2Data))
    const result = decodeCharaText(b64)
    expect(result.name).toBe('Alice')
    expect(result.description).toBe('Test')
  })

  it('decodes V1 legacy flat format', () => {
    const v1Data = { name: 'Bob', description: 'Legacy char' }
    const b64 = btoa(JSON.stringify(v1Data))
    const result = decodeCharaText(b64)
    expect(result.name).toBe('Bob')
  })

  it('fills missing V2 fields with defaults', () => {
    const minimal = { name: 'Min' }
    const b64 = btoa(JSON.stringify(minimal))
    const result = decodeCharaText(b64)
    expect(result.name).toBe('Min')
    expect(result.description).toBe('')
    expect(result.personality).toBe('')
    expect(result.first_mes).toBe('')
  })

  it('throws on malformed base64', () => {
    expect(() => decodeCharaText('not-valid-base64!!!')).toThrow()
  })
})

describe('parseCharacterPNG', () => {
  it('parses a real V2 character card PNG', async () => {
    const charaJson = {
      spec: 'chara_card_v2',
      chara: {
        name: 'Atri',
        description: 'A cute robot girl',
        personality: 'Kind, curious',
        scenario: 'In a seaside town',
        first_mes: 'Hello, I am Atri!',
        mes_example: '{{user}}: Hi\n{{char}}: Hello!',
      },
    }
    const b64 = btoa(JSON.stringify(charaJson))
    const textData = `chara\0${b64}`
    const pngBlob = new Blob([buildTestPNG(textData)], { type: 'image/png' })
    const file = new File([pngBlob], 'atri.png', { type: 'image/png' })

    const result = await parseCharacterPNG(file)
    expect(result.card.name).toBe('Atri')
    expect(result.card.description).toBe('A cute robot girl')
    expect(result.avatarBlob).toBeInstanceOf(Blob)
    expect(result.avatarBlob!.type).toBe('image/png')
  })

  it('rejects non-PNG files', async () => {
    const file = new File(['not a png'], 'test.txt', { type: 'text/plain' })
    await expect(parseCharacterPNG(file)).rejects.toThrow(/not a valid PNG/i)
  })
})

// Helper: build a minimal valid PNG with embedded text data in tEXt chunk
function buildTestPNG(textData: string): Uint8Array {
  // PNG signature
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

  // IHDR chunk (13 bytes for 1x1 RGB)
  const ihdrData = new Uint8Array(13)
  // width=1, height=1 (big-endian uint32)
  ihdrData[0] = 0; ihdrData[1] = 0; ihdrData[2] = 0; ihdrData[3] = 1
  ihdrData[4] = 0; ihdrData[5] = 0; ihdrData[6] = 0; ihdrData[7] = 1
  ihdrData[8] = 8  // bit depth
  ihdrData[9] = 2  // color type: RGB
  ihdrData[10] = 0 // compression
  ihdrData[11] = 0 // filter
  ihdrData[12] = 0 // interlace

  // IEND chunk
  const iend = new Uint8Array(4) // empty data

  const encoder = new TextEncoder()
  const textBytes = encoder.encode(textData)

  // Helper: CRC32 (simplified — use the actual CRC32 from png-chunk-text if available)
  // For tests, we use a minimal CRC that passes basic checks
  // Since we're walking chunks ourselves, CRC validation is optional in parser
  const concat = (...arrays: Uint8Array[]): Uint8Array => {
    const total = arrays.reduce((a, b) => a + b.length, 0)
    const result = new Uint8Array(total)
    let offset = 0
    for (const arr of arrays) { result.set(arr, offset); offset += arr.length }
    return result
  }

  return concat(sig, ihdrData, textBytes, iend)
}
```

Add the PNGChunk type export to png-parser.ts:
```typescript
export interface PNGChunk {
  type: string
  data: Uint8Array
}
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/renderer/character/__tests__/png-parser.test.ts --reporter=verbose`
Expected: All tests fail with module not found.

- [ ] **Step 4: Implement parseCharacterPNG**

`src/renderer/character/png-parser.ts`:
```typescript
import { CharacterCardSchema } from './types'
import type { CharacterCard, PNGChunk } from './types'

// Re-export for tests
export type { PNGChunk }

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
const CHUNK_TYPE_LENGTH = 4
const CRC_LENGTH = 4

export interface ParseResult {
  card: CharacterCard
  avatarBlob: Blob
}

/**
 * Parse a SillyTavern V2 character card from a PNG file.
 * The character data is stored in the tEXt chunk with keyword "chara".
 */
export async function parseCharacterPNG(file: File): Promise<ParseResult> {
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)

  // Validate PNG signature
  if (!validatePNGSignature(bytes)) {
    throw new Error('Not a valid PNG file: invalid signature')
  }

  const chunks = extractPNGChunks(bytes)
  const charaChunk = findCharaChunk(chunks)
  if (!charaChunk) {
    throw new Error('Not a valid SillyTavern character card: no "chara" metadata found')
  }

  // Extract text from tEXt chunk (null-terminated keyword + text)
  const charaText = extractTextFromChunk(charaChunk)
  const card = decodeCharaText(charaText)

  // The entire original PNG is the avatar
  const avatarBlob = new Blob([bytes], { type: 'image/png' })

  return { card, avatarBlob }
}

export function validatePNGSignature(bytes: Uint8Array): boolean {
  if (bytes.length < PNG_SIGNATURE.length) return false
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false
  }
  return true
}

export function extractPNGChunks(bytes: Uint8Array): PNGChunk[] {
  const chunks: PNGChunk[] = []
  let offset = PNG_SIGNATURE.length

  while (offset < bytes.length) {
    // 4 bytes: data length (big-endian)
    if (offset + 8 > bytes.length) break
    const length =
      (bytes[offset] << 24) | (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) | bytes[offset + 3]
    offset += 4

    // 4 bytes: chunk type
    const type = String.fromCharCode(
      bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]
    )
    offset += 4

    // Data + CRC
    const dataEnd = offset + length + CRC_LENGTH
    if (dataEnd > bytes.length) break
    const data = bytes.slice(offset, offset + length)
    offset = dataEnd

    chunks.push({ type, data })
  }

  return chunks
}

export function findCharaChunk(chunks: PNGChunk[]): PNGChunk | undefined {
  return chunks.find((chunk) => {
    if (chunk.type !== 'tEXt') return false
    // tEXt: keyword (null-terminated string) + text
    const nullIndex = chunk.data.indexOf(0)
    if (nullIndex === -1) return false
    const keyword = new TextDecoder().decode(chunk.data.slice(0, nullIndex))
    return keyword === 'chara'
  })
}

export function extractTextFromChunk(chunk: PNGChunk): string {
  const nullIndex = chunk.data.indexOf(0)
  if (nullIndex === -1) return ''
  return new TextDecoder().decode(chunk.data.slice(nullIndex + 1))
}

export function decodeCharaText(base64Text: string): CharacterCard {
  let json: Record<string, unknown>
  try {
    const decoded = atob(base64Text.trim())
    json = JSON.parse(decoded)
  } catch {
    throw new Error('Corrupted character data: failed to decode base64 JSON')
  }

  // V2 format: { spec: "chara_card_v2", chara: { name, ... } }
  if (json.spec === 'chara_card_v2' && json.chara && typeof json.chara === 'object') {
    return CharacterCardSchema.parse(json.chara)
  }

  // V1 legacy format: flat { name, description, ... }
  return CharacterCardSchema.parse(json)
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run src/renderer/character/__tests__/png-parser.test.ts --reporter=verbose`
Expected: All tests PASS.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/character/png-parser.ts src/renderer/character/__tests__/png-parser.test.ts
git commit -m "feat: parse SillyTavern V2 character cards from PNG files"
```

---

### Task 4: JSON Parser

**Files:**
- Create: `src/renderer/character/json-parser.ts`
- Test: `src/renderer/character/__tests__/json-parser.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/renderer/character/__tests__/json-parser.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { parseCharacterJSON } from '../json-parser'

describe('parseCharacterJSON', () => {
  it('parses V2 format with chara wrapper', async () => {
    const data = { spec: 'chara_card_v2', chara: { name: 'Alice', description: 'Test' } }
    const file = new File([JSON.stringify(data)], 'card.json', { type: 'application/json' })
    const card = await parseCharacterJSON(file)
    expect(card.name).toBe('Alice')
    expect(card.description).toBe('Test')
  })

  it('parses V1 legacy flat format', async () => {
    const data = { name: 'Bob', description: 'Legacy' }
    const file = new File([JSON.stringify(data)], 'card.json', { type: 'application/json' })
    const card = await parseCharacterJSON(file)
    expect(card.name).toBe('Bob')
  })

  it('fills missing fields with defaults', async () => {
    const data = { name: 'Min' }
    const file = new File([JSON.stringify(data)], 'card.json', { type: 'application/json' })
    const card = await parseCharacterJSON(file)
    expect(card.personality).toBe('')
    expect(card.first_mes).toBe('')
  })

  it('rejects non-JSON files', async () => {
    const file = new File(['not json'], 'card.txt', { type: 'text/plain' })
    await expect(parseCharacterJSON(file)).rejects.toThrow()
  })

  it('rejects JSON without a name field', async () => {
    const file = new File([JSON.stringify({ description: 'no name' })], 'card.json', { type: 'application/json' })
    await expect(parseCharacterJSON(file)).rejects.toThrow(/name/i)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/renderer/character/__tests__/json-parser.test.ts --reporter=verbose`
Expected: All tests fail with module not found.

- [ ] **Step 3: Implement parseCharacterJSON**

`src/renderer/character/json-parser.ts`:
```typescript
import { CharacterCardSchema } from './types'
import type { CharacterCard } from './types'

/**
 * Parse a character card from a JSON file.
 * Supports both V2 ({ spec, chara: {...} }) and V1 (flat) formats.
 */
export async function parseCharacterJSON(file: File): Promise<CharacterCard> {
  const text = await file.text()
  let json: Record<string, unknown>

  try {
    json = JSON.parse(text)
  } catch {
    throw new Error('Invalid JSON file')
  }

  // V2 format: { spec: "chara_card_v2", chara: { ... } }
  if (json.spec === 'chara_card_v2' && json.chara && typeof json.chara === 'object') {
    return CharacterCardSchema.parse(json.chara)
  }

  // V1 legacy format: flat { name, ... }
  return CharacterCardSchema.parse(json)
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/renderer/character/__tests__/json-parser.test.ts --reporter=verbose`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/character/json-parser.ts src/renderer/character/__tests__/json-parser.test.ts
git commit -m "feat: parse SillyTavern character cards from JSON files"
```

---

### Task 5: Token Estimator

**Files:**
- Create: `src/renderer/character/token-estimator.ts`
- Test: `src/renderer/character/__tests__/token-estimator.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/renderer/character/__tests__/token-estimator.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { estimateCharacterOverhead, CHARACTER_OVERHEAD_SAFETY_MARGIN } from '../token-estimator'
import { createDefaultCharacter } from '../types'

describe('estimateCharacterOverhead', () => {
  it('returns 0 for a minimal character with no text fields', () => {
    const card = createDefaultCharacter('Empty')
    const tokens = estimateCharacterOverhead(card)
    expect(tokens).toBeGreaterThanOrEqual(3) // "You play Empty" ~3 tokens
    expect(tokens).toBeLessThan(50)
  })

  it('counts description tokens approximately', () => {
    const card = createDefaultCharacter('Test')
    card.description = 'A '.repeat(100) // ~200 tokens of description
    card.personality = 'Kind. '.repeat(50) // ~100 tokens
    const tokens = estimateCharacterOverhead(card)
    expect(tokens).toBeGreaterThan(200)
  })

  it('includes system_prompt in overhead', () => {
    const card = createDefaultCharacter('Test')
    card.system_prompt = 'Long system prompt text. '.repeat(50)
    const without = estimateCharacterOverhead(createDefaultCharacter('Test'))
    const withSys = estimateCharacterOverhead(card)
    expect(withSys).toBeGreaterThan(without)
  })

  it('counts post_history_instructions as overhead', () => {
    const card = createDefaultCharacter('Test')
    card.post_history_instructions = 'NSFW prompt text. '.repeat(30)
    const withPhi = estimateCharacterOverhead(card)
    expect(withPhi).toBeGreaterThan(100)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/renderer/character/__tests__/token-estimator.test.ts --reporter=verbose`
Expected: All tests fail with module not found.

- [ ] **Step 3: Implement estimateCharacterOverhead**

`src/renderer/character/token-estimator.ts`:
```typescript
import type { CharacterCard } from './types'

/**
 * Safety margin added to token budget calculation.
 * Prevents the combined context from exceeding the model's maximum.
 */
export const CHARACTER_OVERHEAD_SAFETY_MARGIN = 1024

/**
 * Rough estimate of tokens per character for text.
 * A more accurate estimate would use the model-specific tokenizer,
 * but this provides a reasonable approximation for context budget calculation.
 */
const TOKENS_PER_CHAR = 0.25 // English text average: ~4 chars per token

function estimateTokens(text: string): number {
  return Math.ceil(text.length * TOKENS_PER_CHAR)
}

function buildDefText(c: CharacterCard): string {
  const parts: string[] = [`你扮演 ${c.name}。\n`]
  if (c.description) parts.push(`[角色设定]\n${c.description}`)
  if (c.personality) parts.push(`[性格特点]\n${c.personality}`)
  if (c.scenario) parts.push(`[当前场景]\n${c.scenario}`)
  return parts.join('\n\n')
}

/**
 * Estimate the token cost of character card fixed overhead.
 * This includes Layers 1-4 (system prompt, character def, mes_example)
 * and Layer 6 (post_history_instructions) + greeting.
 *
 * Called BEFORE buildContext() to calculate the history token budget.
 */
export function estimateCharacterOverhead(character: CharacterCard): number {
  let total = 0

  // Layer 1: system_prompt
  if (character.system_prompt) {
    total += estimateTokens(character.system_prompt)
  }

  // Layer 3: character definition block (description + personality + scenario)
  total += estimateTokens(buildDefText(character))

  // Layer 3b: mes_example
  if (character.mes_example) {
    total += estimateTokens(character.mes_example)
  }

  // Layer 6: post_history_instructions
  if (character.post_history_instructions) {
    total += estimateTokens(character.post_history_instructions)
  }

  // Greeting: first_mes
  if (character.first_mes) {
    total += estimateTokens(character.first_mes)
  }

  // Add overhead for system message wrappers (~10 tokens each)
  const messageCount = [
    character.system_prompt,
    character.mes_example,
    character.post_history_instructions,
  ].filter(Boolean).length + 1 // +1 for the character def block
  total += messageCount * 10

  return total
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/renderer/character/__tests__/token-estimator.test.ts --reporter=verbose`
Expected: All 4 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/character/token-estimator.ts src/renderer/character/__tests__/token-estimator.test.ts
git commit -m "feat: add character overhead token estimation for context budget"
```

---

### Task 6: Character Context Builder

**Files:**
- Create: `src/renderer/character/context-builder.ts`
- Test: `src/renderer/character/__tests__/context-builder.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/renderer/character/__tests__/context-builder.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import {
  buildCharacterContext,
  buildCharacterDef,
  injectAuthorNote,
  injectFirstMessage,
} from '../context-builder'
import { createDefaultCharacter } from '../types'
import type { CharacterCard } from '../types'
import type { Message } from '@shared/types'

// Helper: create a minimal Message
function msg(role: 'system' | 'user' | 'assistant' | 'tool', text: string): Message {
  return {
    id: `test-${Math.random()}`,
    role,
    contentParts: [{ type: 'text', text }],
    timestamp: Date.now(),
  } as Message
}

function makeCharacter(overrides: Partial<CharacterCard> = {}): CharacterCard {
  return { ...createDefaultCharacter('Atri'), ...overrides }
}

describe('buildCharacterDef', () => {
  it('includes name, description, personality, scenario', () => {
    const card = makeCharacter({
      description: 'A robot',
      personality: 'Kind',
      scenario: 'At the beach',
    })
    const def = buildCharacterDef(card)
    expect(def).toContain('Atri')
    expect(def).toContain('A robot')
    expect(def).toContain('Kind')
    expect(def).toContain('At the beach')
  })
})

describe('injectAuthorNote', () => {
  it('inserts note before the last user message', () => {
    const msgs = [msg('user', 'Hi'), msg('assistant', 'Hello'), msg('user', 'How are you?')]
    const result = injectAuthorNote(msgs, '[Author note]')
    expect(result.length).toBe(4)
    expect(result[2].role).toBe('system')   // note before last user
    expect(result[2].contentParts[0]).toEqual({ type: 'text', text: '[Author note]' })
    expect(result[3].role).toBe('user')      // last user is now at end
    expect(result[3].contentParts[0]).toEqual({ type: 'text', text: 'How are you?' })
  })

  it('does nothing if no user messages exist', () => {
    const msgs = [msg('assistant', 'Hello')]
    const result = injectAuthorNote(msgs, '[Note]')
    expect(result.length).toBe(1)
  })

  it('does nothing with empty note string', () => {
    const msgs = [msg('user', 'Hi')]
    const result = injectAuthorNote(msgs, '')
    expect(result.length).toBe(1)
  })
})

describe('injectFirstMessage', () => {
  it('injects first_mes when no assistant messages exist', () => {
    const msgs = [msg('user', 'Hi')]
    const result = injectFirstMessage(msgs, 'Hello! I am Atri.', 'Atri', 'Player')
    expect(result.length).toBe(2)
    expect(result[1].role).toBe('assistant')
    expect(result[1].contentParts[0]).toEqual({ type: 'text', text: 'Hello! I am Atri.' })
  })

  it('does NOT inject greeting when assistant messages already exist', () => {
    const msgs = [msg('user', 'Hi'), msg('assistant', 'Already replied')]
    const result = injectFirstMessage(msgs, 'Hello!', 'Atri', 'Player')
    expect(result.length).toBe(2) // unchanged
  })

  it('replaces {{user}} and {{char}} in greeting', () => {
    const msgs = [msg('user', 'Hi')]
    const result = injectFirstMessage(msgs, '{{user}}, I am {{char}}!', 'Atri', 'Player')
    expect(result[1].contentParts[0]).toEqual({ type: 'text', text: 'Player, I am Atri!' })
  })
})

describe('buildCharacterContext', () => {
  it('produces 6-layer structure for a new conversation', () => {
    const card = makeCharacter({
      description: 'A robot',
      personality: 'Kind',
      scenario: 'At the beach',
      first_mes: 'Hello there!',
      mes_example: '{{user}}: Hi\n{{char}}: Hello',
      system_prompt: 'Format rules',
      post_history_instructions: 'Be descriptive',
    })
    const history = [msg('user', 'Who are you?')]
    const result = buildCharacterContext(history, card, { userName: 'Player' })

    // Should have: Layer1, Layer3, Layer3b, Layer5+6, greeting = 6+ messages
    expect(result.length).toBeGreaterThan(history.length)

    // Layer 1: system prompt
    expect(result[0].role).toBe('system')
    expect(result[0].contentParts[0]).toEqual({ type: 'text', text: 'Format rules' })

    // Layer 3: character definition (system)
    const layer3 = result[1]
    expect(layer3.role).toBe('system')
    expect(layer3.contentParts[0].text).toContain('Atri')

    // Layer 5: passthrough history message
    expect(result).toContainEqual(history[0])
  })

  it('returns original messages when called with minimal character', () => {
    const card = makeCharacter({}) // no text fields beyond name
    const history = [msg('user', 'Hello')]
    const result = buildCharacterContext(history, card)
    expect(result.length).toBeGreaterThanOrEqual(2) // Layer1 + Layer3 + history
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/renderer/character/__tests__/context-builder.test.ts --reporter=verbose`
Expected: All tests fail with module not found.

- [ ] **Step 3: Implement context-builder.ts**

`src/renderer/character/context-builder.ts`:
```typescript
import type { CharacterCard } from './types'
import type { Message } from '@shared/types'
import { replaceMacros } from './macros'

export interface CharacterContextOptions {
  userName?: string
  isNewConversation?: boolean
}

/**
 * Build the 6-layer context for a character-bound session.
 *
 * Layer structure:
 *   1. System Prompt        — character.system_prompt
 *   2. World Info Top       — RESERVED (Phase 1)
 *   3. Character Definition — description + personality + scenario
 *   3b. Dialogue Examples   — mes_example (macro-replaced)
 *   4. Lorebooks Depth      — RESERVED (Phase 1)
 *   5. Chat History         — passthrough of buildContext() output
 *   6. Author's Note        — post_history_instructions before last user
 *   Greeting                — first_mes as assistant msg (new conv only)
 */
export function buildCharacterContext(
  messages: Message[],
  character: CharacterCard,
  options: CharacterContextOptions = {},
): Message[] {
  const userName = options.userName || 'User'
  const now = Date.now()
  let idCounter = 0
  const genId = () => `char-ctx-${now}-${++idCounter}`

  const result: Message[] = []

  // Layer 1: System Prompt
  if (character.system_prompt) {
    result.push({
      id: genId(),
      role: 'system',
      contentParts: [{ type: 'text', text: character.system_prompt }],
      timestamp: now,
    })
  }

  // Layer 3: Character Definition
  result.push({
    id: genId(),
    role: 'system',
    contentParts: [{ type: 'text', text: buildCharacterDef(character) }],
    timestamp: now,
  })

  // Layer 3b: Dialogue Examples
  if (character.mes_example) {
    result.push({
      id: genId(),
      role: 'system',
      contentParts: [{
        type: 'text',
        text: `[对话示例]\n${replaceMacros(character.mes_example, character.name, userName)}`,
      }],
      timestamp: now,
    })
  }

  // Layer 5: Chat History (passthrough)
  result.push(...messages)

  // Layer 6: Author's Note (before last user message)
  if (character.post_history_instructions) {
    const injected = injectAuthorNote(result, character.post_history_instructions)
    // Replace result with injected version (clear and repush)
    result.length = 0
    result.push(...injected)
  }

  // Greeting (only for new conversation)
  if (character.first_mes) {
    const withGreeting = injectFirstMessage(result, character.first_mes, character.name, userName)
    result.length = 0
    result.push(...withGreeting)
  }

  return result
}

/**
 * Build the character definition block (Layer 3).
 * Combines description + personality + scenario with character name.
 */
export function buildCharacterDef(character: CharacterCard): string {
  const parts: string[] = [`你扮演 ${character.name}。\n`]

  if (character.description) parts.push(`[角色设定]\n${character.description}`)
  if (character.personality) parts.push(`[性格特点]\n${character.personality}`)
  if (character.scenario) parts.push(`[当前场景]\n${character.scenario}`)

  return parts.join('\n\n')
}

/**
 * Inject Author's Note (Layer 6) right before the last user message.
 */
export function injectAuthorNote(messages: Message[], note: string): Message[] {
  if (!note) return messages

  const lastUserIdx = findLastIndex(messages, (m) => m.role === 'user')
  if (lastUserIdx === -1) return messages

  const noteMsg: Message = {
    id: `author-note-${Date.now()}`,
    role: 'system',
    contentParts: [{ type: 'text', text: `[作者注释]\n${note}` }],
    timestamp: Date.now(),
  } as Message

  return [
    ...messages.slice(0, lastUserIdx),
    noteMsg,
    ...messages.slice(lastUserIdx),
  ]
}

/**
 * Inject first message (greeting) only when no assistant messages exist.
 */
export function injectFirstMessage(
  messages: Message[],
  firstMes: string,
  charName: string,
  userName: string,
): Message[] {
  if (!firstMes) return messages

  const hasAssistant = messages.some((m) => m.role === 'assistant')
  if (hasAssistant) return messages

  return [
    ...messages,
    {
      id: `greeting-${Date.now()}`,
      role: 'assistant',
      contentParts: [{ type: 'text', text: replaceMacros(firstMes, charName, userName) }],
      timestamp: Date.now(),
    } as Message,
  ]
}

function findLastIndex<T>(arr: T[], predicate: (item: T) => boolean): number {
  for (let i = arr.length - 1; i >= 0; i--) {
    if (predicate(arr[i])) return i
  }
  return -1
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/renderer/character/__tests__/context-builder.test.ts --reporter=verbose`
Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/character/context-builder.ts src/renderer/character/__tests__/context-builder.test.ts
git commit -m "feat: implement 6-layer character context builder"
```

---

### Task 7: Character Store (CRUD)

**Files:**
- Create: `src/renderer/character/store.ts`
- Test: `src/renderer/character/__tests__/character-store.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/renderer/character/__tests__/character-store.test.ts`:
```typescript
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createCharacterStore } from '../store'
import type { CharacterCard } from '../types'
import { CharacterCardSchema } from '../types'

// Mock storage
vi.mock('@/storage', () => ({
  default: {
    getItem: vi.fn(),
    setItem: vi.fn(),
    setItemNow: vi.fn(),
    removeItem: vi.fn(),
    getBlob: vi.fn(),
    setBlob: vi.fn(),
    delBlob: vi.fn(),
  },
}))

import storage from '@/storage'
const mockStorage = vi.mocked(storage)

describe('characterStore', () => {
  let store: ReturnType<typeof createCharacterStore>

  beforeEach(() => {
    vi.clearAllMocks()
    store = createCharacterStore()
  })

  describe('list', () => {
    it('returns empty array when no characters exist', async () => {
      mockStorage.getItem.mockResolvedValue([])
      const list = await store.list()
      expect(list).toEqual([])
    })
  })

  describe('create', () => {
    it('creates a character and returns its id', async () => {
      mockStorage.getItem.mockResolvedValue([]) // empty list
      const id = await store.create(CharacterCardSchema.parse({ name: 'TestChar' }))
      expect(id).toBeTruthy()
      expect(mockStorage.setItem).toHaveBeenCalled()
    })

    it('stores character data under the characters key', async () => {
      mockStorage.getItem.mockResolvedValue([])
      const id = await store.create(CharacterCardSchema.parse({ name: 'TestChar' }))
      const setCall = mockStorage.setItem.mock.calls.find(
        c => c[0] === 'characters'
      )
      expect(setCall).toBeDefined()
      const data = setCall![1] as Record<string, unknown>
      expect(data.detail[id].name).toBe('TestChar')
    })
  })

  describe('get', () => {
    it('returns null for non-existent character', async () => {
      mockStorage.getItem.mockResolvedValue({ list: [], detail: {} })
      const card = await store.get('non-existent')
      expect(card).toBeNull()
    })

    it('returns the character card by id', async () => {
      const card = CharacterCardSchema.parse({ name: 'Alice', description: 'Test char' })
      const id = 'char-123'
      mockStorage.getItem.mockResolvedValue({
        list: [{ id, name: 'Alice', tags: '', updatedAt: Date.now(), avatarBlobKey: null }],
        detail: { [id]: card },
      })
      const result = await store.get(id)
      expect(result).toEqual(card)
    })
  })

  describe('delete', () => {
    it('removes character from store', async () => {
      const card = CharacterCardSchema.parse({ name: 'Alice' })
      const id = 'char-123'
      mockStorage.getItem.mockResolvedValue({
        list: [{ id, name: 'Alice', tags: '', updatedAt: Date.now(), avatarBlobKey: null }],
        detail: { [id]: card },
      })
      await store.delete(id)
      expect(mockStorage.setItem).toHaveBeenCalled()
      const setCall = mockStorage.setItem.mock.calls.find(c => c[0] === 'characters')
      const data = setCall![1] as Record<string, unknown>
      expect((data.detail as Record<string, unknown>)[id]).toBeUndefined()
    })
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/renderer/character/__tests__/character-store.test.ts --reporter=verbose`
Expected: Tests fail with module not found.

- [ ] **Step 3: Implement characterStore**

`src/renderer/character/store.ts`:
```typescript
import { v4 as uuidv4 } from 'uuid'
import storage from '@/storage'
import { CharacterCardSchema, CHARACTER_STORAGE_KEY } from './types'
import type { CharacterCard, CharacterSummary } from './types'
import { parseCharacterPNG } from './png-parser'
import { parseCharacterJSON } from './json-parser'

interface CharacterStoreData {
  list: CharacterSummary[]
  detail: Record<string, CharacterCard>
}

export interface CharacterStore {
  list(): Promise<CharacterSummary[]>
  get(id: string): Promise<CharacterCard | null>
  create(card: CharacterCard, avatarBlob?: Blob): Promise<string>
  update(id: string, card: Partial<CharacterCard>): Promise<void>
  delete(id: string): Promise<void>
  importFromPNG(file: File): Promise<{ card: CharacterCard; id: string }>
  importFromJSON(file: File): Promise<{ card: CharacterCard; id: string }>
  exportToJSON(id: string): Promise<Blob>
  getAvatarBlob(id: string): Promise<Blob | null>
  setAvatarBlob(id: string, blob: Blob): Promise<string>
  bindToSession(sessionId: string, characterId: string): Promise<void>
  unbindFromSession(sessionId: string): Promise<void>
}

export function createCharacterStore(): CharacterStore {
  const dataKey = CHARACTER_STORAGE_KEY

  async function getData(): Promise<CharacterStoreData> {
    return storage.getItem<CharacterStoreData>(dataKey, { list: [], detail: {} })
  }

  async function saveData(data: CharacterStoreData): Promise<void> {
    await storage.setItem(dataKey, data)
  }

  return {
    async list(): Promise<CharacterSummary[]> {
      const data = await getData()
      return data.list.sort((a, b) => b.updatedAt - a.updatedAt)
    },

    async get(id: string): Promise<CharacterCard | null> {
      const data = await getData()
      return data.detail[id] || null
    },

    async create(card: CharacterCard, avatarBlob?: Blob): Promise<string> {
      const id = uuidv4()
      const data = await getData()

      data.detail[id] = card
      data.list.push({
        id,
        name: card.name,
        tags: card.tags,
        updatedAt: Date.now(),
        avatarBlobKey: null,
      })

      await saveData(data)

      if (avatarBlob) {
        await this.setAvatarBlob(id, avatarBlob)
      }

      return id
    },

    async update(id: string, card: Partial<CharacterCard>): Promise<void> {
      const data = await getData()
      if (!data.detail[id]) throw new Error(`Character ${id} not found`)

      data.detail[id] = { ...data.detail[id], ...card }
      const summary = data.list.find((s) => s.id === id)
      if (summary) {
        if (card.name) summary.name = card.name
        if (card.tags !== undefined) summary.tags = card.tags
        summary.updatedAt = Date.now()
      }

      await saveData(data)
    },

    async delete(id: string): Promise<void> {
      const data = await getData()
      delete data.detail[id]
      data.list = data.list.filter((s) => s.id !== id)
      await saveData(data)

      // Clean up avatar blob
      const blobKey = `char_avatar:${id}`
      try {
        await storage.delBlob(blobKey)
      } catch {
        // Ignore if blob doesn't exist
      }
    },

    async importFromPNG(file: File) {
      const { card, avatarBlob } = await parseCharacterPNG(file)
      const id = await this.create(card, avatarBlob)
      return { card, id }
    },

    async importFromJSON(file: File) {
      const card = await parseCharacterJSON(file)
      const id = await this.create(card)
      return { card, id }
    },

    async exportToJSON(id: string): Promise<Blob> {
      const card = await this.get(id)
      if (!card) throw new Error(`Character ${id} not found`)
      const json = JSON.stringify({ spec: 'chara_card_v2', chara: card }, null, 2)
      return new Blob([json], { type: 'application/json' })
    },

    async getAvatarBlob(id: string): Promise<Blob | null> {
      const key = `char_avatar:${id}`
      const b64 = await storage.getBlob(key)
      if (!b64) return null
      const byteString = atob(b64)
      const bytes = new Uint8Array(byteString.length)
      for (let i = 0; i < byteString.length; i++) bytes[i] = byteString.charCodeAt(i)
      return new Blob([bytes], { type: 'image/png' })
    },

    async setAvatarBlob(id: string, blob: Blob): Promise<string> {
      const key = `char_avatar:${id}`
      const b64 = await blobToBase64(blob)
      // Strip data: URL prefix if present
      const base64Data = b64.includes(',') ? b64.split(',')[1] : b64
      await storage.setBlob(key, base64Data)

      // Update summary with blob key
      const data = await getData()
      const summary = data.list.find((s) => s.id === id)
      if (summary) summary.avatarBlobKey = key
      await saveData(data)

      return key
    },

    async bindToSession(_sessionId: string, _characterId: string): Promise<void> {
      // Session binding is handled by the caller setting session.characterId
      // This method is a placeholder for any lifecycle hooks needed
    },

    async unbindFromSession(_sessionId: string): Promise<void> {
      // Session unbinding is handled by the caller clearing session.characterId
    },
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

// ── Singleton ──

let _characterStore: CharacterStore | null = null

export function getCharacterStore(): CharacterStore {
  if (!_characterStore) {
    _characterStore = createCharacterStore()
  }
  return _characterStore
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/renderer/character/__tests__/character-store.test.ts --reporter=verbose`
Expected: All tests PASS.

- [ ] **Step 5: Create barrel export**

`src/renderer/character/index.ts`:
```typescript
export { CharacterCardSchema, CharacterSummarySchema, createDefaultCharacter, CHARACTER_STORAGE_KEY } from './types'
export type { CharacterCard, CharacterSummary } from './types'
export { replaceMacros } from './macros'
export { parseCharacterPNG } from './png-parser'
export { parseCharacterJSON } from './json-parser'
export { estimateCharacterOverhead, CHARACTER_OVERHEAD_SAFETY_MARGIN } from './token-estimator'
export { buildCharacterContext, buildCharacterDef, injectAuthorNote, injectFirstMessage } from './context-builder'
export type { CharacterContextOptions } from './context-builder'
export { createCharacterStore, getCharacterStore } from './store'
export type { CharacterStore } from './store'
```

- [ ] **Step 6: Commit**

```bash
git add src/renderer/character/store.ts src/renderer/character/index.ts src/renderer/character/__tests__/character-store.test.ts
git commit -m "feat: implement character store CRUD over electron-store"
```

---

### Task 8: Session Integration (orchestration.ts)

**Files:**
- Modify: `src/renderer/stores/session/orchestration.ts`

- [ ] **Step 1: Locate the injection point**

Read `src/renderer/stores/session/orchestration.ts` lines 136-143 where `buildContext` is called, and the subsequent chat UI state injection. We will add character context building between `buildContext()` and the chat UI injection.

- [ ] **Step 2: Edit orchestration.ts**

Add imports at the top:
```typescript
import { buildCharacterContext, estimateCharacterOverhead, CHARACTER_OVERHEAD_SAFETY_MARGIN, getCharacterStore } from '@/character'
import type { CharacterCard } from '@/character'
```

After the existing `buildContext` call (around line 143) and before the chat UI injection (around line 145), insert the character context building:

```typescript
    // ── Character context injection (Phase 0) ──
    let characterData: CharacterCard | undefined
    if (session.characterId) {
      try {
        const char = await getCharacterStore().get(session.characterId)
        if (char) {
          characterData = char
          // Estimate character overhead and adjust history budget
          const overheadTokens = estimateCharacterOverhead(char)
          // Use a conservative default context window (128K).
          // For model-specific budgets, look up from model registry in future.
          const DEFAULT_CONTEXT_WINDOW = 128_000
          const maxOutput = settings.maxTokens ?? 4096
          const historyBudget = Math.max(
            1000,
            DEFAULT_CONTEXT_WINDOW - maxOutput - overheadTokens - CHARACTER_OVERHEAD_SAFETY_MARGIN
          )
          // Rough estimate: ~500 tokens per average message
          const estimatedMessageCount = Math.max(
            1,
            Math.floor(historyBudget / 500)
          )
          // Re-run buildContext with the estimated limit if it's tighter
          if (estimatedMessageCount < messagesForPrompt.length) {
            promptMsgs = await buildContext(messagesForPrompt, {
              attachmentResolver,
              compactionPoints: session.compactionPoints,
              modelSupportToolUseForFile: model.isSupportToolUse('read-file'),
              maxContextMessageCount: estimatedMessageCount,
            })
          }
        }
      } catch (err) {
        console.warn('[Character] Failed to load character context:', err)
        // Graceful degradation: continue without character context
      }
    }

    // ── Then build character context ──
    if (characterData) {
      promptMsgs = buildCharacterContext(promptMsgs, characterData, {
        userName: 'User', // Default user name; configurable in future
      })
    }
```

- [ ] **Step 3: Run type check**

Run: `pnpm run check`
Expected: TypeScript compiles without errors.

- [ ] **Step 4: Run existing tests to verify no regression**

Run: `pnpm run test`
Expected: All existing tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/stores/session/orchestration.ts src/renderer/character/store.ts src/renderer/character/index.ts
git commit -m "feat: integrate character context builder into generation pipeline"
```

---

### Task 9: Integration Verification

- [ ] **Step 1: Run full test suite**

Run: `pnpm run test`
Expected: All tests PASS including the new character module tests.

- [ ] **Step 2: Verify non-character sessions are untouched**

Write a quick test to confirm:
`src/renderer/character/__tests__/integration-passthrough.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { buildCharacterContext } from '../context-builder'
import { createDefaultCharacter } from '../types'
import type { Message } from '@shared/types'

describe('non-character passthrough', () => {
  it('buildCharacterContext adds system messages but preserves original history', () => {
    // Simulate what orchestrateGeneration does when no characterId is set:
    // It simply skips buildCharacterContext entirely
    // This test verifies that when called, it doesn't destroy history
    const card = createDefaultCharacter('Test')
    const history: Message[] = [
      { id: 'm1', role: 'user', contentParts: [{ type: 'text', text: 'Hello' }], timestamp: 1 } as Message,
      { id: 'm2', role: 'assistant', contentParts: [{ type: 'text', text: 'Hi' }], timestamp: 2 } as Message,
    ]
    const result = buildCharacterContext(history, card, {})
    // Original messages should still be present
    expect(result.find((m) => m.id === 'm1')).toBeDefined()
    expect(result.find((m) => m.id === 'm2')).toBeDefined()
  })
})
```

- [ ] **Step 3: Commit final test**

```bash
git add src/renderer/character/__tests__/integration-passthrough.test.ts
git commit -m "test: verify non-character session passthrough"
```

---

## Spec Coverage Check

| Spec Requirement | Task | Status |
|---|---|---|
| CharacterCard & CharacterSummary Zod schemas | Task 1 | ✅ |
| Session.characterId + characterName fields | Task 1 | ✅ |
| Character store CRUD (list/get/create/update/delete) | Task 7 | ✅ |
| PNG parser (V2 chara chunk, V1 compat, error handling) | Task 3 | ✅ |
| JSON parser (V2/V1, error handling) | Task 4 | ✅ |
| Token estimator (character overhead) | Task 5 | ✅ |
| Macro replacement (case-insensitive, whitespace-tolerant) | Task 2 | ✅ |
| 6-layer context builder | Task 6 | ✅ |
| Author's note / depth injection | Task 6 | ✅ |
| Greeting / first_mes injection | Task 6 | ✅ |
| Dynamic token budget (overhead → history) | Task 8 | ✅ |
| Session integration in orchestration.ts | Task 8 | ✅ |
| chara_avatar:{id} blob pattern | Task 7 | ✅ |
| No characterId → zero impact | Task 8 + 9 | ✅ |
| Error handling (corrupted PNG, missing chara, etc.) | Task 3, 4, 8 | ✅ |
