# GAL Message Rendering System

**Status:** Design Document  
**Date:** 2026-06-29  
**Author:** Claude Code (Co-Authored with user)  

## Problem

SillyTavern character cards embed GAL (visual novel) markup in AI responses: `<Gal></Gal>`, `<status>`, `<CG>`, `<scene>`, `<pussy>`, `<uterus>`, `<marquee>` (live-stream chat blocks). These markers are useful as model context but clutter the user-facing message display.

The current `cleanGalContent()` function strips all GAL markers entirely, losing the visual novel reading experience. Many character cards also include `extensions.regex_scripts` — regex replacement rules designed to format these markers into rich HTML (progress bars, location badges, CG references, scrolling danmaku).

## Architecture

### Processing Pipeline

```
Raw AI text
  → ① getMergedScripts(card)           — built-in + card regex_scripts
  → ② applyRegexScripts(text, scripts)  — replaceString with 50ms timeout guard
  → ③ cleanGalContent(text)            — strip remaining unmatched GAL markers
  → ④ DOMPurify.sanitize(html, config) — XSS protection with ADD_ATTR/ADD_CLASSES
  → ⑤ dangerouslySetInnerHTML          — render in container div
  → ⑥ useEffect event delegation       — click on [data-gal-*] → React state
```

The pipeline runs at render time in `Message.tsx`, only for assistant messages in character-bound sessions (`session.characterId` exists). For non-character sessions, the original text is displayed unchanged.

### Security & Correctness Measures

- **ReDoS guard**: Each card script is wrapped in `Promise.race([replacePromise, timeout(50ms)])`. Timeout → skip script, log warning.
- **DOMPurify config**: `ADD_ATTR: ['data-gal-status', 'data-gal-cg', 'data-gal-scene', 'data-gal-danmaku']` + `ADD_CLASSES` whitelist prevents attribute stripping.
- **Regex overlap**: Built-in rules use unique intermediate placeholders (`__GAL_STATUS__`, `__GAL_SCENE__`, etc.) during processing, replaced with final HTML after all card scripts run. This prevents card scripts from mutating built-in HTML output.
- **Event delegation**: A `useEffect` on the container div listens for `click` events. Targets with `[data-gal-cg]` → toggle CG expanded state. Targets with `[data-gal-danmaku]` → toggle pause state. Interactive state lives in React `useState`, rendered outside the innerHTML container as React elements.

### Two-Phase GAL Cleaning

Phase 1 — **applyRegexScripts**: Character card's regex_scripts transform specific markers into formatted HTML. Built-in default rules handle common patterns even when the card has no custom scripts.

Phase 2 — **cleanGalContent**: Strips any GAL markers that weren't matched by regex_scripts. This ensures no raw markup leaks to the display.

### Glossary

| Term | Definition |
|------|------------|
| GAL | Gal/Visual novel style markup embedded in SillyTavern character cards |
| regex_scripts | SillyTavern's regex replacement rules stored in `character.extensions.regex_scripts` |
| Danmaku | Scrolling bullet comments (弹幕) rendered via CSS animation |
| cleanGalContent | Existing utility that strips GAL markers from text |

## Modules

### 1. `src/renderer/character/regex-scripts.ts`

**Exports:**

```typescript
interface RegexScript {
  findRegex: string
  replaceString: string
  disabled?: boolean
}

function extractRegexScripts(card: CharacterCard): RegexScript[]
function getMergedScripts(card?: CharacterCard): RegexScript[]
function applyRegexScripts(text: string, scripts: RegexScript[]): string
```

**Behavior:**

- `extractRegexScripts`: Reads `card.extensions.regex_scripts`, filters disabled rules.
- `getMergedScripts`: Merges built-in defaults (applied first) with card scripts (applied after). Built-in rules cover:
  - `<status>content</status>` → parsed into progress bars
  - `<scene>content</scene>` → location badge
  - `<CG>filename</CG>` → CG reference chip
  - `<marquee>content</marquee>` → danmaku container
  - `<pussy>...</pussy>`, `<uterus>...</uterus>`, `<vaginal>...</vaginal>` → stripped by cleanGalContent (not formatted)
