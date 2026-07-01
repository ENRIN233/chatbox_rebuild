# Token Counter Bar — Real-Time Context Usage Indicator

**Status:** Design Document
**Date:** 2026-07-01
**Priority:** P3

---

## 1. Problem

Chatbox already has a detailed token counting system:
- `useTokenEstimation()` hook with async computation and caching
- `TokenCountMenu` component (hover menu with detailed breakdown)
- Inline compact text: `{totalTokens} (tokenPercentage%)` in the InputBox

However, the inline counter is **compact text only** — there is no:
- **Visual progress bar** showing context usage at a glance
- **Color-coded warning** when approaching limits (yellow at 70%, red at 90%)
- **Persistent bar** that's always visible (not hidden in a menu)
- **Per-component breakdown** displayed visually (current input vs context vs output reserve)

---

## 2. Goals

1. Add a horizontal token usage bar to the InputBox area
2. Show three segments: current input | context history | output reserve
3. Color-code: green (< 60%), yellow (60-80%), orange (80-90%), red (> 90%)
4. Show absolute numbers inside the bar segments
5. Animate smoothly when token counts update
6. Click to expand into detailed breakdown (existing TokenCountMenu)

---

## 3. Visual Design

```
┌──────────────────────────────────────────────────────────┐
│                                                          │
│  ╔══════════════════════════════════════════════════════╗ │
│  ║  ▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  ║ │
│  ║  Input: 142   Context: 2,456           Total: 2,598  ║ │
│  ║                                      ─── of 128K ─── ║ │
│  ╚══════════════════════════════════════════════════════╝ │
│                                                          │
│  [           Text Input Area            ]                 │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

### States

```
● < 60% (green):
  ╔══════════════════════════════════════════════════════╗
  ║ ████████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ ║
  ║ Input: 142  Context: 2,456  Total: 2,598 / 128K    ║
  ╚══════════════════════════════════════════════════════╝

● 60-80% (yellow):
  ╔══════════════════════════════════════════════════════╗
  ║ ████████████████████████████░░░░░░░░░░░░░░░░░░░░░░░ ║
  ║ Input: 320  Context: 68,450  Total: 68,770 / 128K  ║
  ╚══════════════════════════════════════════════════════╝

● 80-90% (orange):
  ╔══════════════════════════════════════════════════════╗
  ║ ██████████████████████████████████████░░░░░░░░░░░░░ ║
  ║ Input: 512  Context: 95,230  Total: 95,742 / 128K  ║
  ╚══════════════════════════════════════════════════════╝

● > 90% (red, pulsing animation):
  ╔══════════════════════════════════════════════════════╗
  ║ ████████████████████████████████████████████████░░░ ║
  ║ Input: 890  Context: 114,200  Total: 115,090 / 128K║
  ╚══════════════════════════════════════════════════════╝

● Calculating (shimmer animation):
  ╔══════════════════════════════════════════════════════╗
  ║ ▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ ║
  ║ ≈ Input: 142  ≈ Context: 2,456  Total: ~2,598/128K ║
  ╚══════════════════════════════════════════════════════╝
```

---

## 4. Component Implementation

```typescript
// src/renderer/components/InputBox/TokenUsageBar.tsx

interface TokenUsageBarProps {
  totalTokens: number
  currentInputTokens: number
  contextTokens: number
  contextWindow: number
  isCalculating: boolean
  onClick?: () => void   // open TokenCountMenu
}

// Segments:
// - Input segment width  = (currentInputTokens / contextWindow) * 100%
// - Context segment width = (contextTokens / contextWindow) * 100%
// - Free segment width    = remaining
//
// Colors by percentage:
// - < 60%:  var(--mantine-color-green-5)
// - 60-80%: var(--mantine-color-yellow-5)
// - 80-90%: var(--mantine-color-orange-5)
// - > 90%:  var(--mantine-color-red-5) + pulse animation
```

### Bar Rendering

```tsx
function TokenUsageBar({ totalTokens, currentInputTokens, contextTokens, contextWindow, isCalculating, onClick }: TokenUsageBarProps) {
  const percentage = contextWindow > 0 ? Math.round((totalTokens / contextWindow) * 100) : 0
  const inputPercent = contextWindow > 0 ? (currentInputTokens / contextWindow) * 100 : 0
  const contextPercent = contextWindow > 0 ? (contextTokens / contextWindow) * 100 : 0

  const barColor = percentage >= 90 ? 'red' : percentage >= 80 ? 'orange' : percentage >= 60 ? 'yellow' : 'green'
  const outputReserve = contextWindow - totalTokens
  const showWarning = percentage >= 80

  return (
    <Box
      className="token-usage-bar"
      onClick={onClick}
      style={{ cursor: onClick ? 'pointer' : 'default' }}
    >
      {/* Bar track */}
      <div className={`bar-track ${barColor} ${isCalculating ? 'shimmer' : ''} ${showWarning ? 'pulse' : ''}`}>
        {/* Input segment */}
        {currentInputTokens > 0 && (
          <div className="bar-segment input" style={{ width: `${inputPercent}%` }} />
        )}
        {/* Context segment */}
        {contextTokens > 0 && (
          <div className="bar-segment context" style={{ width: `${contextPercent}%` }} />
        )}
      </div>

      {/* Labels row */}
      <Group justify="space-between" mt={2}>
        <Text size="xs" c="dimmed">
          {isCalculating ? '≈ ' : ''}Input: {formatTokenCount(currentInputTokens)}
          {' | '}Context: {isCalculating ? '≈ ' : ''}{formatTokenCount(contextTokens)}
        </Text>
        <Text size="xs" c={showWarning ? 'red' : 'dimmed'} fw={showWarning ? 600 : 400}>
          {isCalculating ? '~' : ''}{formatTokenCount(totalTokens)} / {formatTokenCount(contextWindow)}
          {outputReserve > 0 && (
            <Text span size="xs" c="dimmed"> ({formatTokenCount(outputReserve)} free)</Text>
          )}
        </Text>
      </Group>
    </Box>
  )
}
```

---

## 5. Integration

Replace the existing inline token text in `InputBox.tsx`:

```tsx
// Before (existing inline counter):
{showTokenCounter && (
  <Text size="xs" c={tokenPercentage > 80 ? 'red' : 'dimmed'}>
    {isCalculating ? '~' : ''}{totalTokens} ({tokenPercentage}%)
  </Text>
)}

