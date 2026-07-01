# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Chatbox is a cross-platform desktop/mobile/web client for multiple AI LLM providers. Built with Electron + React + TypeScript. Supports OpenAI, Claude, Gemini, Ollama, and 20+ other providers.

## Build & Development Commands

```bash
pnpm install                     # Install dependencies (uses pnpm, not npm/yarn)
pnpm start                       # Start dev server with hot-reload (desktop)
pnpm run build                   # Production build
pnpm run package                 # Build + package for current platform (electron-builder)
pnpm run package:all             # Build + package for all platforms
pnpm run lint                    # Biome linting
pnpm run lint:fix                # Biome lint + auto-fix
pnpm run format                  # Biome formatting
pnpm run check                   # TypeScript type checking (tsc --noEmit)
pnpm run test                    # Vitest run (all tests)
pnpm run test:watch              # Vitest watch mode
pnpm run test:coverage           # Vitest with coverage
pnpm run test:ui                 # Vitest UI mode
```

**Platform-specific dev:**
```bash
pnpm run dev:web                 # Dev in browser (SPA mode)
pnpm run dev:local               # Dev with local API
pnpm run dev:debug               # Dev with Node inspector
```

**Run a single test:**
```bash
pnpm exec vitest run src/path/to/file.test.ts    # Single test file
pnpm exec vitest run -t "test name"              # By test name pattern
pnpm exec vitest run src/**/*.test.ts             # Glob pattern
```

**Mobile (Capacitor):**
```bash
export JAVA_HOME="/e/Android studio/jbr"                                             # Android: set JDK first
export PATH="$JAVA_HOME/bin:$PATH"
pnpm run mobile:sync:android          # Build web + capacitor sync android
cd android && ./gradlew assembleDebug  # Build debug APK
pnpm run mobile:android               # Sync + open in Android Studio
pnpm run mobile:sync:ios              # Build web + capacitor sync ios
pnpm run mobile:assets                # Generate asset icons (capacitor-assets)
```

## Architecture

### Process Architecture (Electron)

```
src/main/       → Electron main process (Node.js)
src/preload/    → Preload scripts (IPC bridge)
src/renderer/   → React UI (renderer process)
src/shared/     → Shared types, provider definitions, constants, OAuth
```

**IPC communication**: Main process exposes handlers (via `ipcMain.handle`) in `src/main/` modules. Renderer calls them via the preload bridge (`window.electronAPI`). The preload scripts in `src/preload/` define the typed API surface available to the renderer.

### Key Systems

**Provider System** (`src/shared/providers/`): Plugin-based architecture. Each AI provider (OpenAI, Claude, Gemini, DeepSeek, Ollama, etc.) is a self-contained definition file in `definitions/` that registers via `defineProvider()`. The registry pattern (`registry.ts`) discovers and configures providers dynamically. Custom providers from user config are integrated at runtime. Provider definitions export model lists, API configurations, and platform capabilities.

**Model Registry** (`src/renderer/packages/model-registry/` + `src/shared/model-registry/`): Client-side model resolution layer. Fetches and caches available models from providers, handles model ID normalization, and provides hooks (`useProviders`, `useChatboxAIModels`) for UI model selection. The `ModelSelector` component and `ModelList` component consume this.

**Session / Chat System** (`src/renderer/stores/session/`): Conversation management with streaming responses, tool calls, attachments, and message history. Core operations split across:
- `generation.ts` — AI response streaming and LLM call orchestration
- `messages.ts` — CRUD for messages within a session
- `threads.ts` — multi-thread conversation management
- `orchestration.ts` — orchestration pipeline (tool calls, context building, generation loop)
- `crud.ts` — persistence (save/load sessions from electron-store)
- `state.ts` — Zustand store shape and actions

**Session Store Structure** (`src/renderer/stores/sessionActions.ts`): Thin action layer over session state. Related stores: `chatStore.ts` (conversation UI state, stream status), `sessionHelpers.ts` (utility functions), `sessionAttachmentRagIndexing.ts` (RAG indexing for session attachments).

