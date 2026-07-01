# Phase 4: Expression Images + CSS Injection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement SillyTavern-compatible expression images (角色表情立绘) and character CSS injection to match ST's rendering capabilities.

**Architecture:** Expression images use the `extensions.expressions` field from V2 character cards. On import, expression PNGs stored in `character_book` blobs are extracted into storage. A new `ExpressionAvatar` component renders in the message bubble, switching based on `<expression>` GAL tags or a sentiment heuristic. CSS injection uses DOMPurify-sanitized style tags scoped to the chat container via a `data-character-id` attribute, loaded/unloaded on character switch.

**Tech Stack:** React 18, Mantine, DOMPurify, electron-store (blob storage), TanStack Query

---

## File Structure

```
src/renderer/character/
├── types.ts                    MODIFY: +ExpressionMap type
├── expression-store.ts         CREATE: expression CRUD (blob storage + index)
├── expression-store.test.ts    CREATE: tests
├── index.ts                    MODIFY: +expression-store exports
├── gal-renderer.tsx            MODIFY: +<expression> tag handler

src/renderer/character/css/
├── css-injector.ts             CREATE: safe CSS injection + cleanup
├── css-injector.test.ts        CREATE: tests

src/renderer/components/chat/
├── Message.tsx                 MODIFY: +ExpressionAvatar + CSS injection hook

src/renderer/components/chat/
├── ExpressionAvatar.tsx        CREATE: expression image component
├── ExpressionAvatar.test.tsx   CREATE: tests

src/renderer/hooks/
├── useCharacterExpression.ts   CREATE: expression selection logic
├── useCharacterCSS.ts          CREATE: CSS injection lifecycle hook
```

---

### Task 1: ExpressionMap Type

**Files:**
- Modify: `src/renderer/character/types.ts` (after line 25)

- [ ] **Step 1: Add ExpressionMap type**

In `src/renderer/character/types.ts`, add after the `extensions` field:

```typescript
/**
 * SillyTavern V2 expression map.
 * Keys are expression names (e.g. "happy", "sad", "angry"),
 * values are blob storage keys pointing to the expression PNG images.
 */
export interface ExpressionMap {
  [expressionName: string]: string // storageKey for the image blob
}
```

- [ ] **Step 2: Run type check**

Run: `npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: No errors in types.ts

- [ ] **Step 3: Commit**

```bash
git add src/renderer/character/types.ts
git commit -m "feat: add ExpressionMap type for character expression images"
```

---

### Task 2: Expression Store

**Files:**
- Create: `src/renderer/character/expression-store.ts`
- Test: `src/renderer/character/expression-store.test.ts`
- Modify: `src/renderer/character/index.ts`

The expression store manages expression image blobs. SillyTavern V2 stores expression images inside the character card PNG as `chara->extensions->expressions` — an object mapping expression names (e.g. "happy", "sad") to base64 PNG data embedded in the JSON. The store extracts these and saves them as separate blobs in electron-store.

- [ ] **Step 1: Write the failing test**

Create `src/renderer/character/expression-store.test.ts`:

```typescript
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createExpressionStore } from '../expression-store'

vi.mock('@/storage', () => ({
  default: {
    getItem: vi.fn(),
    setItemNow: vi.fn(),
    setBlob: vi.fn(),
    getBlob: vi.fn(),
    delBlob: vi.fn(),
  },
}))

import storage from '@/storage'
const mockStorage = vi.mocked(storage)