- `applyRegexScripts`: Sequentially applies each script using `new RegExp(findRegex, 'gs')` with `replaceString` substitution (supports `$1`, `$2` capture groups). Output is HTML text (divs, spans, data attributes).

**Built-in default rules:**

| Marker | Replacement HTML | Notes |
|--------|-----------------|-------|
| `<status>(.*?)<\/status>` | `<div class="gal-status" data-status="$1">` | Inline, parsed by StatusBar component |
| `<scene>(.*?)<\/scene>` | `<span class="gal-scene">📍 $1</span>` | Simple badge |
| `<CG>(.*?)<\/CG>` | `<span class="gal-cg" data-cg="$1">🎴 $1</span>` | Clickable chip |
| `【直播人数.*?<\/marquee>` | `<div class="gal-danmaku" data-danmaku="...">` | Parsed by DanmakuBox |
| `<marquee[^>]*>.*?<\/marquee>` | Same as above | Both marquee variants |

**Error handling:** Invalid regex patterns in card scripts are caught at `new RegExp()` and logged with a warning. Failing individual scripts are skipped (continue with remaining rules). `applyRegexScripts` never throws.

### 2. `src/renderer/character/gal-renderer.tsx`

**Exports:**

```typescript
interface GALRendererProps {
  content: string           // Raw AI text (may contain GAL markup)
  card?: CharacterCard     // Character card (optional, for regex_scripts)
}

function GALRenderer({ content, card }: GALRendererProps): JSX.Element
```

**Internal components:**

#### GALRenderer (main)

```
props.content + props.card
  → getMergedScripts(card)
  → applyRegexScripts(content, scripts)  // raw text → HTML
  → DOMPurify.sanitize(result)          // XSS protection
  → dangerouslySetInnerHTML
```

When `card` is undefined (non-character session), falls back to `cleanGalContent(content)` and renders as plain text/Markdown.

**StatusBar**: Parses `<div class="gal-status" data-status="...">` elements. Extracts key:value pairs from the status content using pattern `(label):(value)/(max)` or `(label):(percentage)`. Renders a grid of progress bars with labels.

**Props:** `html: string` — the sanitized HTML from the pipeline

The component uses `useMemo` for the processing pipeline (scripts → apply → sanitize) to avoid re-computation on unrelated re-renders.

**Sub-components:**

| Component | Input | Output | State |
|-----------|-------|--------|-------|
| StatusBar | `data-status` attribute | Grid of progress bars | None |
| SceneTag | `<span.gal-scene>` content | Inline location badge | None |
| CGRef | `<span.gal-cg>` content | Clickable chip → preview popup | `expanded: boolean` |
| DanmakuBox | `<div.gal-danmaku>` content | Scrolling bullet comments | `paused: boolean`, `expanded: boolean` |
| TagSwitcher | Optional, controlled by data attributes | Tab bar switching info layers | `activeTab: string` |

#### StatusBar

- Regex: matches `❤️好感度:85/100` or `好感度:85%` patterns
- Splits multiple entries by `|` or newline
- Each entry rendered as: label → progress track + fill + value text
- Color coding: emotion (red), desire (orange), health (green), other (blue)
- No local state; pure presentational

#### SceneTag

- Renders as an inline chip/badge with 📍 prefix
- Pure presentational, no state

#### CGRef

- Renders as a clickable chip with 🎴 prefix (HTML from regex_scripts)
- Click handled via event delegation on container ref (not React onClick)
- `useEffect` on container listens for click → matches `[data-gal-cg]` → toggles expanded state
- When expanded: React `<CGPreview>` overlay rendered outside innerHTML container
- State: `expandedCGs: Set<string>` (local useState in parent GALRenderer)

