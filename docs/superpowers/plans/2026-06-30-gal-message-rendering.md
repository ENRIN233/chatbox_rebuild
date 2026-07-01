# Plan: GAL Message Rendering System

**Date:** 2026-06-30
**Design Doc:** `docs/superpowers/specs/2026-06-29-gal-message-rendering-design.md`

## Summary

Implement the GAL (visual novel) message rendering pipeline: extract regex_scripts from character cards, apply them to transform GAL markup into formatted HTML, sanitize with DOMPurify, and render interactive elements (status bars, scene badges, CG chips, danmaku) via React component.

## Tasks

### Task 1 — `regex-scripts.ts` (types + extraction + built-in rules + apply)

| Field | Value |
|-------|-------|
| **File** | `src/renderer/character/regex-scripts.ts` |
| **Verification** | `pnpm run check` passes; importing from the module works |
| **Depends on** | Nothing |

Implement:
- `RegexScript` type (`findRegex: string`, `replaceString: string`, `disabled?: boolean`)
- `BUILTIN_SCRIPTS` array — default rules for `<status>`, `<scene>`, `<CG>`, `<marquee>`, `<pussy>`, `<uterus>`, `<vaginal>`
- `extractRegexScripts(card: CharacterCard): RegexScript[]` — reads `card.data.extensions.regex_scripts`, filters `disabled`
- `getMergedScripts(card?: CharacterCard): RegexScript[]` — built-in first, then card scripts
- `applyRegexScripts(text: string, scripts: RegexScript[], timeoutMs?: number): string` — sequentially applies each script's `findRegex` → `replaceString`, with per-script `Promise.race` timeout guard (50ms default). Catch invalid regex → log warning, skip, continue.

**Built-in rules (use intermediate placeholders `__GAL_XXX__` to prevent interference):**

| # | Marker | Placeholder | Final HTML |
|---|--------|-------------|------------|
| 1 | `<status>(.*?)</status>` | `__GAL_STATUS__{"label":"$1"}__GAL_STATUS_END__` | `<div class="gal-status" data-gal-status='{"label":"$1"}'>` |
| 2 | `<scene>(.*?)</scene>` | n/a | `<span class="gal-scene">📍 $1</span>` |
| 3 | `<CG>(.*?)</CG>` | n/a | `<span class="gal-cg" data-gal-cg="$1">🎴 $1</span>` |
| 4 | `<marquee[^>]*>(.*?)</marquee>` | n/a | `<div class="gal-danmaku" data-gal-danmaku-paused="false"><div class="gal-danmaku-scroll">$1</div></div>` |
| 5 | `【直播人数.*?</marquee>` | n/a | `<div class="gal-danmaku" data-gal-danmaku-paused="false"><div class="gal-danmaku-scroll">$&</div></div>` |

Built-in rules apply BEFORE card scripts. After card scripts run, replace any remaining `__GAL_STATUS__...__GAL_STATUS_END__` placeholders with final HTML. This prevents card scripts from mutating built-in output.

**Detailed design for StatusBar:**

The `<status>` tag content format is: `label1:value1/max1|label2:value2/max2|...` or `label1:percentage1%|...`

Each entry maps to:
- `label`: text before `:`
- `value`: number before `/` or `%`
- `max`: number after `/` (defaults to 100 if percentage format)
- `color`: inferred from label keywords (好感度/affection/❤️→red, 欲求/desire/💢→orange, 体力/health/🩵→green, else blue)

The regex extracts entries and encodes them as a JSON array in the `data-gal-status` attribute. The `StatusBar` React component reads this data and renders progress bars.

**Detailed design for DanmakuBox:**

The danmaku container is scrolled via CSS `@keyframes scrollLeft`. The outer div has `overflow: hidden` and the inner `gal-danmaku-scroll` div has `animation: scrollLeft var(--danmaku-duration, 15s) linear infinite`. On pause (via event delegation click), toggle `animation-play-state: paused` and update `data-gal-danmaku-paused` attribute.

### Task 2 — Unit tests for `regex-scripts`

| Field | Value |
|-------|-------|
| **File** | `src/renderer/character/__tests__/regex-scripts.test.ts` |
| **Verification** | `pnpm exec vitest run src/renderer/character/__tests__/regex-scripts.test.ts` |
| **Depends on** | Task 1 |

Test cases per design doc table:
1. `extractRegexScripts` extracts non-disabled rules from valid card
2. `extractRegexScripts` returns empty for card without scripts
3. `getMergedScripts` prepends built-in rules before card rules
4. `applyRegexScripts` replaces matched patterns
5. `applyRegexScripts` handles capture groups (`$1`, `$2`)
6. `applyRegexScripts` skips invalid regex (continue, log)
7. `applyRegexScripts` handles empty/undefined text
8. Built-in status rule formats correctly
9. Built-in scene rule formats correctly
10. Built-in CG rule formats with data attribute
11. Built-in marquee rule creates danmaku container

