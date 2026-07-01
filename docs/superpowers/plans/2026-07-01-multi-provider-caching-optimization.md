# Multi-Provider Prompt Caching Optimization Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement.

**Goal:** Implement optimal prompt caching for all major LLM providers (Anthropic Claude, OpenAI, Google Gemini) in Chatbox's roleplay context pipeline, respecting World Book and Preset injection positions.

**Architecture:** Provider-agnostic cache breakpoint placement engine that runs AFTER all context assembly (World Book, Presets, Character Context), dispatching provider-specific cache markers based on the model in use.

---

## 1. Provider Caching Mechanisms Reference

### 1.1 Anthropic Claude — Explicit Prefix Caching

| Aspect | Detail |
|--------|--------|
| **Mechanism** | `cache_control: { type: "ephemeral" }` markers on specific messages |
| **Max breakpoints** | 4 per request |
| **Cache key** | Prefix of messages array up to each breakpoint |
| **TTL** | 5 minutes per cache entry, reset on each hit |
| **Pricing** | ~90% discount on cached tokens (reads: 10% of write cost) |
| **Write cost** | Full price for first request that creates the cache |
| **Hit detection** | Response header `anthropic-raw-response.usage.cache_creation_input_tokens` / `cache_read_input_tokens` |
| **Breakpoint placement** | On `system` message, `user` messages, or `assistant` messages |

**Key constraint:** Only the LAST cache breakpoint matters for prefix extension. Each breakpoint creates a cache entry for the prefix up to that point. The deepest breakpoint determines the largest cached prefix.

### 1.2 OpenAI — Automatic Prefix Caching

| Aspect | Detail |
|--------|--------|
| **Mechanism** | Fully automatic — no explicit markers needed |
| **Cache key** | Request prefix (beginning of the messages array) |
| **TTL** | 5-10 minutes of inactivity |
| **Pricing** | 50% discount on cached input tokens |
| **Hit detection** | Response field `usage.prompt_tokens_details.cached_tokens` |
| **Best practice** | Keep the conversation prefix stable; avoid dynamic insertions in the first ~50% of messages |
| **Cache creation** | Automatic after 1-2 requests with the same prefix |

**Key constraint:** There's no manual control. You can only optimize the message STRUCTURE to maximize prefix stability.

### 1.3 Google Gemini — Explicit Context Cache

| Aspect | Detail |
|--------|--------|
| **Mechanism** | Separate `CachedContent` resource created via API |
| **Cache key** | Dedicated cache object with `model`, `contents`, `systemInstruction`, `ttl` |
| **TTL** | User-configurable (default: 1 hour, min: 10 minutes) |
| **Pricing** | Reduced pricing for cached tokens |
| **Update** | Must create/update cache via `cachedContents.create/update` API call |
| **Usage** | Reference cache by `cached_content` when calling `generateContent` |

**Key constraint:** Cache is a separate resource, not determined by request prefix. Requires explicit lifecycle management (create → update → delete).

### 1.4 AWS Bedrock (Claude) — Same as Anthropic

Same `cache_control` mechanism as direct Anthropic API, but requires `inferenceProfiles` support.

### 1.5 DeepSeek / Others

No official prompt caching support as of current knowledge. No optimization needed.

---

## 2. Cache Breakpoint Strategy by Provider

### 2.1 Unified Pipeline Position

**ALL caching logic must run AFTER the following pipeline stages:**

```
① injectModelSystemPrompt()     → system prompt
② buildCharacterContext()        → 6-layer character context
③ Chat UI State injection       → eavesdropping etc.
④ World Info injection          → may insert at various positions
⑤ Preset formatting             → may restructure entire array
                              ↓
⑥ ★ Cache Breakpoint Engine ★   ← HERE (final array, any position)
⑦ convertToModelMessages()      → format for provider
```

This ensures the message array is in its FINAL form. World Book `at_depth` insertions, Preset custom prompts, and Character Definition messages are all in place with their final content, so the cache breakpoint engine sees the real prefix structure.

### 2.2 Anthropic Claude — 3 Breakpoints

