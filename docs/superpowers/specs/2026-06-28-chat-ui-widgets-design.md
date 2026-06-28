# Chat UI HTML 控件嵌入方案

## 概述

在 Chatbox Android 端（Capacitor WebView）的聊天消息中,支持 AI 直接输出的结构化 HTML 控件渲染,包括 `<details>` 折叠面板和自定义交互控件（toggle 开关）。

## 动机

用户通过 AI prompt 引导模型输出结构化 HTML 模板（包含包养日记、环境/状态栏、记忆区等模块）,其中包含：

- `\<details>\<summary>` 折叠面板 — 按模块收纳信息
- `\<pre>` 格式化内容 — 多行结构化数据
- `\<span data-toggle="...">` 交互开关 — 如「偷听心声」切换,影响后续 AI 回复行为

当前 react-markdown 渲染器将 HTML 转义为纯文本,无法实现上述交互效果。

## 设计原则

1. **最小改动** — 不改变现有 Markdown 管道,不引入 rehype-raw
2. **安全优先** — DOMPurify 清洗 AI 输出,零 XSS 面
3. **流式兼容** — 生成过程中不解析 HTML,生成完毕后再做分割渲染
4. **状态可持久化** — toggle 开关状态存入 Session 对象,随会话存储并注入上下文

## 架构

```
AI 原始回复文本（含 chat-ui HTML）
  → Message.tsx 中 splitChatUI() 分割
    ↓
  text 段 → react-markdown 渲染
  chat-ui 段 → ChatUIPanel 组件渲染
    ├── DOMPurify 白名单清洗
    ├── dangerouslySetInnerHTML 渲染
    └── createRoot 挂载 React Switch → 替换 [data-toggle] 占位元素
         └── 用户交互
              → chatStore.updateChatUIState()
                → Session.chatUIState 更新
                  → context-builder 读取 → 注入 AI 上下文
```

## 详细设计

### 1. 类型定义

`SessionSchema` 新增字段：

```typescript
// src/shared/types/session.ts
chatUIState: z.record(z.string(), z.boolean()).optional()
```

示例：`{ "eavesdropping": true }`

### 2. 消息分割 — splitChatUI

```typescript
// src/renderer/utils/splitChatUI.ts
export interface TextSegment {
  type: 'text' | 'chat-ui'
  content: string
}

export function splitChatUI(text: string): TextSegment[]
```

规则：

- 用正则 `/`<div\s+id="chat-ui-[^"]*"[^>]*>[\s\S]*?<\/div>`/gi 匹配 chat-ui 块
- 消息可能包含 0 个、1 个或多个 chat-ui 块,交替分割为 `text` / `chat-ui` / `text` 段
- 不完整/不匹配的 HTML 不会触发分割,fallback 到纯文本显示

### 3. ChatUIPanel 组件

```typescript
// src/renderer/components/ChatUIPanel.tsx
interface ChatUIPanelProps {
  html: string
  toggleStates: Record<string, boolean>
  onToggle: (toggleId: string, value: boolean) => void
}
```

**DOMPurify 白名单：**

| 维度 | 配置 |
|------|------|
| 允许标签 | `div, details, summary, pre, h1, h2, span, p, br, strong, em, ul, li, label, input` |
| 允许属性 | `id, class, data-toggle, data-default, type, checked` |
| 默认移除 | 所有 `on*` 事件处理器、`<script>`、`<iframe>`、`<object>` 等危险内容 |

**Toggle 挂载机制：**

AI 输出格式约定（由 prompt 保证）：

```html
偷听心声：<label class="chat-ui-toggle">
  <input type="checkbox" data-toggle="eavesdropping" data-default="off" />
  <span class="slider"></span>
</label>（默认关）
```

ChatUIPanel 内部：

1. 渲染 DOMPurify 清洗后的 HTML 到 div
2. useEffect 中用 `container.querySelectorAll('input[data-toggle]')` 查找 checkbox
3. 遍历找到的 checkbox，设置 `checked` 状态（从 `toggleStates` prop 读取）
4. 为每个 checkbox 添加 `change` 事件监听器，调用 `onToggle(id, checked)`
5. 同时应用 CSS 伪元素样式使 checkbox 表现为 switch 开关
6. cleanup 移除事件监听器

使用原生 HTML checkbox 而非 `createRoot` 挂载 React 组件的原因：
- 避免脱离父 React Context（MantineProvider），导致 Switch 组件样式异常
- 零额外开销，toggle 逻辑纯由 CSS + 事件监听完成
- 与 DOMPurify 的 filter 机制无缝配合