// After (new bar):
{showTokenCounter && (
  <TokenUsageBar
    totalTokens={totalTokens}
    currentInputTokens={currentInputTokens}
    contextTokens={contextTokens}
    contextWindow={effectiveContextWindow}
    isCalculating={isCalculating}
    onClick={() => tokenCountMenuRef.current?.open()}  // open existing menu
  />
)}
```

---

## 6. CSS / Animation

```css
/* src/renderer/components/InputBox/TokenUsageBar.css */

.token-usage-bar {
  padding: 0 4px;
}

.bar-track {
  height: 8px;
  border-radius: 4px;
  background: var(--mantine-color-gray-2);
  overflow: hidden;
  display: flex;
  gap: 1px;
}

.bar-track.dark {
  background: var(--mantine-color-dark-4);
}

.bar-segment {
  height: 100%;
  border-radius: 3px;
  transition: width 0.4s ease;
  min-width: 4px;
}

.bar-segment.input {
  background: var(--mantine-color-blue-5);
}

.bar-segment.context {
  background: var(--mantine-color-chatbox-brand-filled);
}

/* Color states on the outer track */
.bar-track.green { --bar-color: var(--mantine-color-green-5); }
.bar-track.yellow { --bar-color: var(--mantine-color-yellow-5); }
.bar-track.orange { --bar-color: var(--mantine-color-orange-5); }
.bar-track.red { --bar-color: var(--mantine-color-red-5); }

/* Pulse animation for > 90% */
@keyframes token-bar-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.7; }
}
.bar-track.pulse {
  animation: token-bar-pulse 2s ease-in-out infinite;
}

/* Shimmer animation when calculating */
@keyframes token-bar-shimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}
.bar-track.shimmer {
  background: linear-gradient(
    90deg,
    var(--mantine-color-gray-2) 25%,
    var(--mantine-color-gray-0) 50%,
    var(--mantine-color-gray-2) 75%
  );
  background-size: 200% 100%;
  animation: token-bar-shimmer 1.5s ease-in-out infinite;
}
```

---

## 7. Configuration

Add to settings (optional, since the bar is compact enough to always show):

```typescript
// In settings:
showTokenUsageBar: boolean  // default: true
```

---

## 8. Mobile Considerations

- Bar is more touch-friendly than the tiny text counter
- Same component works on all platforms
- Touch to open TokenCountMenu (larger hit area than text)
- Respects reduced-motion preference (`prefers-reduced-motion`)

---

## 9. File List

| File | Action | Purpose |
|------|--------|---------|
| `src/renderer/components/InputBox/TokenUsageBar.tsx` | CREATE | Bar component |
| `src/renderer/components/InputBox/TokenUsageBar.css` | CREATE | Bar styles + animations |
| `src/renderer/components/InputBox/__tests__/TokenUsageBar.test.tsx` | CREATE | Component tests |
| `src/renderer/components/InputBox/InputBox.tsx` | MODIFY | Replace inline text with bar |
| `src/renderer/utils/formatTokenCount.ts` | CREATE | Number formatting (1.2K, 128K) |

**Total: ~5 files, ~150 lines**

---

## 10. States

| State | Visual |
|-------|--------|
| No input (0 tokens) | Bar empty, gray, "0 / 128K" |
| Typing | Input segment grows smoothly |
| Context loaded | Context segment appears |
| Mid-calculation | Shimmer animation, "~" prefix |
| Under 60% | Green bar |
| 60-80% | Yellow bar |
| 80-90% | Orange bar |
| 90%+ | Red bar + pulse animation |
| Unknown context window | Show tokens only, no bar (fallback to text) |
| Context overflow (total > window) | Red full bar, "⚠ Exceeded!" warning |
| 0 context window value | Hidden entirely |

---

## 11. Formatting Utility

```typescript
// src/renderer/utils/formatTokenCount.ts

export function formatTokenCount(count: number): string {
  if (count < 1000) return String(count)
  if (count < 1000000) return `${(count / 1000).toFixed(1)}K`
  return `${(count / 1000000).toFixed(1)}M`
}

// Examples:
// 142 → "142"
// 2456 → "2.5K"
// 128000 → "128.0K"
// 1000000 → "1.0M"
```
