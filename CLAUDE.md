# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Chatbox is a cross-platform desktop/mobile/web client for multiple AI LLM providers. Built with Electron + React + TypeScript. Supports OpenAI, Claude, Gemini, Ollama, and 20+ other providers.

## Build & Development Commands

```bash
pnpm install         # Install dependencies (uses pnpm, not npm/yarn)
pnpm start           # Start dev server with hot-reload
pnpm run build       # Production build
pnpm run lint        # Biome linting
pnpm run lint:fix    # Biome lint + auto-fix
pnpm run format      # Biome formatting
pnpm run check       # TypeScript type checking (tsc --noEmit)
pnpm run test        # Vitest run (all tests)
pnpm run test:watch  # Vitest watch mode
pnpm run test:coverage # Vitest with coverage
pnpm run test:ui     # Vitest UI mode
pnpm run package     # Build + package for current platform (electron-builder)
```

**Platform-specific dev:**
```bash
pnpm run dev:web      # Dev in browser (SPA mode)
pnpm run dev:local    # Dev with local API
pnpm run dev:debug    # Dev with Node inspector
```

## Architecture

### Process Architecture (Electron)

```
src/main/       → Electron main process (Node.js)
src/preload/    → Preload scripts (IPC bridge)
src/renderer/   → React UI (renderer process)
src/shared/     → Shared types, providers, models, OAuth, constants
```

### Key Systems

**Provider System** (`src/shared/providers/`): Plugin-based architecture. Each AI provider (OpenAI, Claude, Gemini, etc.) is a self-contained definition file in `definitions/` that registers itself via `defineProvider()`. The registry pattern allows providers to be discovered and configured dynamically. Custom providers from user config are integrated at runtime.

**Session / Chat System** (`src/renderer/stores/session/`): Conversation management with streaming responses, tool calls, attachments, and message history. Uses Zustand for state management. Core operations split across: `generation.ts` (AI response streaming), `messages.ts` (CRUD), `threads.ts` (multi-thread), `orchestration.ts` (orchestration pipeline), `crud.ts` (persistence).

**Routing** (`src/renderer/routes/`): Uses TanStack Router with file-based routing and auto code-splitting. Key routes: `session/$sessionId` (chat), `settings/` (all settings pages), `copilots/` (skill library), `image-creator/` (DALL-E UI), `task/$taskId` (task sessions).

**State Management**: Multiple stores using different approaches:
- Zustand stores: `chatStore`, `uiStore`, `settingsStore`, `taskSessionStore`, `updateStore`
- Jotai atoms for fine-grained reactive state: `sessionAtoms`, `configAtoms`, `compactionAtoms`
- TanStack Query for server-state (API calls, provider configs)

**Knowledge Base** (`src/main/knowledge-base/`): Document parsing, chunking, embedding, and vector search for RAG. Supports local parsing (XPDF, Pandoc, etc.) and cloud-based (MinerU). Uses libSQL for vector storage. Pluggable parser system.

**Skills** (`src/main/skills/`): Custom AI skill system (similar to custom GPTs). Skills are Markdown files with YAML frontmatter defining system prompts, file attachments, and trigger rules. Includes discovery (from GitHub repos), validation, and built-in skills.

**Context Management** (`src/renderer/packages/context-management/`): Token estimation, message compaction/summarization, and context window management. Handles sending the right subset of history to the AI given token limits.

**Model Calls** (`src/renderer/packages/model-calls/`): AI SDK integration layer. Orchestrates streaming LLM calls, tool execution, and chunk processing. Supports text generation, image generation, and tool-using agents.

**MCP** (`src/main/mcp/` + `src/renderer/packages/mcp/`): Model Context Protocol support — connecting AI models to external tools via stdio-based MCP servers.

**OAuth** (`src/main/oauth/` + `src/shared/oauth/`): Multi-provider OAuth flow for services like OpenAI, Anthropic, GitHub Copilot, Qwen, MiniMax. Uses local callback server for the PKCE flow.

**Mobile** (`capacitor` configs + `src/renderer/setup/mobile_safe_area.ts`): iOS and Android support via Capacitor. Shared UI codebase with platform-specific adaptations.

**Internationalization**: Uses i18next with locale files.

**Sandbox** (`src/main/sandbox/`): Isolated code execution environment for running generated code (Python, JS, etc.).

### Build System

- **electron-vite** for Vite-based Electron builds (main + preload + renderer)
- **electron-builder** for packaging (config in `electron-builder.yml`)
- **TanStack Router Vite plugin** for auto-generated route tree
- **Web version**: `CHATBOX_BUILD_PLATFORM=web` env var produces an SPA build
- **Mobile**: Capacitor syncs web build into native iOS/Android projects

### Config & Data Storage

- `electron-store` (encrypted JSON in userData) for settings
- `electron-store` blobs for user data (conversations, etc.)
- libSQL for vector embeddings (knowledge base)
- Config file auto-backup/restore mechanism in `src/main/store-node.ts`

### Key Conventions

- Code style: Biome (2 spaces, single quotes, no semicolons, trailing commas, 120 line width)
- State is persisted through `src/renderer/stores/settingsStore.ts` and related store files
- New AI providers are added by creating a definition file in `src/shared/providers/definitions/`
- Tests co-located with source as `*.test.ts` or `*.test.tsx`
- Integration tests in `test/integration/`
- Gherkin feature files in `features/`
- Error tracking via Sentry (self-hosted instance)