# Chat UI HTML Widgets 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 使 Chatbox Android 端聊天消息支持 AI 直接输出的结构化 HTML 控件（`<details>` 折叠面板 + toggle 开关），实现交互式角色状态展示

**Architecture:** 在 react-markdown 管道外新增预处理层：`splitChatUI()` 将消息文本按 `<div id="chat-ui-...">` 分割为 text/chat-ui 段，chat-ui 段由 `ChatUIPanel` 组件经 DOMPurify 清洗后渲染，toggle checkbox 通过事件委托实现状态同步。开关状态存入 `Session.chatUIState`，在 `buildContextForSession` 时注入 AI 上下文

**Tech Stack:** React 19, react-markdown, DOMPurify, Zod (SessionSchema), TanStack Query (chatStore), Capacitor WebView, Mantine UI

---

## File Structure

| 文件 | 角色 |
|------|------|
| `src/shared/types/session.ts` | SessionSchema 新增 `chatUIState` 字段 |
| `src/renderer/utils/splitChatUI.ts` | 工具函数：按 chat-ui div 分割消息文本 |
| `src/renderer/components/ChatUIPanel.tsx` | 核心组件：DOMPurify 清洗 + HTML 渲染 + toggle 事件委托 |
| `src/renderer/components/chat/Message.tsx` | 集成点：text contentPart 渲染分支增加 chat-ui 分割逻辑 |
| `src/renderer/stores/chatStore.ts` | 新增 `updateChatUIState` action（复用 `updateSession`） |
| `src/renderer/packages/context-management/context-builder.ts` | `buildContextForSession` 中注入 toggle 指令到 AI 上下文 |
| `package.json` | 新增 `dompurify` 依赖 |

---

### Task 1: 安装依赖

**Files:**
- Modify: `package.json`

- [ ] **Step 1: 安装 dompurify**

Run:
```bash
pnpm add dompurify
pnpm add -D @types/dompurify
```

Expected: `dompurify` added to `dependencies`, `@types/dompurify` to `devDependencies`.

- [ ] **Step 2: Commit**

```bash
git add package.json pnpm-lock.yaml
git commit -m "chore: add dompurify dependency for HTML sanitization"
```

---

### Task 2: SessionSchema 新增 chatUIState

**Files:**
- Modify: `src/shared/types/session.ts`

- [ ] **Step 1: 在 SessionSchema 中追加 chatUIState 字段**

在 `SessionSchema` (`src/shared/types/session.ts:267-283`) 的 `compactionPoints` 行之前新增：

```typescript
// src/shared/types/session.ts — SessionSchema 内部
  chatUIState: z.record(z.string(), z.boolean()).optional(),
```

最终效果：

```typescript
export const SessionSchema = z.object({
  id: z.string(),
  type: SessionTypeSchema.optional(),
  name: z.string(),
  picUrl: z.string().optional(),
  messages: z.array(MessageSchema),
  starred: z.boolean().optional(),
  hidden: z.boolean().optional(),
  copilotId: z.string().optional(),
  assistantAvatarKey: z.string().optional(),
  backgroundImage: ImageSourceSchema.optional(),
  settings: SessionSettingsSchema.optional(),
  threads: z.array(SessionThreadSchema).optional(),
  threadName: z.string().optional(),
  messageForksHash: z.record(z.string(), MessageForkSchema).optional(),
  chatUIState: z.record(z.string(), z.boolean()).optional(),
  compactionPoints: z.array(CompactionPointSchema).optional(),
})
```

- [ ] **Step 2: Commit**

```bash
git add src/shared/types/session.ts
git commit -m "feat: add chatUIState field to SessionSchema"
```

---

### Task 3: 实现 splitChatUI 工具函数

**Files:**
- Create: `src/renderer/utils/splitChatUI.ts`

- [ ] **Step 1: 创建 splitChatUI.ts**