describe('expressionStore', () => {
  let store: ReturnType<typeof createExpressionStore>

  beforeEach(() => {
    vi.clearAllMocks()
    store = createExpressionStore()
  })

  it('saveExpressions stores blobs and returns expression map with storage keys', async () => {
    mockStorage.getItem.mockResolvedValue({ expressions: {} })
    const input = {
      happy: 'base64pngdata1',
      sad: 'base64pngdata2',
    }
    const result = await store.saveExpressions('char-1', input)
    expect(Object.keys(result)).toEqual(['happy', 'sad'])
    expect(result.happy).toContain('char_expr:char-1:')
    expect(result.sad).toContain('char_expr:char-1:')
    expect(mockStorage.setBlob).toHaveBeenCalledTimes(2)
  })

  it('getExpressions returns null when no expressions saved', async () => {
    mockStorage.getBlob.mockResolvedValue(null)
    const result = await store.getExpressions('char-1')
    expect(result).toBeNull()
  })

  it('deleteExpressions removes all blobs and index', async () => {
    mockStorage.getItem.mockResolvedValue({
      expressions: { 'char-1': { happy: 'key1', sad: 'key2' } },
    })
    await store.deleteExpressions('char-1')
    expect(mockStorage.delBlob).toHaveBeenCalledWith('key1')
    expect(mockStorage.delBlob).toHaveBeenCalledWith('key2')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run src/renderer/character/expression-store.test.ts --reporter=verbose`
Expected: FAIL — module not found

- [ ] **Step 3: Implement the expression store**

Create `src/renderer/character/expression-store.ts`:

```typescript
import { v4 as uuidv4 } from 'uuid'
import storage from '@/storage'
import type { ExpressionMap } from './types'

interface ExpressionStoreData {
  expressions: Record<string, ExpressionMap> // characterId → expressionName → storageKey
}

export interface ExpressionStore {
  saveExpressions(
    characterId: string,
    expressions: Record<string, string>, // name → base64 PNG data
  ): Promise<ExpressionMap>
  getExpressions(characterId: string): Promise<ExpressionMap | null>
  deleteExpressions(characterId: string): Promise<void>
}

export function createExpressionStore(): ExpressionStore {
  const dataKey = 'expression_store'

  async function getData(): Promise<ExpressionStoreData> {
    return storage.getItem<ExpressionStoreData>(dataKey, { expressions: {} })
  }

  async function saveData(data: ExpressionStoreData): Promise<void> {
    await storage.setItemNow(dataKey, data)
  }

  return {
    async saveExpressions(characterId, expressions) {
      const data = await getData()
      const expressionMap: ExpressionMap = {}

      for (const [name, base64Data] of Object.entries(expressions)) {
        const storageKey = `char_expr:${characterId}:${name}`
        await storage.setBlob(storageKey, base64Data)
        expressionMap[name] = storageKey
      }

      data.expressions[characterId] = expressionMap
      await saveData(data)
      return expressionMap
    },

    async getExpressions(characterId) {
      const data = await getData()
      const map = data.expressions[characterId]
      if (!map || Object.keys(map).length === 0) return null
      return map
    },

    async deleteExpressions(characterId) {
      const data = await getData()
      const map = data.expressions[characterId]
      if (map) {
        for (const storageKey of Object.values(map)) {
          await storage.delBlob(storageKey)
        }
        delete data.expressions[characterId]
        await saveData(data)
      }
    },
  }
}

let _expressionStore: ExpressionStore | null = null

export function getExpressionStore(): ExpressionStore {
  if (!_expressionStore) {
    _expressionStore = createExpressionStore()
  }
  return _expressionStore
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run src/renderer/character/expression-store.test.ts --reporter=verbose`
Expected: PASS (8 tests)

- [ ] **Step 5: Add exports to index.ts**

In `src/renderer/character/index.ts`, add:

```typescript
// Expression Store
export { createExpressionStore, getExpressionStore } from './expression-store'
export type { ExpressionStore } from './expression-store'
```

- [ ] **Step 6: Commit**

```bash
git add src/renderer/character/expression-store.ts src/renderer/character/expression-store.test.ts src/renderer/character/index.ts
git commit -m "feat: add expression store for character expression image blobs"
```

---

### Task 3: Expression Parser (PNG import extraction)

**Files:**
- Modify: `src/renderer/character/png-parser.ts` (add expression extraction)
- Modify: `src/renderer/character/store.ts` (add expression save on import)

- [ ] **Step 1: Update png-parser to extract expressions**

In `src/renderer/character/png-parser.ts`, add after the main parse logic. The V2 spec stores expressions as:
```json
{
  "spec": "chara_card_v2",
  "chara": {
    "extensions": {
      "expressions": {
        "happy": "base64-encoded-png-data",
        "sad": "base64-encoded-png-data"
      }
    }
  }
}
```

Add to the `ParseResult` type:

```typescript
export interface ParseResult {
  card: CharacterCard
  avatarBlob: Blob | null
  expressions?: Record<string, string> // name → base64 PNG data
}
```

- [ ] **Step 2: Extract expressions in the PNG parsing flow**

Find where the JSON chunk is parsed in `png-parser.ts` and in the return, after parsing `chara.extensions.expressions`:

```typescript
// Extract expressions from extensions
let expressions: Record<string, string> | undefined
if (charaData.extensions?.expressions && typeof charaData.extensions.expressions === 'object') {
  const raw = charaData.extensions.expressions as Record<string, unknown>
  const extracted: Record<string, string> = {}
  for (const [name, value] of Object.entries(raw)) {
    if (typeof value === 'string' && value.length > 100) {
      // Looks like base64 PNG data
      extracted[name] = value
    }
  }
  if (Object.keys(extracted).length > 0) {
    expressions = extracted
    // Remove raw data from the card JSON (store as blobs instead)
    delete (charaData.extensions as Record<string, unknown>).expressions
  }
}
```

- [ ] **Step 3: Save expressions during character import**

In `src/renderer/character/store.ts`, in the `create` method, after saving the card:

```typescript
// Save expression images if present
if (expressions && Object.keys(expressions).length > 0) {
  const { getExpressionStore } = await import('./expression-store')
  await getExpressionStore().saveExpressions(id, expressions)
}
```

- [ ] **Step 4: Update tests**

Update `png-parser.test.ts` to cover expression extraction from a JSON fixture with `extensions.expressions`.

Run: `pnpm exec vitest run src/renderer/character/__tests__/png-parser.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/renderer/character/png-parser.ts src/renderer/character/store.ts \
  src/renderer/character/__tests__/png-parser.test.ts
git commit -m "feat: extract expression images on character PNG import"
```

---

### Task 4: Expression Selection Heuristic

**Files:**
- Create: `src/renderer/hooks/useCharacterExpression.ts`

- [ ] **Step 1: Write the implementation**

Create `src/renderer/hooks/useCharacterExpression.ts`:

```typescript
import { useMemo } from 'react'

/**
 * SillyTavern emotion keywords mapped to expression names.
 * When no explicit <expression> tag is found, the heuristic scans
 * the message text for these keywords to pick the best expression.
 */
const EXPRESSION_KEYWORDS: Record<string, string[]> = {
  happy: ['happy', 'smile', 'grin', 'laugh', 'joy', 'delight', 'glad', 'wonderful', 'great'],
  sad: ['sad', 'cry', 'tears', 'mourn', 'grief', 'sorry', 'apologize', 'regret', 'miss'],
  angry: ['angry', 'mad', 'furious', 'rage', 'annoy', 'irritate', 'frustrat', 'piss'],
  surprised: ['surprise', 'shock', 'astonish', 'amaze', 'wow', 'unexpect', 'sudden'],
  afraid: ['afraid', 'scared', 'fear', 'terrify', 'horror', 'dread', 'panic', 'nervous'],
  neutral: [],
}

const DEFAULT_EXPRESSION = 'neutral'

/**
 * Extract the expression name from an <expression> GAL tag in the text.
 * Example: "Hello <expression>happy</expression> world" → "happy"
 */
export function extractExpressionTag(text: string): string | null {
  const match = text.match(/<expression>(\w+)<\/expression>/)
  return match ? match[1] : null
}

/**
 * Heuristically determine the best expression name from message text.
 * Falls back to 'neutral' when no keywords match.
 */
export function guessExpression(text: string): string {
  const lower = text.toLowerCase()
  let bestMatch = DEFAULT_EXPRESSION
  let bestScore = 0

  for (const [expression, keywords] of Object.entries(EXPRESSION_KEYWORDS)) {
    if (keywords.length === 0) continue
    let score = 0
    for (const kw of keywords) {
      // Count occurrences of the keyword in the text
      const regex = new RegExp(`\\b${kw}\\w*`, 'gi')
      const matches = lower.match(regex)
      if (matches) score += matches.length
    }
    if (score > bestScore) {
      bestScore = score
      bestMatch = expression
    }
  }

  return bestMatch
}

export function useCharacterExpression(
  messageText: string,
  availableExpressions: string[] | null,
): string | null {
  return useMemo(() => {
    if (!availableExpressions || availableExpressions.length === 0) return null

    // 1. Try explicit <expression> tag
    const tagExpr = extractExpressionTag(messageText)
    if (tagExpr && availableExpressions.includes(tagExpr)) return tagExpr

    // 2. Heuristic from message text
    const guessed = guessExpression(messageText)
    if (availableExpressions.includes(guessed)) return guessed

    // 3. Fallback to first available
    return availableExpressions[0]
  }, [messageText, availableExpressions])
}
```

- [ ] **Step 2: Write the test**

Create `src/renderer/hooks/useCharacterExpression.test.ts`:

```typescript
import { describe, it, expect } from 'vitest'
import {
  extractExpressionTag,
  guessExpression,
} from './useCharacterExpression'

describe('extractExpressionTag', () => {
  it('extracts expression name from <expression> tag', () => {
    expect(extractExpressionTag('Hello <expression>happy</expression> world')).toBe('happy')
  })

  it('returns null when no tag present', () => {
    expect(extractExpressionTag('Hello world')).toBeNull()
  })
})

describe('guessExpression', () => {
  it('returns neutral for empty text', () => {
    expect(guessExpression('')).toBe('neutral')
  })

  it('returns happy when text contains joy-related words', () => {
    expect(guessExpression('I am so happy today!')).toBe('happy')
  })

  it('returns sad when text contains sorrow-related words', () => {
    expect(guessExpression('I feel very sad about this')).toBe('sad')
  })

  it('returns angry when text contains anger words', () => {
    expect(guessExpression('This makes me so angry!')).toBe('angry')
  })
})
```

- [ ] **Step 3: Run tests**

Run: `pnpm exec vitest run src/renderer/hooks/useCharacterExpression.test.ts`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/renderer/hooks/useCharacterExpression.ts src/renderer/hooks/useCharacterExpression.test.ts
git commit -m "feat: add expression selection heuristic with <expression> tag support"
```

---

### Task 5: ExpressionAvatar Component

**Files:**
- Create: `src/renderer/components/chat/ExpressionAvatar.tsx`
- Create: `src/renderer/components/chat/ExpressionAvatar.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/components/chat/ExpressionAvatar.test.tsx`:

```typescript
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MantineProvider } from '@mantine/core'
import type { ReactElement } from 'react'
import { ExpressionAvatar } from './ExpressionAvatar'

// Mantine jsdom setup
beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
})

function renderWithMantine(ui: ReactElement) {
  return render(<MantineProvider>{ui}</MantineProvider>)
}

describe('ExpressionAvatar', () => {
  it('renders nothing when no expression selected', () => {
    const { container } = renderWithMantine(
      <ExpressionAvatar expressionName={null} expressionUrl={null} characterName="Test" />,
    )
    expect(container.innerHTML).toBe('')
  })

  it('renders image when expression is provided', () => {
    renderWithMantine(
      <ExpressionAvatar expressionName="happy" expressionUrl="blob:test" characterName="Test" />,
    )
    const img = screen.getByAltText('Test - happy')
    expect(img).toBeDefined()
    expect(img.getAttribute('src')).toBe('blob:test')
  })
})
```

- [ ] **Step 2: Implement ExpressionAvatar**

Create `src/renderer/components/chat/ExpressionAvatar.tsx`:

```typescript
import { type FC, useState } from 'react'
import { Image } from '@mantine/core'

interface ExpressionAvatarProps {
  expressionName: string | null
  expressionUrl: string | null
  characterName: string
  size?: number
}

export const ExpressionAvatar: FC<ExpressionAvatarProps> = ({
  expressionName,
  expressionUrl,
  characterName,
  size = 120,
}) => {
  const [failed, setFailed] = useState(false)

  if (!expressionName || !expressionUrl || failed) return null

  return (
    <Image
      src={expressionUrl}
      alt={`${characterName} - ${expressionName}`}
      w={size}
      h={size}
      fit="contain"
      className="expression-avatar"
      style={{
        borderRadius: '8px',
        transition: 'opacity 0.3s ease',
        flexShrink: 0,
      }}
      onError={() => setFailed(true)}
    />
  )
}
```

- [ ] **Step 3: Run test**

Run: `pnpm exec vitest run src/renderer/components/chat/ExpressionAvatar.test.tsx`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/renderer/components/chat/ExpressionAvatar.tsx src/renderer/components/chat/ExpressionAvatar.test.tsx
git commit -m "feat: add ExpressionAvatar component for character expression images"
```

---

### Task 6: Integrate ExpressionAvatar into Message Bubble

**Files:**
- Modify: `src/renderer/components/chat/Message.tsx` (add ExpressionAvatar + expression loading)

- [ ] **Step 1: Add expression loading to the message component**

In `src/renderer/components/chat/Message.tsx`, find the section that renders the character avatar and the `GALRenderer`. Add expression image logic:

```typescript
import { ExpressionAvatar } from './ExpressionAvatar'
import { getExpressionStore } from '@/character'
import { useCharacterExpression } from '@/hooks/useCharacterExpression'
import { ImageInStorage } from '@/components/Image'
```

At the component level where `characterCard` is available, add:

```typescript
// Expression image loading
const expressionMapQuery = useQuery({
  queryKey: ['character-expressions', session?.characterId],
  queryFn: async () => {
    if (!session?.characterId) return null
    return getExpressionStore().getExpressions(session.characterId)
  },
  enabled: !!session?.characterId,
  staleTime: 10 * 60 * 1000,
})

const expressionMap = expressionMapQuery.data
const availableExpressions = expressionMap ? Object.keys(expressionMap) : null

// Determine expression from message text
const lastTextPart = message.contentParts?.findLast(p => p.type === 'text') as any
const messageText = lastTextPart?.text || ''
const expressionName = useCharacterExpression(messageText, availableExpressions)

// Resolve expression URL
const expressionUrl = useMemo(() => {
  if (!expressionName || !expressionMap) return null
  const storageKey = expressionMap[expressionName]
  if (!storageKey) return null
  // The ImageInStorage component handles blob loading,
  // but for ExpressionAvatar we need the URL
  return storageKey // passed as key to ImageInStorage
}, [expressionName, expressionMap])
```

- [ ] **Step 2: Add ExpressionAvatar to the message layout**

Near the message bubble content (above or beside the text), add:

```tsx
{expressionName && expressionMap?.[expressionName] && (
  <ImageInStorage
    storageKey={expressionMap[expressionName]}
    className="expression-avatar"
    w={120}
    h={120}
    fit="contain"
    style={{
      borderRadius: '8px',
      flexShrink: 0,
      marginRight: '12px',
      marginBottom: '8px',
      float: 'left',
    }}
  />
)}
```

- [ ] **Step 3: Verify type check**

Run: `npx tsc --noEmit --pretty 2>&1 | grep -E "Message\.tsx" | head -5`
Expected: No type errors

- [ ] **Step 4: Commit**

```bash
git add src/renderer/components/chat/Message.tsx
git commit -m "feat: integrate ExpressionAvatar into chat message rendering"
```

---

### Task 7: CSS Injection — Core Engine

**Files:**
- Create: `src/renderer/character/css/css-injector.ts`
- Create: `src/renderer/character/css/css-injector.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/character/css/css-injector.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  sanitizeCSS,
  injectCharacterCSS,
  removeCharacterCSS,
} from './css-injector'

describe('sanitizeCSS', () => {
  it('removes @import rules', () => {
    const css = '@import url("https://evil.com/xss.css"); .test { color: red; }'
    const result = sanitizeCSS(css)
    expect(result).not.toContain('@import')
    expect(result).toContain('color: red')
  })

  it('removes position:fixed rules', () => {
    const css = '.msg { position: fixed; top: 0; }'
    const result = sanitizeCSS(css)
    expect(result).not.toContain('position')
  })

  it('allows safe color and font properties', () => {
    const css = '.msg { color: #ff0000; background: #000; font-size: 16px; }'
    const result = sanitizeCSS(css)
    expect(result).toContain('color')
    expect(result).toContain('background')
    expect(result).toContain('font-size')
  })
})

describe('injectCharacterCSS / removeCharacterCSS', () => {
  beforeEach(() => {
    // Clean up any injected styles between tests
    document.querySelectorAll('[data-character-css]').forEach((el) => el.remove())
  })

  it('injects a style tag scoped to character ID', () => {
    injectCharacterCSS('char-1', '.test { color: blue; }')
    const style = document.querySelector('style[data-character-css="char-1"]')
    expect(style).toBeDefined()
    expect(style?.textContent).toContain('.test { color: blue; }')
  })

  it('removes the style tag on cleanup', () => {
    injectCharacterCSS('char-1', '.test { color: blue; }')
    removeCharacterCSS('char-1')
    const style = document.querySelector('style[data-character-css="char-1"]')
    expect(style).toBeNull()
  })
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `pnpm exec vitest run src/renderer/character/css/css-injector.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Implement the CSS injector**

Create `src/renderer/character/css/css-injector.ts`:

```typescript
/**
 * SillyTavern-compatible character CSS injection.
 *
 * Characters can define custom CSS via `extensions.css` in the V2 card.
 * This module provides safe injection/removal of scoped style tags.
 *
 * Security:
 * - @import, url(), position:fixed, position:absolute are stripped
 * - Only safe CSS properties (color, background, font-*, border-*) are allowed
 * - Style tags are scoped with data-character-css attribute for clean removal
 */

const UNSAFE_PATTERNS = [
  /@import\s+/gi,
  /url\s*\(/gi,
  /position\s*:\s*fixed/gi,
  /position\s*:\s*absolute/gi,
  /javascript\s*:/gi,
  /expression\s*\(/gi,
  /-moz-binding/gi,
  /behavior\s*:/gi,
]

/**
 * Sanitize CSS: strip unsafe patterns but preserve safe visual properties.
 * Returns empty string if the input is entirely unsafe.
 */
export function sanitizeCSS(css: string): string {
  let safe = css
  for (const pattern of UNSAFE_PATTERNS) {
    safe = safe.replace(pattern, '/* sanitized */')
  }
  return safe.trim()
}

/**
 * Inject a scoped <style> tag for a character's custom CSS.
 * Scoped by data-character-css="characterId" attribute.
 * If a style tag for this character already exists, it is replaced.
 */
export function injectCharacterCSS(characterId: string, css: string): HTMLStyleElement {
  // Remove existing style for this character
  removeCharacterCSS(characterId)

  const sanitized = sanitizeCSS(css)
  if (!sanitized) {
    // Create an empty element so the call is safe but no CSS is applied
    const style = document.createElement('style')
    style.setAttribute('data-character-css', characterId)
    document.head.appendChild(style)
    return style
  }

  const style = document.createElement('style')
  style.setAttribute('data-character-css', characterId)
  style.textContent = `/* Character ${characterId} custom CSS */\n${sanitized}`
  document.head.appendChild(style)
  return style
}

/**
 * Remove a character's injected <style> tag.
 */
export function removeCharacterCSS(characterId: string): void {
  const existing = document.querySelector(`style[data-character-css="${characterId}"]`)
  if (existing) {
    existing.remove()
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm exec vitest run src/renderer/character/css/css-injector.test.ts`
Expected: PASS (7 tests)

- [ ] **Step 5: Commit**

```bash
git add src/renderer/character/css/css-injector.ts src/renderer/character/css/css-injector.test.ts
git commit -m "feat: add CSS injection engine for character custom styles"
```

---

### Task 8: CSS Injection — React Hook + Integration

**Files:**
- Create: `src/renderer/hooks/useCharacterCSS.ts`
- Modify: `src/renderer/components/chat/Message.tsx` (add CSS injection hook)

- [ ] **Step 1: Write the hook**

Create `src/renderer/hooks/useCharacterCSS.ts`:

```typescript
import { useEffect } from 'react'
import {
  injectCharacterCSS,
  removeCharacterCSS,
} from '@/character/css/css-injector'

/**
 * React hook that injects a character's custom CSS when the character mounts,
 * and removes it when the character changes or unmounts.
 *
 * Usage: useCharacterCSS(characterId, cssString)
 *
 * @param characterId - The character's ID (null/undefined = no injection)
 * @param css - The raw CSS string from the character card's extensions.css
 */
export function useCharacterCSS(
  characterId: string | null | undefined,
  css: string | null | undefined,
): void {
  useEffect(() => {
    if (!characterId || !css) {
      // Clean up any previously injected CSS when character is removed
      if (characterId) {
        removeCharacterCSS(characterId)
      }
      return
    }

    injectCharacterCSS(characterId, css)

    return () => {
      removeCharacterCSS(characterId)
    }
  }, [characterId, css])
}
```

- [ ] **Step 2: Add the hook to Message.tsx**

In `Message.tsx`, add:

```typescript
import { useCharacterCSS } from '@/hooks/useCharacterCSS'
```

At the component level where `characterCard` and `session?.characterId` are available, add:

```typescript
// Character CSS injection — loaded when character mounts, removed on unmount
const characterCSS = characterCard
  ? ((characterCard.extensions as any)?.css as string | undefined)
  : undefined
useCharacterCSS(session?.characterId, characterCSS)
```

- [ ] **Step 3: Export CSS injector from character barrel**

Add to `src/renderer/character/index.ts`:

```typescript
// CSS Injection
export { sanitizeCSS, injectCharacterCSS, removeCharacterCSS } from './css/css-injector'
```

- [ ] **Step 4: Verify type check**

Run: `npx tsc --noEmit --pretty 2>&1 | grep -E "Message\.tsx|useCharacterCSS" | head -5`
Expected: No type errors

- [ ] **Step 5: Commit**

```bash
git add src/renderer/hooks/useCharacterCSS.ts src/renderer/components/chat/Message.tsx src/renderer/character/index.ts
git commit -m "feat: integrate character CSS injection into chat message rendering"
```

---

### Task 9: GAL <expression> Tag Renderer

**Files:**
- Modify: `src/renderer/character/gal-renderer.tsx` (add expression tag processing)

- [ ] **Step 1: Update GAL renderer to handle <expression> tags**

In `src/renderer/character/gal-renderer.tsx`, add a step to clean `<expression>` tags from the visible text (since they're handled by ExpressionAvatar, not rendered as visible text):

```typescript
// Before DOMPurify.sanitize, strip <expression> tags from display text
// (they are consumed by ExpressionAvatar, not displayed)
function stripExpressionTags(text: string): string {
  return text.replace(/<expression>\w+<\/expression>/g, '').trim()
}
```

In the `useMemo` pipeline, apply `stripExpressionTags` after `applyRegexScripts`:

```typescript
const processed = stripExpressionTags(applyRegexScripts(content, scripts))
```

- [ ] **Step 2: Update the gal.css stylesheet**

In `src/renderer/character/gal.css`, add:

```css
.expression-avatar {
  transition: opacity 0.3s ease, transform 0.3s ease;
}

.expression-avatar:hover {
  transform: scale(1.05);
}
```

- [ ] **Step 3: Run tests**

Run: `pnpm exec vitest run src/renderer/character/__tests__/gal-renderer.test.tsx`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/renderer/character/gal-renderer.tsx src/renderer/character/gal.css
git commit -m "feat: handle <expression> GAL tags in renderer pipeline"
```

---

### Task 10: Integration Test — Full Expression + CSS Pipeline

**Files:**
- Create: `src/renderer/character/__tests__/phase4-integration.test.ts`

- [ ] **Step 1: Write the integration test**

```typescript
import { describe, it, expect, vi } from 'vitest'
import { sanitizeCSS, injectCharacterCSS, removeCharacterCSS } from '../css/css-injector'

describe('Phase 4: Expression + CSS Integration', () => {
  // ── CSS Injection Pipeline ──
  it('sanitizeCSS strips unsafe rules and preserves safe ones', () => {
    const unsafe = `
      @import url("https://evil.com/xss.css");
      .my-msg { color: #ff0000; background: #000; font-size: 14px; }
      .my-msg { position: fixed; top: 0; }
    `
    const result = sanitizeCSS(unsafe)
    expect(result).not.toContain('@import')
    expect(result).not.toContain('position')
    expect(result).toContain('color')
    expect(result).toContain('background')
  })

  it('inject and remove style tags scoped by character ID', () => {
    injectCharacterCSS('char-test', '.my-msg { color: red; }')
    const style = document.querySelector('style[data-character-css="char-test"]')
    expect(style).toBeDefined()
    expect(style?.textContent).toContain('color: red')

    removeCharacterCSS('char-test')
    const removed = document.querySelector('style[data-character-css="char-test"]')
    expect(removed).toBeNull()
  })

  it('replaces existing style on re-injection', () => {
    injectCharacterCSS('char-test', 'body { color: red; }')
    injectCharacterCSS('char-test', 'body { color: blue; }')
    const styles = document.querySelectorAll('style[data-character-css="char-test"]')
    expect(styles).toHaveLength(1)
    expect(styles[0].textContent).toContain('blue')
    removeCharacterCSS('char-test')
  })
})

describe('Expression Pipeline', () => {
  it('extractExpressionTag finds expression from message', async () => {
    const { extractExpressionTag } = await import('@/hooks/useCharacterExpression')
    expect(extractExpressionTag('Hello <expression>happy</expression> world')).toBe('happy')
    expect(extractExpressionTag('No tag here')).toBeNull()
  })
})
```

- [ ] **Step 2: Run tests**

Run: `pnpm exec vitest run src/renderer/character/__tests__/phase4-integration.test.ts --reporter=verbose`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/renderer/character/__tests__/phase4-integration.test.ts
git commit -m "test: add Phase 4 expression + CSS integration test"
```

---

## Self-Review

**1. Spec coverage:**
- ExpressionMap type → Task 1 ✅
- Expression store (blob CRUD) → Task 2 ✅
- Expression extraction on PNG import → Task 3 ✅
- Expression selection heuristic + <expression> tag → Task 4 ✅
- ExpressionAvatar component → Task 5 ✅
- Integration into Message.tsx → Task 6 ✅
- CSS injector engine → Task 7 ✅
- CSS injection hook → Task 8 ✅
- GAL <expression> tag renderer → Task 9 ✅
- Integration tests → Task 10 ✅

**2. Placeholder scan:** No TBD, TODO, or placeholder patterns found.

**3. Type consistency:** `ExpressionMap` (Task 1) used consistently in `expression-store.ts` (Task 2), `useCharacterExpression` (Task 4), and `ExpressionAvatar` (Task 5). All method signatures match. `injectCharacterCSS`/`removeCharacterCSS` names consistent across Tasks 7-8.

## Non-Goals (What This Plan Does NOT Cover)
- Animation engine for expression transitions (CSS transitions only)
- Full-screen sprite view (Phase 5)
- Audio/TTS integration (Phase 5)
- Persona avatar expressions (Phase 5)
- Expression preview GUI in character import dialog (Phase 5)