**Routing** (`src/renderer/routes/`): Uses TanStack Router with file-based routing and auto code-splitting. Route directories: `session/` (chat), `settings/` (all settings pages), `copilots/` (skill library), `image-creator/` (DALL-E UI), `task/` (task sessions), `characters/` (character gallery), `guide/`, `dev/`. Root route at `__root.tsx` includes error boundary.

**State Management**: Three-tier state approach:
- **Zustand stores**: `chatStore`, `uiStore`, `settingsStore`, `taskSessionStore`, `updateStore`, `authInfoStore`, `imageGenerationStore`, `onboardingStore`
- **Jotai atoms** for fine-grained reactive state: `sessionAtoms`, `configAtoms`, `compactionAtoms`, `uiAtoms`, `utilAtoms`, `throttleWriteSessionAtom`
- **TanStack Query** for server-state (provider model fetching, API calls)
- Persistence: `electron-store` (encrypted JSON) for settings and user data

**Knowledge Base** (`src/main/knowledge-base/`): Document parsing, chunking, embedding, and vector search for RAG. Supports local parsing (XPDF, Pandoc via `parsers/`) and cloud-based (MinerU). Uses libSQL for vector storage. Pluggable parser system with `file-loaders.ts` and `remote-file-parser.ts`.

**Skills** (`src/main/skills/`): Custom AI skill system (similar to custom GPTs). Skills are Markdown files with YAML frontmatter defining system prompts, file attachments, and trigger rules. Includes discovery (from GitHub repos), validation, and built-in skills. UI in `src/renderer/routes/copilots/` and hooks in `useCopilots.ts`.

**Context Management** (`src/renderer/packages/context-management/`): Token estimation, message compaction/summarization, and context window management. Handles sending the right subset of history to the AI given token limits.

**Model Calls** (`src/renderer/packages/model-calls/`): AI SDK integration layer. Orchestrates streaming LLM calls, tool execution, and chunk processing. Core files: `index.ts` (main call orchestration), `tools.ts` (tool execution), `toolsets/` (tool definitions), `preprocess.ts` (message preprocessing), `message-utils.ts`.

**Tools / Toolsets** (`src/renderer/packages/model-calls/toolsets/`): Tool definitions that models can invoke (code execution, web search, etc.). The `tools-builder.ts` in session constructs the tool configuration for each LLM call.

**MCP** (`src/main/mcp/` + `src/renderer/packages/mcp/`): Model Context Protocol support — connecting AI models to external tools via stdio-based MCP servers.

**OAuth** (`src/main/oauth/` + `src/shared/oauth/`): Multi-provider OAuth flow for services like OpenAI, Anthropic, GitHub Copilot, Qwen, MiniMax. Uses local callback server for the PKCE flow.

**Character System** (`src/renderer/character/`): SillyTavern V2 compatible character card system. Cards are imported from PNG (embedded JSON) or standalone JSON. Core subsystems:

- **Phase 0 — Card System**: Types (`types.ts`), PNG parser (`png-parser.ts`), JSON parser (`json-parser.ts`), store (`store.ts`), context builder (`context-builder.ts` — 6-layer context), token estimator, greeting utilities, macros (`macros.ts`), regex scripts (`regex-scripts.ts`), GAL rendering (`gal-renderer.tsx` — visual novel markup with `<scene>`, `<CG>`, `<status>`, `<marquee>` tags)
- **Phase 3A — Script Engine** (`script-engine/`, `script-store/`): iframe sandboxed JS execution with postMessage API bridge (`chatboxAPI`/`TavernHelper`). Script buttons appear in chat InputBox via `ScriptPanel`. Includes executor, API proxy, sandbox, and types.
- **Phase 3B — World Book** (`world-book/`): 8-phase keyword matching engine (`matcher.ts`), position-based lore injection (`injector.ts` — before/after char defs, at-depth, top/bottom author's note), multi-source resolver with 3 merge strategies, parser with SillyTavern format normalization (array→Record, numeric position/role→string enum, null→undefined), CRUD store with character binding.
- **Phase 3C — Presets** (`presets/`): SillyTavern Prompt Manager format. Zod schemas, parser, macro replacer ({{char}}, {{user}}, {{scenario}}, {{personality}}, {{model}}, etc.), 10-step prompt assembler (`assembler.ts`), CRUD store with character binding.
- **Phase 4 — Expression Images + CSS** (`css/`, `expression-store.ts`): Character expression PNG blobs stored in electron-store, `<expression>` tag + keyword heuristic selection, `ExpressionAvatar` component. CSS injection via sanizited `<style>` tags scoped by `data-character-css`.
- **Phase B P1 — Message Style** (`message-style/`): Per-character bubble styling (colors, font, radius, avatar position) persisted in style store, merged with card CSS via `mergeCharacterCSS()`. `CharacterStyleEditor` component in detail modal for visual configuration.
- **Phase B P1 — Voice/TTS** (`voice-store.ts`, `useTTS.ts`): Browser Web Speech API TTS per character. `TTSButton` on assistant messages, `CharacterVoiceSettings` panel in detail modal. Voice config persisted per character.
- **Phase B P2 — World Book Editor** (`components/world-book/`): Full GUI editor with entry CRUD, settings modal, test matching panel, JSON export. Route: `/settings/world-book/:bookId`.
- **Phase B P3 — Token Counter Bar** (`TokenUsageBar.tsx`): Visual progress bar replacing inline token text, color-coded segments (green/yellow/orange/red), pulse at 90%+.
- **Phase 3D — ST Variable System** (`st-variables/`): SillyTavern global variable system port. Variable store (`store.ts`) with global (electron-store) and chat (in-memory) scopes. Single-pass macro resolver (`resolver.ts`) handling all ~20 ST macro types: `{{setglobalvar}}`, `{{getglobalvar}}`, `{{random}}`, `{{roll}}`, `{{time}}`, `{{input}}`, `{{// comment}}`, etc. Integrates as Stage 4 of the generation pipeline in `orchestration.ts`. Essential for preset compatibility — enables writing style switching, MVU format toggling, and conditional content injection from presets like 梦鲸思客.
- **Phase 3E — Preset Prompt Toggle** (`components/presets/PresetPromptToggle.tsx`): UI for enabling/disabling individual prompts within a SillyTavern preset. Integrated into the preset settings page (`routes/settings/presets.tsx`).
- **XML Content Extractor** (`xml-extractor.ts`): Extracts narrative content from structured XML output (e.g. `<dream_plot>`, `<dream_body>`, custom schemas). Converts metadata sections to collapsible `<details>` HTML. Strips thinking/reasoning/internal tags. Integrated into `GALRenderer` pipeline.

**Orchestration Pipeline** (`src/renderer/stores/session/orchestration.ts`): The generation pipeline stages in order:
1. Character context injection via `buildCharacterContext()` (Phase 0)
2. World Info injection via `matchWorldEntries` + `injectWorldInfo` (Phase 3B)
3. Chat UI state injection (eavesdropping toggles)
4. Preset formatting via `assemblePresetMessages` (Phase 3C) — resolves `{{char}}`, `{{user}}`, `{{scenario}}`, `{{chatHistory}}`, etc.
5. Script execution via `executeScriptTrees` (Phase 3A)
6. **ST Macro Resolution** via `resolveSTMacrosInMessages()` (Phase 3D) — resolves remaining `{{setglobalvar}}`, `{{getglobalvar}}`, `{{random}}`, `{{roll}}`, `{{time}}`, `{{input}}`, `{{//}}` etc. Runs after all other assembly so side-effect macros see the final context.
7. Cache breakpoint placement via `addCacheBreakpoints()` (for Anthropic/Bedrock)
8. System prompt injection + convert-to-model-format
9. LLM call
All stages wrapped in try/catch — failure in any stage doesn't block generation.

**Adapters** (`src/renderer/adapters/` + `src/main/adapters/`): Platform-specific abstraction layer for Sentry error tracking and other cross-cutting concerns that differ between Electron and web/mobile environments.

**Packages Layer** (`src/renderer/packages/`): Internal monorepo-style module organization. Each package is a self-contained subsystem:
- `context-management/` — token estimation, compaction
- `model-calls/` — LLM call orchestration
- `model-registry/` — model listing and resolution
- `model-context/` — context window management
- `model-setting-utils/` — provider settings helpers
- `mcp/` — MCP client integration
- `skills/` — skill execution engine
- `token-estimation/` — token counting utilities
- `tools/` — tool execution infrastructure
- `translation/` — i18n utilities
- `web-search/` — web search integration

### Mobile

Capacitor-based iOS and Android support. The web output in `release/app/dist/renderer` is synced to native projects via `npx cap sync`. Platform adaptations in `src/renderer/platform/` and `src/renderer/setup/mobile_safe_area.ts`. The `capacitor.config.ts` defines app ID and server configuration.

### i18n

Locale files in `src/renderer/i18n/locales/` — 14 languages including English, Chinese (Simplified/Traditional), Japanese, Korean, and European languages. Uses `i18next` with hooks (`useI18nEffect.ts`, `useDefaultSystemLanguage.ts`) for language detection and switching.

### Component Organization

Components in `src/renderer/components/` organized by domain:
- `chat/` — Message list, message components, compaction status
- `InputBox/` — Message input with toolbars
- `layout/` — Header, page shells, toolbars, window controls
- `common/` — Shared components (ErrorBoundary, etc.)
- `settings/` — Settings page components
- `ui/` — Generic UI building blocks
- `session/` — Session-related UI
- `task/` — Task session UI
- `message-parts/` — Message content rendering (markdown, images, etc.)
- `knowledge-base/`, `mcp/`, `stories/` — Domain-specific components

### Build System

- **electron-vite** for Vite-based Electron builds (main + preload + renderer)
- **electron-builder** for packaging (config in `electron-builder.yml`); outputs NSIS (Windows), DMG (macOS), AppImage/deb (Linux)
- **TanStack Router Vite plugin** for auto-generated route tree
- **Web version**: `CHATBOX_BUILD_PLATFORM=web` env var produces an SPA build
- **Mobile**: Capacitor syncs web build into native iOS/Android projects
- **Biome** for linting/formatting (config in `biome.json`; 2 spaces, single quotes, no semicolons, trailing commas, 120 line width)
- **Vitest** for testing (global test APIs enabled, node environment, `src/**/*.{test,spec}.{ts,tsx}` pattern)
- **.erb/scripts/** — Build helper scripts (dependency linking, code signing, libsql patching, notarization)

### Config & Data Storage

- `electron-store` (encrypted JSON in userData) for settings
- `electron-store` blobs for user data (conversations, messages, sessions)
- libSQL (`src/main/knowledge-base/db.ts`) for vector embeddings (knowledge base)
- Config file auto-backup/restore mechanism in `src/main/store-node.ts`

### Error Handling

Multi-layered error handling documented in `ERROR_HANDLING.md`:
1. React Error Boundaries (`src/renderer/components/common/ErrorBoundary.tsx`)
2. Global window error handlers (`src/renderer/setup/global_error_handler.ts`)
3. Unhandled promise rejection handlers
4. Console error monitoring for specific patterns
5. Sentry integration (self-hosted instance) with structured error context
6. Error testing utilities available at `window.errorTestingUtils` in dev mode

### SillyTavern Compatibility Layer (Important Patterns)

**Test patterns for Zod-inferred types:** Tests frequently construct entries with `as` type assertions (`as WorldEntry`, `as PresetData`). These DO NOT apply Zod defaults, so fields like `enabled` are `undefined` rather than `true`. Always use `=== false` to check disabled state (not `!field`), and provide `??` fallbacks for optional fields.

**Import normalization:** SillyTavern format often differs from Chatbox's internal representation:
- Entries can be `Array` or `Record` — array format is auto-converted with UUID generation
- `position` uses numbers (0-7) not strings — automatically mapped in the parser
- `role` uses numbers (0-2) not strings — automatically mapped in the parser
- `null` values in JSON don't trigger Zod `.default()` — use `nullToUndefined` conversion
- Schema `.strict()` rejects unknown keys — use `.strip()` for import schemas (PresetDataSchema, WorldEntrySchema default to `.strip()`; WorldBookSettingsSchema also uses `.strip()`)

**Storage layer:**
- `@/storage` (`src/renderer/storage/`) provides `getItem`, `setItem` (debounced), `setItemNow` (immediate), `setBlob`, `getBlob`, `delBlob`
- `setItem` is debounced by default; use `setItemNow` for critical writes (world book import, settings changes)
- Blob storage (`setBlob`/`getBlob`) stores base64-encoded data (avatars, expression images)
- All stores use the async pattern: `getData()` → mutate → `saveData()`

**Session creation from character:** When creating a session from a character (`routes/characters/index.tsx`), pass `worldBookId` and `presetId` from the character's bindings to enable pipeline injection. These are stored in `SessionSchema` as optional string fields.

### Key Conventions

- Code style: Biome (2 spaces, single quotes, no semicolons, trailing commas, 120 line width)
- Tests co-located with source as `*.test.ts` or `*.test.tsx`; integration tests in `test/integration/`
- Gherkin feature files in `features/` (cucumber-style BDD scenarios)
- New AI providers are added by creating a definition file in `src/shared/providers/definitions/`
- New models for existing providers go in `src/shared/providers/definitions/models/`
- State persistence via Zustand stores + `electron-store`; migration logic in `stores/migration.ts`
- Provider model fetching uses TanStack Query for caching and deduplication
- Settings store at `stores/settingsStore.ts` with typed settings schema in `shared/types/settings.ts`
- Path aliases: `@/` → `src/renderer`, `src/` → `src/`, `@shared/` → `src/shared`

### Stream Options & Cache Metrics

**Stream MUST include usage for token/cache tracking.** When calling OpenAI-compatible APIs in streaming mode, `stream_options: { include_usage: true }` must be in the request body — otherwise the API silently omits the `usage` object from the final chunk, making cache hit tracking and token accounting impossible. This is set globally in `abstract-ai-sdk.ts` via `providerOptions.openai.streamOptions`.

**Cache metrics extraction** (`stores/cacheMetricsStore.ts`, `components/common/CacheBadge.tsx`): After each LLM response, `orchestration.ts` extracts `cacheReadInputTokens` and `cacheCreationTokens` from `processorState.usage` and stores them in `useCacheMetricsStore`. The `CacheBadge` component displays `🔥 X% cached` in the InputBox. Supported providers:
- Anthropic: `usage.cache_read_input_tokens`
- OpenAI: `usage.prompt_tokens_details.cached_tokens`
- DeepSeek: `usage.prompt_cache_hit_tokens`

**Cache breakpoint placement** (`shared/models/cache-breakpoints.ts`): Anthropic explicit caching via `cache_control: { type: 'ephemeral' }` must be applied AFTER all context assembly (World Book, Presets, Character Context) and BEFORE `convertToModelMessages()`. Uses `cachingDepth` (default: 4) to control how many recent messages are excluded from the cache prefix. World Book `at_depth` entries with depth < `cachingDepth` will invalidate the cache prefix.

### Offline Support

`stores/networkStore.ts` (Zustand) tracks `navigator.onLine` state via `online`/`offline` events. Hook `useNetworkStatus()` provides `{ isOnline }`. The `OfflineBanner` component (sticky yellow alert) renders globally in `__root.tsx`. `messageQueueStore.ts` persists pending messages via Zustand `persist` middleware — when offline, `InputBox` enqueues messages instead of sending, and auto-replays the queue on reconnect via `useEffect` watching `isOnline` transitions. In `orchestration.ts`, `TypeError: Failed to fetch` is caught and converted to a user-friendly offline error message displayed in `MessageErrTips.tsx`.

### Multi-Provider Prompt Caching (Important Patterns)

| Provider | Cache Type | Implementation | Notes |
|----------|-----------|---------------|-------|
| Anthropic Claude | Explicit `cache_control` | `addAnthropicBreakpoints()` in `cache-breakpoints.ts` | 3 breakpoints max, 5min TTL, 90% discount |
| OpenAI | Automatic prefix | No code needed — optimize message ordering | 50% discount, auto-detected |
| Google Gemini | Separate `CachedContent` resource | Not yet implemented (Phase 2) | Requires explicit API lifecycle |
| DeepSeek / Ollama / Local | None | — | No caching support |

**World Book/Preset cache interaction:** `at_depth` entries with depth < `cachingDepth` will invalidate the cache prefix. UI shows warnings when this condition is detected.