```typescript
// src/renderer/utils/splitChatUI.ts

export interface TextSegment {
  type: 'text' | 'chat-ui'
  content: string
}

/**
 * Splits message text into alternating text / chat-ui segments.
 *
 * chat-ui blocks are identified by <div id="chat-ui-...">...</div>.
 * If no chat-ui block is found, returns a single text segment.
 * Incomplete/unmatched blocks are treated as plain text.
 */
export function splitChatUI(text: string): TextSegment[] {
  const segments: TextSegment[] = []
  // Match <div id="chat-ui-..." ...> ... </div> (non-greedy, multiline)
  const regex = /<div\s+id="chat-ui-[^"]*"[^>]*>[\s\S]*?<\/div>/gi
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(text)) !== null) {
    // Text before this chat-ui block
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: text.slice(lastIndex, match.index) })
    }
    // The chat-ui block itself
    segments.push({ type: 'chat-ui', content: match[0] })
    lastIndex = match.index + match[0].length
  }
  // Remaining text after last chat-ui block
  if (lastIndex < text.length) {
    segments.push({ type: 'text', content: text.slice(lastIndex) })
  }

  return segments.length > 0 ? segments : [{ type: 'text', content: text }]
}
```

- [ ] **Step 2: 提交**

```bash
git add src/renderer/utils/splitChatUI.ts
git commit -m "feat: add splitChatUI utility for chat-ui HTML segmentation"
```

---

### Task 4: 实现 ChatUIPanel 核心组件

**Files:**
- Create: `src/renderer/components/ChatUIPanel.tsx`
- Create: `src/renderer/components/ChatUIPanel.css` (或使用 inline styles)

- [ ] **Step 1: 创建 ChatUIPanel 组件**

```tsx
// src/renderer/components/ChatUIPanel.tsx
import DOMPurify from 'dompurify'
import { memo, useEffect, useMemo, useRef, useCallback } from 'react'
import './ChatUIPanel.css'

// DOMPurify 白名单配置 — 只允许安全的结构化标签
const PURIFY_CONFIG: DOMPurify.Config = {
  ALLOWED_TAGS: [
    'div', 'details', 'summary', 'pre', 'h1', 'h2',
    'span', 'p', 'br', 'strong', 'em', 'ul', 'li',
    'label', 'input',
  ],
  ALLOWED_ATTR: ['id', 'class', 'data-toggle', 'data-default', 'type', 'checked'],
}

interface ChatUIPanelProps {
  html: string
  toggleStates: Record<string, boolean>
  onToggle: (toggleId: string, value: boolean) => void
}

function ChatUIPanel({ html, toggleStates, onToggle }: ChatUIPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  // 清洗 HTML — 只在 html 字符串变化时重新计算
  const sanitizedHtml = useMemo(() => {
    return DOMPurify.sanitize(html, PURIFY_CONFIG)
  }, [html])

  // 挂载 toggle checkbox 事件监听
  const handleToggleRef = useRef(onToggle)
  handleToggleRef.current = onToggle
  const toggleStatesRef = useRef(toggleStates)
  toggleStatesRef.current = toggleStates

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const checkboxes = container.querySelectorAll<HTMLInputElement>('input[data-toggle]')

    const handlers: Array<() => void> = []

    checkboxes.forEach((checkbox) => {
      const toggleId = checkbox.getAttribute('data-toggle')
      if (!toggleId) return

      // 设置初始状态
      const defaultStr = checkbox.getAttribute('data-default') || 'off'
      const defaultValue = defaultStr === 'on'
      checkbox.checked = toggleStatesRef.current[toggleId] ?? defaultValue

      // 添加 change 事件监听
      const handler = (e: Event) => {
        const target = e.target as HTMLInputElement
        handleToggleRef.current(toggleId, target.checked)
      }
      checkbox.addEventListener('change', handler)
      handlers.push(() => checkbox.removeEventListener('change', handler))
    })

    return () => {
      handlers.forEach((cleanup) => cleanup())
    }
  }, [sanitizedHtml]) // 只在 HTML 变化时重新挂载

  return <div ref={containerRef} className="chat-ui-panel" dangerouslySetInnerHTML={{ __html: sanitizedHtml }} />
}

export default memo(ChatUIPanel)
```

- [ ] **Step 2: 创建 CSS 样式文件**