CSS 样式通过 ChatUIPanel 自身的 CSS module 或内联 style 注入。

### 4. Message.tsx 集成点

在 text contentPart 渲染分支,`!msg.generating && enableMarkdownRendering` 条件下：

```tsx
if (!msg.generating) {
  const segments = splitChatUI(item.text ?? '')
  return segments.map((seg, i) =>
    seg.type === 'chat-ui'
      ? <ChatUIPanel ... />
      : <Markdown ...>{seg.content}</Markdown>
  )
}
```

生成中（generating = true）走原有纯 Markdown 路径,不分割。

### 5. 状态持久化

```typescript
// chatStore.ts — 新增 action
export const updateChatUIState = (sessionId: string, toggleId: string, value: boolean) => {
  useChatStore.setState(state => {
    const session = state.sessionMap[sessionId]
    if (!session) return state
    return {
      sessionMap: {
        ...state.sessionMap,
        [sessionId]: {
          ...session,
          chatUIState: { ...session.chatUIState, [toggleId]: value },
        },
      },
    }
  })
}
```

### 6. 上下文注入

在 `context-builder.ts` 的 `buildContextForAI` 中,在返回消息数组前检查 `session.chatUIState`：

| toggleId | value | 注入指令 |
|----------|-------|---------|
| `eavesdropping` | `true` | `【系统通知】「偷听心声」已开启。请在回复中穿插NPC的内心独白、隐藏想法和真实感受，以明显区别于外部描写的格式呈现。` |
| (其他) | (略) | 扩展点 — 新增 toggle 只需在此添加映射 |

注入方式：在消息数组头部插入一条 `role: 'system'` 消息。

### 7. AI Prompt 配合

AI 输出的 chat-ui HTML 需遵循以下约定：

```html
<div id="chat-ui-xxxx">
<details>
<summary>面板标题</summary>
<pre>字段内容...</pre>
</details>
</div>
```

Toggle 占位格式：

```html
偷听心声：<label class="chat-ui-toggle">
  <input type="checkbox" data-toggle="eavesdropping" data-default="off" />
  <span class="slider"></span>
</label>（默认关）
```

`data-default` 值：`"on"` = 默认开启,`"off"` = 默认关闭。

## 改动清单

| # | 文件 | 改动类型 | 行数估计 |
|---|------|---------|---------|
| 1 | `package.json` | 添加 `dompurify` 和 `@types/dompurify` 依赖 | - |
| 2 | `src/shared/types/session.ts` | SessionSchema 新增 `chatUIState` 字段 | +3 |
| 3 | `src/renderer/components/ChatUIPanel.tsx` | **新增文件** | ~120 |
| 4 | `src/renderer/components/chat/Message.tsx` | text contentPart 渲染分支增加分割逻辑 | +30 |
| 5 | `src/renderer/utils/splitChatUI.ts` | **新增文件** | ~30 |
| 6 | `src/renderer/stores/chatStore.ts` | 新增 `updateChatUIState` action | +12 |
| 7 | `src/renderer/packages/context-management/context-builder.ts` | 新增 `injectChatUIInstructions` 函数及调用点 | +25 |

总新增约 ~190 行,修改约 ~30 行。

## 边界情况

| 场景 | 行为 |
|------|------|
| AI 输出不含 chat-ui div | splitChatUI 返回单条 `[{ type: 'text' }]`,行为不变 |
| AI 输出不完整/格式错误的 chat-ui | 正则不匹配,不回退到特殊渲染 |
| 流式生成中 | 整条消息作为纯 Markdown 渲染,生成完毕后才分割 |
| 多条消息含 chat-ui | 各自独立处理,互不干扰 |
| 切换 session | toggle 状态绑定到 session,切换后恢复对应状态 |
| prompt injection 尝试插入 `<script>` | DOMPurify 移除 |
| Toggle 在历史消息中出现 | 正常渲染为 Switch,但历史消息中的 toggle 状态不影响当前上下文注入（只读 session 最新状态） |
| Android 低版本 WebView | details/summary 底层 WebView 支持,无需 polyfill |

## 替代方案备忘

- **rehype-raw**: 需要对所有 HTML 维护安全白名单,且与现有 remark/rehype 插件栈集成复杂,已排除
- **iframe sandbox**: 类似 Artifact 组件,安全隔离性好但渲染位置在 iframe 内,无法与消息上下文无缝融合,已排除
- **contentParts 扩展**: 更架构化但需要修改 AI prompt 输出格式,改动范围大,已排除