```
Message Array (final):
┌──────────────────────────────────────────────────┐
│ system: "You are..."             ← system prompt │
│ system: "[角色设定]..."          ← character def  │
│ system: "[对话示例]..."          ← mes_example    │
├─ ★ Breakpoint #1 (on system) ───────────────────┤
│                                                  │
│ user/assistant: chat history...                   │
│ user/assistant: more history...                   │
│ user/assistant: ... Nth from end                  │
├─ ★ Breakpoint #2 (at depth) ────────────────────┤
│                                                  │
│ user: previous user message                       │
│ ┌──────────────────────────────────────────┐      │
│ │ World Book at_depth entries inject here   │      │
│ └──────────────────────────────────────────┘      │
│ assistant: previous response                      │
├─ ★ Breakpoint #3 (last message) ────────────────┤
│ user: "current message"                           │
└──────────────────────────────────────────────────┘
```

**Algorithm:**
```typescript
function anthropicCacheBreakpoints(
  messages: Message[],
  options: { cachingDepth: number }
): Message[] {
  const result = [...messages]
  const depth = Math.min(options.cachingDepth, result.length - 1)

  // 1. Last system message before non-system messages
  //    (system prompt + character def + world info before_char_defs/after_char_defs)
  let lastSystemIdx = -1
  for (let i = 0; i < result.length; i++) {
    if (result[i].role === 'system') lastSystemIdx = i
    else break
  }

  // 2. Depth breakpoint — Nth message from end (after system block)
  const depthIdx = Math.max(lastSystemIdx + 1, result.length - 1 - depth)

  // 3. Last message
  const lastIdx = result.length - 1

  // Apply breakpoints (deepest first to avoid index shift)
  // Anthropic limit: 4 breakpoints max
  const indices = [lastSystemIdx, depthIdx, lastIdx]
    .filter((v, i, a) => v >= 0 && a.indexOf(v) === i) // unique, non-negative
    .filter((v) => v < result.length) // in bounds

  for (const idx of indices) {
    result[idx] = {
      ...result[idx],
      providerOptions: {
        ...result[idx].providerOptions,
        anthropic: {
          ...(result[idx].providerOptions?.anthropic as object || {}),
          cacheControl: { type: 'ephemeral' },
        },
      },
    }
  }
  return result
}
```

### 2.3 OpenAI — Automatic (No Code Change)

OpenAI automatically caches request prefixes. To maximize hit rates, structure messages so the PREFIX is as stable as possible:

```typescript
function openAICacheOptimization(messages: Message[]): Message[] {
  // OpenAI auto-caches the prefix. The only thing we need to ensure is:
  // 1. System prompt + character def is FIRST (stable prefix)
  // 2. No dynamic content at the beginning of the array
  // 
  // This is already guaranteed by Chatbox's pipeline ordering.
  // World Book before_char_defs/after_char_defs are OK since they're
  // in the system block which is the stable prefix.
  //
  // WARNING: World Book at_depth insertions in the MIDDLE of history
  // change the prefix! This is the same problem as Anthropic.
  return messages
}
```

### 2.4 Google Gemini — Explicit Cache Resource

Gemini requires a different approach: creating/updating a `CachedContent` object via the API.

```typescript
// Not implemented in Phase 1 — Gemini support tracked as Phase 2 enhancement.
// Key design considerations:
// - Create CachedContent on first request with ttl = 600s (10 min)
// - Update cache every N requests or when system prompt changes
// - Reference cached_content in subsequent generateContent calls
// - Requires separate API credential management
```

Gemini caching is **Phase 2** due to its fundamentally different architecture (separate API resource vs. inline markers).

---

## 3. World Book & Preset Interaction Analysis

### 3.1 Cache-Safe Positions

| World Book Position | Effect | Cache Impact |
|--------------------|--------|-------------|
| `before_char_defs` | unshift to position 0 | ✅ SAFE — prepended to system block, #1 breakpoint shifts but still covers all system content |
| `after_char_defs` | insert after system block | ✅ SAFE — still within system block, covered by #1 breakpoint |
| `top_an` | before last user message | ✅ SAFE — in tail, before #3 breakpoint |
| `bottom_an` | after last user message | ✅ SAFE — in tail, after last message |
| `outlet` | resolved via macro | ✅ SAFE — rendered as text, doesn't change structure |