```css
/* src/renderer/components/ChatUIPanel.css */

.chat-ui-panel {
  margin: 8px 0;
}

/* details/summary 折叠面板样式 */
.chat-ui-panel details {
  margin: 4px 0;
  border: 1px solid var(--chatbox-border-primary, #e0e0e0);
  border-radius: 8px;
  overflow: hidden;
}

.chat-ui-panel summary {
  padding: 8px 12px;
  cursor: pointer;
  font-weight: 600;
  background: var(--chatbox-background-secondary, #f5f5f5);
  user-select: none;
}

.chat-ui-panel summary:hover {
  filter: brightness(0.97);
}

.chat-ui-panel pre {
  padding: 8px 12px;
  margin: 0;
  white-space: pre-wrap;
  font-family: inherit;
  font-size: 0.9em;
  line-height: 1.5;
}

.chat-ui-panel h1 {
  font-size: 1.1em;
  font-weight: 700;
  margin: 0;
  padding: 8px 12px;
}

/* Toggle switch 样式 — 原生 checkbox 伪装成 switch */
.chat-ui-panel .chat-ui-toggle {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  user-select: none;
}

.chat-ui-panel .chat-ui-toggle input[type="checkbox"] {
  position: relative;
  width: 40px;
  height: 22px;
  appearance: none;
  -webkit-appearance: none;
  background: #ccc;
  border-radius: 11px;
  transition: background 0.2s;
  cursor: pointer;
  margin: 0;
  flex-shrink: 0;
}

.chat-ui-panel .chat-ui-toggle input[type="checkbox"]::before {
  content: '';
  position: absolute;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  top: 2px;
  left: 2px;
  background: white;
  transition: transform 0.2s;
  box-shadow: 0 1px 3px rgba(0,0,0,0.2);
}

.chat-ui-panel .chat-ui-toggle input[type="checkbox"]:checked {
  background: var(--chatbox-tint-brand, #228be6);
}

.chat-ui-panel .chat-ui-toggle input[type="checkbox"]:checked::before {
  transform: translateX(18px);
}
```

- [ ] **Step 3: 提交**

```bash
git add src/renderer/components/ChatUIPanel.tsx src/renderer/components/ChatUIPanel.css
git commit -m "feat: add ChatUIPanel component for safe AI-generated HTML rendering"
```

---

### Task 5: Message.tsx 集成 chat-ui 分割渲染

**Files:**
- Modify: `src/renderer/components/chat/Message.tsx`

- [ ] **Step 1: 新增 import**

在 Message.tsx 的 import 区域新增：

```typescript
import ChatUIPanel from '@/components/ChatUIPanel'
import { splitChatUI } from '@/utils/splitChatUI'
import { updateSession } from '@/stores/chatStore'
```

- [ ] **Step 2: 在组件顶部获取 chatUIState**

在 `_Message` 函数组件内，约第 90 行（其他 hooks 附近）新增：

```typescript
// 获取 session 中的 chatUIState
const session = useSession(sessionId)
const chatUIState = session?.chatUIState ?? {}
```

Wait — `useSession` 需要确认是否已在 Message.tsx 中 import。如果没有，需要新增：

```typescript
import { getSession, useSession } from '@/stores/chatStore'
```

Note: `useSession` is a hook from `@tanstack/react-query` wrapper, it must be called at the top level.

> **Actually**: Looking at the code, `getSession` is already imported (line 40). The component doesn't use `useSession` currently. Since `sessionId` changes infrequently, and the session data is already loaded in the parent, we can use `getSession` in an effect for the chatUIState, or pass it as a prop from the parent.

Let me reconsider. The toggle state needs to be reactive — when a user clicks a toggle, the UI should reflect the change immediately. Using `useSession` would make it reactive. Let's add `useSession`:

```typescript
import { getSession, useSession, updateSession } from '@/stores/chatStore'
```

Then at the top of `_Message`:

```typescript
const { session: currentSession } = useSession(sessionId)
const chatUIState = currentSession?.chatUIState ?? {}
```

- [ ] **Step 3: 修改 text contentPart 渲染分支**

找到 `item.type === 'text'` 的渲染分支（约第 426-444 行），将：