#### DanmakuBox

- Wraps content in a scrolling container with CSS `@keyframes scrollLeft` (HTML from regex_scripts)
- Click handled via event delegation → `[data-gal-danmaku]` → toggles paused state
- Paused state toggled via DOM class manipulation (`el.classList.toggle('paused')`) or React re-render
- State: `paused: boolean` (local useState in parent GALRenderer)

#### TagSwitcher

- Optional enhancement for information-dense cards
- Renders a row of tab chips at top of message
- Switching tabs shows/hides content sections via CSS `display`
- State: `activeTab: string` (local useState)
- Only activates when card contains multiple tagged section types

### 3. `src/renderer/character/gal.css`

Styles for all GAL renderer components:

- `.gal-status, .gal-status-bar` — progress bar grid and track/fill
- `.gal-scene` — location badge
- `.gal-cg` — CG reference chip
- `.gal-danmaku` — scrolling danmaku container with `@keyframes scrollLeft`
- `.gal-danmaku-paused` — paused animation variant
- `.gal-tag-switcher, .gal-tag-tab` — tab bar
- `.gal-section, .gal-section-hidden` — content section visibility

CSS custom properties (theming): use existing Mantine CSS variables for colors.

### Integration Points

#### `Message.tsx`

Current code (with shouldCleanGal flag):

```tsx
{shouldCleanGal
  ? cleanGalContent(item.text || '')
  : item.text || ''}
```

Changed to:

```tsx
{shouldCleanGal ? (
  <GALRenderer content={item.text || ''} card={characterCard} />
) : (
  item.text || ''
)}
```

A `characterCard` state is fetched once per session via `useCharacterCard(session.characterId)` hook:

```typescript
const characterCard = useCharacterCard(currentSession?.characterId ?? null)
```

This is a simple query hook that calls `getCharacterStore().get(characterId)` and caches the result.

#### `character/index.ts`

New exports added:

```typescript
export { extractRegexScripts, getMergedScripts, applyRegexScripts } from './regex-scripts'
export type { RegexScript } from './regex-scripts'
export { GALRenderer } from './gal-renderer'
```

#### `greeting-utils.ts`

`cleanGalContent` is retained as the Phase 2 cleaner. No structural changes needed — it already runs after the regex_scripts phase in the pipeline.

### Performance

**Character card fetching**: Character data is fetched ONCE at the session route level (`routes/session/$sessionId.tsx`) using `getCharacterStore().get(id)` wrapped in `useQuery` from TanStack Query. The result is provided to all `Message` components via React Context (`CharacterCardContext`). This avoids N fetches for N messages.

**Pipeline memoization**: `GALRenderer` wraps the `applyRegexScripts + cleanGalContent + DOMPurify` chain in `useMemo` keyed on `content + characterId`. Interactive state changes (CG expanded, danmaku paused) do not re-trigger the pipeline.

### Data Flow (Complete)

```
Session created with characterId
  → orchestration.ts: buildCharacterContext() loads card data for prompt
  → Session route component fetches character card once
    → <CharacterCardProvider card={card}>
      → Message.tsx renders assistant messages
        → reads card from React Context
        → shouldCleanGal = !!characterId && role === 'assistant'
        → GALRenderer({ content, card })
          → getMergedScripts(card) + useMemo
          → applyRegexScripts(content, scripts)  // tags → formatted HTML
          → cleanGalContent(result)              // strip remaining tags
          → DOMPurify.sanitize(result, config)   // ADD_ATTR + ADD_CLASSES
          → dangerouslySetInnerHTML
          → useEffect event delegation (click on [data-gal-*])
            → StatusBar / SceneTag / CGRef overlay / DanmakuBox
```

### Non-goals