### Task 3 — `gal.css`

| Field | Value |
|-------|-------|
| **File** | `src/renderer/character/gal.css` |
| **Verification** | Build succeeds; styles are importable |
| **Depends on** | Nothing (parallel with Task 1-2) |

Styles:
- `.gal-status` — flex column gap 6px, padding 8px 0
- `.gal-status-bar` — flex row, align-items center, gap 8px, font-size 12px
- `.gal-status-bar-label` — min-width 60px, text-align right, color muted
- `.gal-status-bar-track` — flex 1, height 8px, bg gray-200, border-radius 4px, overflow hidden
- `.gal-status-bar-fill` — height 100%, border-radius 4px, transition width 0.3s; color variants: `.gal-status-bar-fill--red`(#f87171), `--orange`(#fb923c), `--green`(#4ade80), `--blue`(#60a5fa)
- `.gal-status-bar-value` — min-width 40px, font-size 11px, color muted
- `.gal-scene` — inline-flex, align-items center, gap 4px, padding 2px 8px, font-size 12px, border-radius 12px, bg var(--mantine-color-gray-1), border 1px solid var(--mantine-color-gray-3)
- `.gal-cg` — inline-flex, align-items center, gap 4px, padding 2px 8px, font-size 12px, border-radius 4px, bg var(--mantine-color-blue-0), border 1px solid var(--mantine-color-blue-3), cursor pointer
- `.gal-cg:hover` — bg var(--mantine-color-blue-1)
- `.gal-cg-expanded` — bg var(--mantine-color-blue-2)
- `.gal-danmaku` — position relative, height 2em, overflow hidden, margin 4px 0, border-radius 4px, bg var(--mantine-color-gray-0), user-select none, cursor pointer
- `.gal-danmaku-scroll` — display inline-block, white-space nowrap, animation `scrollLeft var(--danmaku-duration, 15s) linear infinite`
- `.gal-danmaku.paused .gal-danmaku-scroll` — animation-play-state paused
- `@keyframes scrollLeft` — 0% { transform: translateX(100%) } 100% { transform: translateX(-100%) }
- `.gal-tag-switcher` — flex row, gap 4px, padding 4px 0, border-bottom 1px solid var(--mantine-color-gray-2)
- `.gal-tag-tab` — padding 2px 12px, font-size 12px, border-radius 4px, cursor pointer, bg transparent
- `.gal-tag-tab.active` — bg var(--mantine-color-blue-0), color var(--mantine-color-blue-7)
- `.gal-section-hidden` — display none
- Dark mode: use `[data-mantine-color-scheme='dark']` selectors for gray/blue variants

### Task 4 — `gal-renderer.tsx`

| Field | Value |
|-------|-------|
| **File** | `src/renderer/character/gal-renderer.tsx` |
| **Verification** | `pnpm run check` passes; component renders in isolation |
| **Depends on** | Task 1, Task 3 |

Implement:
- `GALRendererProps` — `{ content: string; card?: CharacterCard }`
- `useCharacterCard(characterId: string | null)` hook (simple useQuery → getCharacterStore().get(id), null-safe)
- `GALRenderer` component:
  - `useMemo` pipeline: `getMergedScripts(card)` → `applyRegexScripts(content, scripts)` → placeholders resolved → `cleanGalContent()` → `DOMPurify.sanitize()`
  - DOMPurify config: `ADD_ATTR: ['data-gal-status', 'data-gal-cg', 'data-gal-scene', 'data-gal-danmaku', 'data-gal-danmaku-paused']`, `ADD_CLASSES: ['gal-status', 'gal-status-bar', 'gal-status-bar-label', 'gal-status-bar-track', 'gal-status-bar-fill', 'gal-status-bar-fill--red', 'gal-status-bar-fill--orange', 'gal-status-bar-fill--green', 'gal-status-bar-fill--blue', 'gal-status-bar-value', 'gal-scene', 'gal-cg', 'gal-cg-expanded', 'gal-danmaku', 'gal-danmaku-scroll', 'paused', 'gal-tag-switcher', 'gal-tag-tab', 'active', 'gal-section', 'gal-section-hidden']`
  - When `card` is undefined: fall back to `cleanGalContent(content)` → plain text
  - Wrap result in `<div className="gal-rendered" ref={containerRef} dangerouslySetInnerHTML={{ __html: html }} />`
  - `useEffect` event delegation on `containerRef`:
    - Click on `[data-gal-cg]` → toggle `expandedCGs` Set (add/delete by CG name), toggle `gal-cg-expanded` class on element
    - Click on `[data-gal-danmaku]` → toggle `.paused` class on the danmaku div, update `data-gal-danmaku-paused` attribute
  - `StatusBar` sub-component: parses `[data-gal-status]` elements from the sanitized HTML, renders progress bars via React (outside innerHTML). Since the status data is encoded in the HTML as data attributes, extract them via DOM query on the container ref after render.
  - `CGPreview` overlay: when a CG is expanded, show a popover near the clicked element. For now, just show the CG filename — actual image loading is future work (per non-goals).
- Fallback: card === undefined → cleanGalContent(text) rendered as plain text (no HTML)

**IMPORTANT: Simplification for initial implementation**

To reduce complexity, the initial implementation will NOT use React sub-components for progress bars, CG previews, or tag switchers. Instead:
- Status bars are rendered entirely via HTML/CSS in the regex replacement output (the built-in status rule generates complete HTML with progress bar divs)
- CG chips are rendered as simple clickable spans with CSS styling
- Danmaku is pure HTML + CSS animation, with pause/play via event delegation that toggles CSS classes

This means `GALRenderer` only needs:
1. The `useMemo` pipeline
2. `dangerouslySetInnerHTML`
3. `useEffect` event delegation for click handlers
4. A small `expandedCGs` state (Set<string>) to toggle CG expanded class

React sub-components (StatusBar, CGPreview, etc.) can be added later when the basics work.

### Task 5 — Component tests

| Field | Value |
|-------|-------|
| **File** | `src/renderer/character/__tests__/gal-renderer.test.tsx` |
| **Verification** | `pnpm exec vitest run src/renderer/character/__tests__/gal-renderer.test.tsx` |
| **Depends on** | Task 4 |

Test cases per design doc table:
1. Renders plain text when no card provided
2. Renders status progress bars from `<status>` tags
3. Renders scene badge from `<scene>` tags
4. Renders CG chip from `<CG>` tags
5. Renders danmaku container from `<marquee>` tags
6. Handles empty content
7. Fallback for non-character session (no card)
8. DOMPurify strips XSS (test with `<script>alert('xss')</script>` in content)

### Task 6 — `Message.tsx` integration

| Field | Value |
|-------|-------|
| **File** | `src/renderer/components/chat/Message.tsx` |
| **Verification** | `pnpm run check` passes; manually verify rendered messages |
| **Depends on** | Task 4 |

Integration steps:
1. Import `{ GALRenderer, useCharacterCard }` from `@/character/gal-renderer`
2. In the Message component, add: `const characterCard = useCharacterCard(currentSession?.characterId ?? null)`
3. In the text rendering section, replace the ternary:
   ```
   // Before:
   {shouldCleanGal ? cleanGalContent(item.text || '') : item.text || ''}
   // After:
   {shouldCleanGal ? <GALRenderer content={item.text || ''} card={characterCard} /> : item.text || ''}
   ```
4. `shouldCleanGal` is already computed as `role === 'assistant' && !!session?.characterId` — no change needed.
5. Add `import 'character/gal.css'` at the top of Message.tsx or in the main app styles import

Need to check how `currentSession` is accessed in Message.tsx — it may be imported from a store or passed as prop. Read the component to determine the exact integration point.

### Task 7 — `index.ts` exports

| Field | Value |
|-------|-------|
| **File** | `src/renderer/character/index.ts` |
| **Verification** | `pnpm run check` passes; imports resolve |
| **Depends on** | Task 1, Task 4 |

Add:
```typescript
export { extractRegexScripts, getMergedScripts, applyRegexScripts } from './regex-scripts'
export type { RegexScript } from './regex-scripts'
export { GALRenderer, useCharacterCard } from './gal-renderer'
```

## Execution Plan

```
Task 1 (regex-scripts.ts) ──┐
                             ├── Task 4 (gal-renderer.tsx) ── Task 5 (component tests)
Task 2 (regex-scripts tests) ┘                                        │
                                                                      │
Task 3 (gal.css) ─────────────────────────────────────────────────────┘
                                                                      │
                                              Task 6 (Message.tsx) ───┤
                                                                      │
                                              Task 7 (index.ts) ──────┘
```

**Best sequential order:** Task 1 → Task 2 → Task 3 → Task 4 → Task 5 → Task 6 → Task 7

Task 3 can run in parallel with Task 1+2 if using separate worktrees, but for a single session, sequential is fine.

## Key Design Decisions

1. **DOMPurify with ADD_ATTR/ADD_CLASSES** — allows our `data-gal-*` attributes and CSS classes through sanitization while blocking XSS
2. **Intermediate placeholders** (`__GAL_STATUS__`) — prevent card regex_scripts from accidentally modifying built-in rule output
3. **Event delegation + local state** — click handlers on container div match `[data-gal-*]` selectors; interactive state lives in React useState, not in DOM
4. **useMemo pipeline** — processing only re-runs when content or card changes, not on interactive state toggles
5. **Per-script timeout** — Promise.race with 50ms timeout per individual regex script, not the entire batch
6. **Simplified initial rendering** — HTML+CSS for progress bars and danmaku instead of React sub-components; can upgrade later