```tsx
) : item.type === 'text' ? (
  <div key={`text-${msg.id}-${index}`}>
    {enableMarkdownRendering && !isCollapsed ? (
      <Markdown
        uniqueId={`${msg.id}-${index}`}
        enableLaTeXRendering={enableLaTeXRendering}
        enableMermaidRendering={enableMermaidRendering}
        generating={msg.generating}
        onCodeCopy={onCodeCopy}
        onPreviewWebpage={onPreviewWebpage}
      >
        {item.text || ''}
      </Markdown>
    ) : (
      <div className="break-words [overflow-wrap:anywhere] whitespace-pre-line">
        {needCollapse && isCollapsed ? `${item.text.slice(0, collapseThreshold)}...` : item.text}
        {needCollapse && isCollapsed && CollapseButton}
      </div>
    )}
  </div>
)
```

修改为：

```tsx
) : item.type === 'text' ? (
  <div key={`text-${msg.id}-${index}`}>
    {enableMarkdownRendering && !isCollapsed ? (
      // 生成完毕后: 分割 chat-ui 块分别渲染
      !msg.generating ? (
        splitChatUI(item.text || '').map((seg, segIndex) =>
          seg.type === 'chat-ui' ? (
            <ChatUIPanel
              key={`cu-${msg.id}-${index}-${segIndex}`}
              html={seg.content}
              toggleStates={chatUIState}
              onToggle={(toggleId, value) => {
                updateSession(sessionId, { chatUIState: { ...chatUIState, [toggleId]: value } })
              }}
            />
          ) : (
            <Markdown
              key={`md-${msg.id}-${index}-${segIndex}`}
              uniqueId={`${msg.id}-${index}`}
              enableLaTeXRendering={enableLaTeXRendering}
              enableMermaidRendering={enableMermaidRendering}
              generating={msg.generating}
              onCodeCopy={onCodeCopy}
              onPreviewWebpage={onPreviewWebpage}
            >
              {seg.content}
            </Markdown>
          )
        )
      ) : (
        // 生成中: 走原有 Markdown 渲染
        <Markdown
          uniqueId={`${msg.id}-${index}`}
          enableLaTeXRendering={enableLaTeXRendering}
          enableMermaidRendering={enableMermaidRendering}
          generating={msg.generating}
          onCodeCopy={onCodeCopy}
          onPreviewWebpage={onPreviewWebpage}
        >
          {item.text || ''}
        </Markdown>
      )
    ) : (
      <div className="break-words [overflow-wrap:anywhere] whitespace-pre-line">
        {needCollapse && isCollapsed ? `${item.text.slice(0, collapseThreshold)}...` : item.text}
        {needCollapse && isCollapsed && CollapseButton}
      </div>
    )}
  </div>
)
```

- [ ] **Step 4: 提交**

```bash
git add src/renderer/components/chat/Message.tsx
git commit -m "feat: integrate chat-ui HTML segmentation and ChatUIPanel in Message"
```

---

### Task 6: 新增 updateChatUIState action

**Files:**
- Modify: `src/renderer/stores/chatStore.ts`

- [ ] **Step 1: 新增便捷导出函数**

在 `updateSession`（约第 279 行）之后新增：

```typescript
/**
 * Updates a specific chat UI toggle state for a session.
 * Merges with existing chatUIState so other toggles are preserved.
 */
export async function updateChatUIState(
  sessionId: string,
  toggleId: string,
  value: boolean,
): Promise<void> {
  // 读取当前 session 以确保合并而非覆盖
  const session = await getSession(sessionId)
  if (!session) return

  await updateSession(sessionId, {
    chatUIState: {
      ...(session.chatUIState ?? {}),
      [toggleId]: value,
    },
  })
}
```

- [ ] **Step 2: 在 Message.tsx 中使用 updateChatUIState**

将上面 Task 5 中的 inline `updateSession` 调用替换为 `updateChatUIState`：

```typescript
import { getSession, useSession, updateChatUIState } from '@/stores/chatStore'

// 在 ChatUIPanel 的 onToggle prop 中:
onToggle={(toggleId, value) => {
  updateChatUIState(sessionId, toggleId, value)
}}
```

- [ ] **Step 3: 提交**

```bash
git add src/renderer/stores/chatStore.ts src/renderer/components/chat/Message.tsx
git commit -m "feat: add updateChatUIState action for toggle state persistence"
```

---

### Task 7: 注入 Toggle 指令到 AI 上下文

**Files:**
- Modify: `src/renderer/packages/context-management/context-builder.ts`