- Editing/authoring regex_scripts in the Chatbox UI — scripts are consumed from the character card only
- Persisting rendered HTML to storage — rendering happens at display time only
- Replicating full SillyTavern script engine — only basic regex find/replace is supported
- Image loading for CG references — CG names are displayed as clickable chips; actual image rendering is future work

## Testing Strategy

### Unit Tests

File: `src/renderer/character/__tests__/regex-scripts.test.ts`

| Test | Description |
|------|-------------|
| extractRegexScripts extracts from valid extensions | Given a card with regex_scripts, returns non-disabled rules |
| extractRegexScripts returns empty for card without scripts | Undefined/empty extensions → `[]` |
| getMergedScripts prepends built-in rules | Built-in rules are first, card rules after |
| applyRegexScripts replaces matched patterns | `<status>test</status>` → formatted HTML |
| applyRegexScripts handles capture groups | `$1` reference in replaceString |
| applyRegexScripts skips invalid regex | Invalid pattern logged, execution continues |
| applyRegexScripts handles empty/undefined text | Returns empty string |
| cleanGalContent strips remaining unmatched markers | Applied as Phase 2, strips what regex didn't match |

### Component Tests

File: `src/renderer/character/__tests__/gal-renderer.test.tsx`

| Test | Description |
|------|-------------|
| renders plain text when no card provided | Falls back to cleanGalContent |
| renders progress bars from status tags | `<status>` → StatusBar grid |
| renders scene badge | `<scene>` → badge element |
| renders CG chip | `<CG>` → clickable chip |
| renders danmaku box | marquee → scrolling container |
| handles empty content | Returns nothing |
| does not render in non-character sessions | shouldCleanGal=false passthrough |

### Integration Test

| Scenario | Steps |
|----------|-------|
| Character message with full GAL markup | Card has regex_scripts → pipeline produces formatted output |
| Character message without regex_scripts | Built-in defaults applied, remaining tags stripped |
| Non-character session | Text rendered unchanged |

## Files Changed

### New Files

| File | Size (est.) | Purpose |
|------|-------------|---------|
| `src/renderer/character/regex-scripts.ts` | ~80 lines | Types, extraction, merging, application |
| `src/renderer/character/gal-renderer.tsx` | ~200 lines | GALRenderer + 5 sub-components |
| `src/renderer/character/gal.css` | ~120 lines | Animations and styles |
| `src/renderer/character/__tests__/regex-scripts.test.ts` | ~80 lines | Unit tests |

### Modified Files

| File | Change |
|------|--------|
| `src/renderer/character/index.ts` | Add exports for new modules |
| `src/renderer/components/chat/Message.tsx` | Replace `cleanGalContent()` with `<GALRenderer>` |
| `src/renderer/character/greeting-utils.ts` | No structural change (retained as Phase 2) |

## User Experience

Before (current strip mode, `cleanGalContent`):
```
你今天看起来心情不错呢。要一起喝杯咖啡吗？
（她微笑着看向你，眼神中带着期待）
```

After (rendered with regex_scripts):
```
[❤️好感度 ████████████░░ 85/100]  [💢欲求 ██████░░░░░░ 60/100]
📍 喫茶店・店内                              🎴 afternoon_cafe
你今天看起来心情不错呢。要一起喝杯咖啡吗？
（她微笑着看向你，眼神中带着期待）
📺 » 好甜啊这两人 » 咖啡厅约会是经典场景 » (滚动)
```

The rendered content is inline with the message bubble, not a separate overlay or modal. Interactive elements (danmaku pause/expand, CG click) use local React state.

## Implementation Order

1. `regex-scripts.ts` — types + extraction + apply + built-in rules
2. Unit tests for regex-scripts
3. `gal.css` — all GAL styles and animations
4. `gal-renderer.tsx` — GALRenderer + sub-components
5. Component tests
6. `Message.tsx` integration + `useCharacterCard` hook
7. `index.ts` exports

Phases 1-2 and 3-4 can be done in parallel if using separate worktrees.