### 3.2 Cache-Risk Positions

| World Book Position | Effect | Cache Impact | Mitigation |
|--------------------|--------|-------------|------------|
| `at_depth` (depth < cachingDepth) | insert in prefix zone | 🔴 **BREAKS #2** — inserts in middle of cached prefix | ⚠️ At_depth entries inserted AFTER the depth breakpoint are safe. Those inserted BEFORE it invalidate the cache. **Solution:** Use `cachingDepth >= max at_depth value` |
| `at_depth` (depth >= cachingDepth) | insert after breakpoint | ✅ SAFE — in the tail outside cached prefix | — |

### 3.3 Preset Effects

| Preset Feature | Effect | Cache Impact |
|---------------|--------|-------------|
| `main_prompt` | prepend system message | ✅ SAFE — part of stable system block |
| `worldInfoBefore`/`worldInfoAfter` | system block content | ✅ SAFE — part of stable system block |
| `in_chat` custom prompts | insert at depth | ⚠️ Same risk as `at_depth` world book |
| `post_history_instructions` | append before last user | ✅ SAFE — in tail |

### 3.4 The cachingDepth Decision

The optimal `cachingDepth` depends on how the user configures World Book `at_depth` and Preset `in_chat` prompts:

```
Rule: cachingDepth >= max(worldBookAtDepth, presetInChatDepth) + 1
```

**Default:** `cachingDepth = 4`
- Covers most common World Book `at_depth` values (usually 2-3)
- Allows 2 turns of chat + 2 at_depth entries before the breakpoint
- Users with deeper World Book entries should increase this

---

## 4. Cache Hit Detection & Metrics

### 4.1 Provider Response Headers

Add cache hit metrics display to the message bubble:

```typescript
interface CacheMetrics {
  provider: 'anthropic' | 'openai' | 'gemini' | 'bedrock'
  cacheReadTokens: number
  cacheCreationTokens: number
  totalTokens: number
  cacheHitRatio: number  // cacheReadTokens / totalTokens
}
```

Extract from provider responses:

| Provider | Response Field |
|----------|---------------|
| **Anthropic** | `usage.cache_read_input_tokens`, `usage.cache_creation_input_tokens` |
| **OpenAI** | `usage.prompt_tokens_details.cached_tokens` |
| **Gemini** | `usage.cached_content_token_count` |
| **Bedrock** | Same as Anthropic |

### 4.2 UI Display

Add cache efficiency indicator to the token usage tip (e.g., "🔥 85% cache hit" next to token count):

```
Total: 2,598 / 128K  🔥 85% cached
```

---

## 5. Configuration

### 5.1 Cache Depth Setting

Add to `SessionSettingsSchema`:

```typescript
cachingDepth: z.number().min(0).max(100).optional().default(4)
```

### 5.2 Provider Cache Support Matrix

| Provider | Cache Type | Support | Configuration |
|----------|-----------|---------|--------------|
| Anthropic Claude | Explicit `cache_control` | ✅ Phase 1 | `cachingDepth` |
| OpenAI | Automatic prefix | ✅ Phase 1 (no code) | `cachingDepth` (documentation only) |
| AWS Bedrock Claude | Explicit `cache_control` | ✅ Phase 1 | `cachingDepth` |
| Google Gemini | Separate CachedContent | ⏳ Phase 2 | Separate lifecycle |
| DeepSeek | None | ❌ N/A | N/A |
| Ollama/Local | None | ❌ N/A | N/A |

---

## 6. UI Settings

### 6.1 Provider Settings Page

Add to the provider settings for Anthropic/Bedrock:

```
┌─ Prompt Caching ───────────────────────────────────┐
│                                                     │
│  ☑ Enable Prompt Caching                            │
│                                                     │
│  Cache Depth: [  4  ]                               │
│  (Number of recent messages to exclude from cache)  │
│  Higher = more cache hits, but cache is larger      │
│  Recommended: 4-6 for roleplay                      │
│                                                     │
│  ┌─────────────────────────────────────────────┐    │
│  │ ⚠ When caching is enabled:                  │    │
│  │ • World Book "at_depth" entries should be   │    │
│  │   placed deeper than Cache Depth             │    │
│  │ • Editing history may invalidate caches      │    │
│  │ • Dynamic content breaks prefix matching     │    │
│  └─────────────────────────────────────────────┘    │
│                                                     │
└─────────────────────────────────────────────────────┘
```

### 6.2 Token Usage Display

Replace the token counter in `TokenUsageBar` to show cache metrics when available:

```tsx
// After obtaining cache metrics from the last response:
{cacheHitRatio > 0 && (
  <Text span size="xs" c="green">
    🔥 {(cacheHitRatio * 100).toFixed(0)}% cached
  </Text>
)}
```

---

## 7. Implementation Phases

### Phase 1: Anthropic + OpenAI (Current)

| # | Task | Files | Provider |
|---|------|-------|----------|
| 1 | Move cache breakpoints after pipeline (orchestration.ts) | `orchestration.ts` | All |
| 2 | Implement cachingDepth-aware breakpoint placement | New: `shared/models/cache-breakpoints.ts` | Anthropic |
| 3 | Add cache metrics extraction from provider responses | `model-calls/index.ts` + shared types | Anthropic + OpenAI |
| 4 | Add cache hit ratio to token usage display | `TokenUsageBar.tsx` + message tip | All |
| 5 | Add cachingDepth to SessionSettings | `session.ts` | All |
| 6 | Add cache settings UI | Provider settings page | Anthropic |
| 7 | Add World Book at_depth → cache invalidation warnings | World Book entry form | All |

### Phase 2: Google Gemini (Future)

| # | Task | Files | Provider |
|---|------|-------|----------|
| 8 | Implement CachedContent lifecycle management | New: `renderer/packages/cache/gemini-cache.ts` | Gemini |
| 9 | Wire cache updates to conversation changes | `orchestration.ts` | Gemini |
| 10 | Gemini cache UI (cache status, manual refresh) | Provider settings | Gemini |

---

## 8. File Map

```
Phase 1 (7 modified files, ~200 lines net):
─────────────────────────────────────────────
MODIFY src/renderer/stores/session/orchestration.ts     — Move breakpoints after pipeline
CREATE src/shared/models/cache-breakpoints.ts            — Provider-agnostic breakpoint engine
CREATE src/renderer/packages/model-calls/cache-metrics.ts — Extract cache metrics from responses
MODIFY src/renderer/components/InputBox/TokenUsageBar.tsx — Show cache hit ratio
MODIFY src/shared/types/session.ts                       — Add cachingDepth setting
MODIFY src/shared/types/settings.ts                      — Add cache settings schema
MODIFY src/renderer/routes/settings/provider/...         — Cache config UI for Anthropic
```

---

## 9. Edge Cases

| Scenario | Behavior |
|----------|----------|
| World Book `at_depth` = 0 and `cachingDepth` = 4 | at_depth inserts at very end (splicing at depth 0 = before last message), within non-cached zone → ✅ Safe |
| World Book `at_depth` = 10 and `cachingDepth` = 4 | at_depth inserts deep in history, BEFORE the cache breakpoint → 🔴 Cache invalidated. **Solution:** UI shows warning "at_depth entries > cachingDepth will invalidate cache" |
| Preset `in_chat` with depth = 0 | Same as world book at_depth=0 → ✅ Safe if depth >= cachingDepth |
| Message editing | From the edit point forward, all cached prefixes change → 🔴 All caches from edit point invalidated (same as ST) |
| Compaction | Changes the message structure → 🟡 Cache may be invalidated. After compaction, the context token cache (L2) is already evicted due to key change |
| Model switching (e.g., 4 messages of Claude → Gemini) | Cache is provider-specific → ✅ No cross-contamination |
| Streaming | Cache breakpoints are added to the prompt BEFORE sending. No impact on streaming logic |
| Anthropic Bedrock | Same `cache_control` mechanism → ✅ Works identically |