- [ ] **Step 1: 新增 injectChatUIInstructions 函数并在 buildContextForSession 中使用**

在 `context-builder.ts` 末尾新增：

```typescript
/**
 * Generates system instruction text based on active chat UI toggles.
 * Returns null if no toggles are active.
 */
function injectChatUIInstructions(chatUIState?: Record<string, boolean>): string | null {
  if (!chatUIState) return null

  const lines: string[] = []

  if (chatUIState.eavesdropping) {
    lines.push(
      '【系统通知】「偷听心声」已开启。请在回复中穿插NPC的内心独白、隐藏想法和真实感受，' +
      '以明显区别于外部描写的格式呈现。',
    )
  }

  return lines.length > 0 ? lines.join('\n') : null
}
```

修改 `buildContextForSession`（约第 63-87 行）：

```typescript
export function buildContextForSession(
  session: Session,
  options?: {
    threadId?: string
    keepToolCallRounds?: number
    settings?: Partial<Settings>
  }
): Message[] {
  const { threadId, keepToolCallRounds = 2, settings } = options ?? {}

  let contextMessages: Message[]

  if (threadId && session.threads) {
    const thread = session.threads.find((t) => t.id === threadId)
    if (thread) {
      contextMessages = buildContextForThread(thread, { keepToolCallRounds, sessionSettings: session.settings, settings })
    } else {
      contextMessages = buildContextForAI({
        messages: session.messages,
        compactionPoints: session.compactionPoints,
        keepToolCallRounds,
        sessionSettings: session.settings,
        settings,
      })
    }
  } else {
    contextMessages = buildContextForAI({
      messages: session.messages,
      compactionPoints: session.compactionPoints,
      keepToolCallRounds,
      sessionSettings: session.settings,
      settings,
    })
  }

  // 注入 chat UI toggle 指令
  const injection = injectChatUIInstructions(session.chatUIState)
  if (injection) {
    contextMessages.unshift({
      id: 'chat-ui-state-injection',
      role: 'system',
      content: injection,
      contentParts: [{ type: 'text', text: injection }],
      timestamp: Date.now(),
    } as Message)
  }

  return contextMessages
}
```

- [ ] **Step 2: 提交**

```bash
git add src/renderer/packages/context-management/context-builder.ts
git commit -m "feat: inject chat UI toggle instructions into AI context"
```

---

## Task 8: 验证与测试

- [ ] **Step 1: 确保 TypeScript 编译通过**

```bash
pnpm run check
```

Expected: No type errors. If `useSession` causes issues (e.g., if it's not exported from chatStore), export it.

- [ ] **Step 2: 确保 lint 通过**

```bash
pnpm run lint
```

Expected: No lint errors.

- [ ] **Step 3: 运行现有测试确保无回归**

```bash
pnpm run test
```

Expected: All existing tests pass.

- [ ] **Step 4: 最终提交（如果有修复）**

```bash
git add -A && git commit -m "chore: fix type/lint issues after chat-ui integration"
```

---

## 设计决策摘要

| 决策 | 方案 | 原因 |
|------|------|------|
| HTML 清洗 | DOMPurify 白名单模式 | 安全、可配置、广泛使用 |
| Toggle 实现 | 原生 HTML checkbox + CSS 伪元素 | 避免 React Context 隔离、零依赖 |
| 事件绑定 | useEffect + addEventListener | 锁定 React root 之外的 DOM 元素 |
| 流式处理 | generating=true 时不分割 | 防止不完整 HTML 的闪烁解析 |
| 状态持久化 | `updateSession` → TanStack Query cache | 复用现有持久化通道，无额外存储层 |
| 上下文注入 | `buildContextForSession` 级别 | 直接访问 session 对象，不改 buildContextForAI 接口 |

---

## 验证方法

1. **Unit**: 为 `splitChatUI()` 编写测试（各种边界情况：无 chat-ui、多个 chat-ui、格式不完整）
2. **Integration**: 在 web 开发模式下启动（`pnpm run dev:web`），通过浏览器控制台模拟 AI 回复包含 chat-ui HTML
3. **Manual**: 在 Android 模拟器/真机上验证 toggle 点击、折叠面板展开/收起、切换 session 后状态恢复