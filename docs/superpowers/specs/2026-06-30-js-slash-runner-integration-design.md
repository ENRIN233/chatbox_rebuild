# JS-Slash-Runner Integration Design — Chatbox

**Status:** Design Document (Research Complete)
**Date:** 2026-06-30
**Source:** https://gitlab.com/novi028/JS-Slash-Runner (v4.8.14, 2739 commits)

---

## 1. JS-Slash-Runner 概述

JS-Slash-Runner (又名 "酒馆助手" / TavernHelper) 是 SillyTavern 的第三方扩展，提供：

1. **JavaScript 脚本运行环境** — 用户编写 JS 脚本，在酒馆内执行
2. **Slash 命令系统** — `/js-slash` 风格命令调用脚本
3. **丰富的 API 暴露** — ~130 个函数访问酒馆内部状态（角色、世界书、预设、消息、生成等）
4. **iframe 沙箱** — 脚本在 iframe 中执行，隔离于酒馆主进程
5. **脚本库管理** — 文件夹组织、变量绑定、按钮 UI、导出/导入
6. **渲染器** — 流式渲染、代码高亮、宏替换
7. **工具箱** — 变量管理器、提示词查看器、音频播放器、日志器
8. **一键优化** — 强制推荐世界书设置、最大化预设上下文长度等

### 关键数字

- **版本**: 4.8.14
- **提交数**: 2739
- **API 函数数**: ~130 (Window.TavernHelper)
- **Slash 命令数**: 2 (event-emit, audio)
- **脚本目标类型**: 3 (global / character / preset)
- **存储层级**: 4 (global / character / preset / chat)

---

## 2. 架构分析

### 2.1 入口流程

```
SillyTavern 加载扩展
  → src/index.ts: jQuery ready
    → registerMacros()           — 注册 {{macro}} 变量
    → registerSwipeEvent()       — 注册滑动手势
    → initTavernHelperObject()   — 挂载 window.TavernHelper API (~130 functions)
    → initThirdPartyObject()     — 创建 iframe 辅助 script URLs
    → initSlashCommands()        — 注册 /event-emit 和 /audio slash 命令
    → mount Vue App (Pinia + VueFinalModal + VueTippy)
      → Panel.vue → 多个 Tab: Script, Render, Developer, Info, Optimize, Toolbox
```

### 2.2 脚本执行机制 (iframe 沙箱)

**核心原理**: 用户写的 JS 代码在 iframe 内通过 `<script type="module">` 执行。

```
脚本内容 (JS code)
  → ScriptEditor.vue          — 用户编辑 JS 代码
  → iframe.ts: createSrc()    — 包装为完整 HTML
    ├── <base href="...">               — 锁定 iframe 的 base URL
    ├── third_party_script.html         — 第三方库 CDN (highlight.js, markdown-it, DOMPurify, etc.)
    ├── parent_jquery.js               — iframe 内模拟 jQuery，proxy 到 parent window 的 $
    ├── predefine.js                    — 预定义变量: 通过 parent.SillyTavern 访问酒馆 API
    └── <script type="module">         — 用户代码
          ${script.content}             — 实际 JS 代码
  → iframe srcdoc = createSrc(content)
  → 脚本在 iframe 内执行, 通过 parent.xxx 访问酒馆功能
```

**关键隔离机制**:
- 脚本在 `<iframe srcdoc="...">` 中执行
- 不能直接访问 parent 的 DOM/CSS
- 所有 API 调用通过 `parent.SillyTavern.*` 和 `parent.TavernHelper.*` 代理
- 没有直接的 Node.js 访问权限
- `predefine.js` 注入 `window.SillyTavern` 和 `window.TavernHelper` 的引用

### 2.3 脚本存储架构

```
ScriptTree = Script | ScriptFolder
  Script {
    type: 'script'
    enabled: boolean
    name: string
    id: string (uuidv4)
    content: string           // JS 代码
    info: string              // 作者备注 (Markdown/HTML)
    button: { enabled, buttons: [{name, visible}] }
    data: Record<string, any>  // 绑定的 JSON 变量
    export_with: { data, button }  // 导出选项
  }

ScriptFolder {
    type: 'folder'
    enabled: boolean
    name, id, icon, color
    scripts: Script[]
  }
```

**存储目标层级**:
| 目标 | Pinia Store | 绑定到 |
|------|------------|--------|
| global | useGlobalSettingsStore → settings.script.scripts | 全局 |
| character | useCharacterSettingsStore → settings.scripts | 当前角色 |
| preset | usePresetSettingsStore → settings.scripts | 当前预设 |

**启用逻辑**:
- Global: `settings.script.enabled.global` (boolean)
- Preset: `settings.script.enabled.presets[]` (启用的预设名列表)
- Character: `settings.script.enabled.characters[]` (启用的角色名列表)

只有 `enabled === true` 且目标匹配的脚本才会执行。

### 2.4 Slash 命令系统

JS-Slash-Runner 本身注册了 2 个 slash 命令:

```
/event-emit <eventName> [args...]    — 触发自定义事件
/audio play|pause|list|...           — 控制音频播放
```

**但核心能力是通过 `triggerSlash` API**:
```typescript
TavernHelper.triggerSlash(command: string): Promise<string>
// 调用酒馆内部的 executeSlashCommandsWithOptions()
// 返回 pipe 结果，出错时 throw
```

这意味着 JS-Slash-Runner 的脚本可以调用酒馆已有的任何 slash 命令。

### 2.5 API 清单 (window.TavernHelper ~130 functions)

| 分类 | 函数数 | 功能 |
|------|--------|------|
| **character** | 8 | get/create/delete/replace/update 角色卡, 获取名称/ID列表 |
| **chat_message** | 5 | get/set/create/delete/rotate 聊天消息 |
| **displayed_message** | 3 | 格式化/检索/刷新显示消息 |
| **generate** | 7 | generate, generateRaw, getModelList, getProxyPresetNames, stop |
| **preset** | 13 | get/create/delete/rename/replace/update/load 预设 |
| **persona** | 9 | get/create/delete/replace/update 用户人设 |
| **worldbook** | 13 | get/create/delete/replace/update 世界书 |
| **lorebook** | 6 | CRUD lorebook entries, 获取/设置 settings |
| **lorebook_entry** | 5 | CRUD 单个 entry |
| **variables** | 6 | get/replace/update/insert/delete 脚本变量 |
| **tavern_regex** | 4 | get/replace/update 正则脚本, 格式化 |
| **raw_character** | 4 | RawCharacter class, getCharData, getCharAvatarPath |
| **extension** | 7 | isAdmin, get/set/install/uninstall/reinstall/update extension |
| **import_raw** | 4 | importRawCharacter/Chat/Preset/Worldbook/TavernRegex |
| **inject** | 2 | inject/uninject prompts (自定义 prompt 注入) |
| **audio** | 6 | play/pause/list/replace/append/settings |
| **slash** | 1 | triggerSlash |
| **macro_like** | 1 | registerMacroLike (注册自定义宏) |
| **util** | 5 | substitudeMacros, getLastMessageId, errorCatched, getMessageId |
| **builtin** | 1 | builtin (内置工具集) |
| **global** | 2 | initializeGlobal, waitGlobalInitialized |
| **version** | 3 | getTavernHelperVersion/ExtensionId, getTavernVersion |
| **script** | 1 | getAllEnabledScriptButtons |

---

## 3. Chatbox 集成方案

### 3.1 核心思路

Chatbox 不需要复制酒馆的 Vue + Pinia + SillyTavern API 依赖链。而是采用**三层适配器模式**:

```
Layer 1: 脚本存储 & 管理  (reuse 现有 character store)
Layer 2: 脚本执行沙箱    (iframe + proxy API)
Layer 3: API 适配层       (TavernHelper → Chatbox internal APIs)
```

### 3.2 Layer 1: 脚本存储

```typescript
// 直接兼容 JS-Slash-Runner 的 Script/ScriptFolder 数据格式
// src/renderer/character/script-store.ts

import { z } from 'zod'

export const ScriptSchema = z.object({
  type: z.literal('script'),
  enabled: z.boolean().default(false),
  name: z.string().default(''),
  id: z.string(),
  content: z.string().default(''),      // JS 代码
  info: z.string().default(''),         // 作者备注
  button: z.object({
    enabled: z.boolean().default(true),
    buttons: z.array(z.object({
      name: z.string(),
      visible: z.boolean(),
    })).default([]),
  }).default({}),
  data: z.record(z.unknown()).default({}),
  export_with: z.object({
    data: z.boolean().default(true),
    button: z.boolean().default(true),
  }).default({}),
})

export const ScriptFolderSchema = z.object({
  type: z.literal('folder'),
  enabled: z.boolean().default(false),
  name: z.string().default(''),
  id: z.string(),
  icon: z.string().default('fa-solid fa-folder'),
  color: z.string().default('#888888'),
  scripts: z.array(ScriptSchema).default([]),
})

export const ScriptTreeSchema = z.discriminatedUnion('type', [
  ScriptSchema,
  ScriptFolderSchema,
])

// 存储到 character card 的 extensions.script_trees
// 或独立存储键
```

### 3.3 Layer 2: 脚本执行沙箱

```typescript
// src/renderer/character/script-engine.ts

/**
 * 在隔离的 iframe 中执行 JS 脚本。
 * 
 * 脚本通过以下 proxy 对象访问 Chatbox API:
 *   window.chatbox    — Chatbox 内部 API (角色、消息、生成等)
 *   window.TavernHelper — JS-Slash-Runner 兼容 API (部分实现)
 */
export function createScriptSandbox(scriptContent: string): HTMLIFrameElement {
  const html = buildSandboxHTML(scriptContent)
  const iframe = document.createElement('iframe')
  iframe.sandbox.value = 'allow-scripts'  // 禁止 same-origin, 禁止弹窗
  iframe.srcdoc = html
  return iframe
}

function buildSandboxHTML(code: string): string {
  return `<!DOCTYPE html>
<html>
<head>
<base href="${window.location.origin}"/>
</head>
<body>
<script>
// ── Chatbox API Proxy ──
window.TavernHelper = parent.TavernHelper;  // 或 parent.postMessage bridge
window.chatbox = parent.chatboxAPI;
</script>
<script type="module">
${code}
</script>
</body>
</html>`
}
```

### 3.4 Layer 3: API 适配层 — Chatbox 需要实现的 TavernHelper 子集

优先级分为三级:

#### P0 — 立即实现 (脚本核心依赖)

| API | Chatbox 映射 |
|-----|-------------|
| `getCharacter(id)` | `characterStore.get(id)` |
| `getCurrentCharacterId()` | `session.characterId` |
| `getCurrentCharacterName()` | `session.characterName` |
| `getChatMessages()` | `session.messages` |
| `setChatMessages(msgs)` | `sessionActions.setMessages()` |
| `createChatMessages(msgs)` | `sessionActions.appendMessages()` |
| `deleteChatMessages(idx, count)` | `sessionActions.removeMessages()` |
| `getVariables()` | `scriptStore.getVariables()` |
| `replaceVariables(vars)` | `scriptStore.setVariables()` |
| `updateVariablesWith(vars)` | `scriptStore.mergeVariables()` |
| `substitudeMacros(text)` | `replaceMacros()` (已有) |
| `generate(params)` | `orchestrateGeneration()` (已有) |
| `generateRaw(params)` | 直接调用 LLM API |
| `triggerSlash(cmd)` | Chatbox slash 命令引擎 |
| `getPreset(id)` | `settingsStore` |
| `getWorldbook(id)` | `worldBookStore` |

#### P1 — 按需实现

| API | 说明 |
|-----|------|
| `createCharacter()`, `replaceCharacter()` | 角色卡 CRUD |
| `createWorldbook()`, `replaceWorldbook()` | 世界书 CRUD |
| `createPreset()`, `loadPreset()` | 预设管理 |
| `registerMacroLike()` | 自定义宏注册 |
| `injectPrompts()`, `uninjectPrompts()` | 动态 prompt 注入 |
| `getAllEnabledScriptButtons()` | UI 按钮渲染 |

#### P2 — 后期实现

| API | 说明 |
|-----|------|
| `installExtension()`, `uninstallExtension()` | 扩展管理 (Chatbox 无此体系) |
| `playAudio()`, `pauseAudio()` | 音频播放 |
| `getPersonas()` | Persona 管理 |
| `importRawCharacter()` | 原始角色卡导入 |

### 3.5 脚本触发时机

JS-Slash-Runner 中脚本在以下时机触发:

1. **按钮点击**: `script.button.buttons[].name` → 渲染为 UI 按钮，点击执行
2. **事件监听**: `event:xxx` 自定义事件 (通过 `/event-emit` slash 命令)
3. **自动执行**: 在特定生成阶段 (通过 generate 函数中的钩子)

Chatbox 初期只需支持**按钮点击执行**，其他触发方式后续迭代。

### 3.6 与角色卡/预设的关联

JS-Slash-Runner 的脚本可以绑定到三种目标:
- **global**: 全局脚本，始终执行
- **character**: 绑定到当前角色，角色切换时自动切换
- **preset**: 绑定到当前预设

Chatbox 映射:
- global → 独立存储
- character → `characterCard.extensions.script_trees` (随角色卡导入/导出)
- preset → 每个 preset 定义文件内嵌

---

## 4. 实现计划

### Phase A: 核心脚本引擎 (P0)

```
NEW src/renderer/character/script-store/
  types.ts            — Script, ScriptFolder, ScriptTree Zod schemas
  store.ts            — scriptStore CRUD (独立存储 + character extensions 读写)
  index.ts

NEW src/renderer/character/script-engine/
  sandbox.ts          — createScriptSandbox(), buildSandboxHTML()
  api-proxy.ts        — TavernHelper → Chatbox API 适配 (P0 子集)
  executor.ts         — executeScript(), executeScriptTree()
  index.ts

NEW src/renderer/components/script/
  ScriptButton.tsx    — 渲染脚本按钮 UI
  ScriptOutput.tsx    — 显示脚本 iframe 输出
  ScriptPanel.tsx     — 脚本列表 + 执行管理
```

### Phase B: API 适配扩展 (P1)

```
EXTEND src/renderer/character/script-engine/api-proxy.ts
  — 实现 P1 级 API (triggerSlash, registerMacroLike, generate variants, etc.)
```

### Phase C: 渲染器和工具箱 (P2)

```
NEW src/renderer/character/script-toolbox/
  VariableManager.tsx   — 变量查看/编辑 UI
  ScriptLibrary.tsx     — 脚本库浏览/导入/导出
  ScriptEditor.tsx      — 脚本代码编辑器
```

---

## 5. 关键设计决策

| 决策 | 选择 | 理由 |
|------|------|------|
| 脚本存储格式 | 完全兼容 JS-Slash-Runner JSON | 允许导入/导出酒馆脚本 |
| API 实现策略 | 部分实现 (P0+P1)，不完整复制 | Chatbox 与酒馆内部结构不同，全量实现成本极高 |
| 执行环境 | iframe sandbox (allow-scripts only) | 安全隔离 |
| API 通信 | postMessage bridge | iframe 无法直接访问 parent (sandbox 限制) |
| 脚本编辑器 | 不在 Phase A 实现 | 用户可直接导入酒馆脚本，用外部编辑器编写 |
| 与角色卡关联 | extensions.script_trees | 脚本可随角色卡导入/导出 |

---

## 6. 安全性

| 威胁 | 缓解措施 |
|------|---------|
| XSS (脚本注入) | iframe sandbox (no allow-same-origin) |
| 恶意代码执行 | iframe 隔离 + API proxy 白名单 |
| 数据泄露 | postMessage 只允许已知消息类型 |
| 无限循环 | Worker 超时 + iframe 重载 |
| 网络请求 | sandbox 阻止表单提交和弹窗 |

---

## 7. 与 SillyTavern 原有设计的协作

JS-Slash-Runner 和 世界书/预设系统是**互补关系**:

```
角色卡 (Character Card)
  ├── character_book (WorldBook)     — 世界书数据
  ├── extensions.regex_scripts      — GAL 渲染脚本
  └── extensions.script_trees       — JS-Slash-Runner 脚本 ← 本设计

预设 (Preset)
  ├── prompts                       — Prompt 编排
  └── scripts                       — JS-Slash-Runner 脚本 (perset 级)

生成 Pipeline:
  1. 世界书匹配激活       (World Info)
  2. 预设 prompt 组装     (Presets)
  3. 角色卡 context 构建   (Character Context)
  4. GAL regex_scripts 渲染 (regex_scripts)
  5. JS 脚本执行           (JS-Slash-Runner) ← 本设计
  6. LLM 调用
```

---

## 8. 文件清单

```
Phase A (15 files):
CREATE src/renderer/character/script-store/types.ts
CREATE src/renderer/character/script-store/store.ts
CREATE src/renderer/character/script-store/index.ts
CREATE src/renderer/character/script-engine/sandbox.ts
CREATE src/renderer/character/script-engine/api-proxy.ts
CREATE src/renderer/character/script-engine/api-types.ts      — TavernHelper 类型定义
CREATE src/renderer/character/script-engine/executor.ts
CREATE src/renderer/character/script-engine/index.ts
CREATE src/renderer/components/script/ScriptButton.tsx
CREATE src/renderer/components/script/ScriptOutput.tsx
CREATE src/renderer/components/script/ScriptPanel.tsx
CREATE src/renderer/character/script-store/__tests__/types.test.ts
CREATE src/renderer/character/script-engine/__tests__/sandbox.test.ts
CREATE src/renderer/character/script-engine/__tests__/api-proxy.test.ts
CREATE src/renderer/components/script/__tests__/ScriptButton.test.tsx

MODIFY src/renderer/character/types.ts   — 在 extensions schema 中加 script_trees
MODIFY src/renderer/character/index.ts    — 导出新模块
```

---

## 9. 优先级总结

| 阶段 | 内容 | 工作量 | 依赖 |
|------|------|--------|------|
| **A (P0)** | 脚本引擎 + 按钮执行 + API 核心 | ~15 文件 | 角色卡系统 ✅ |
| **B (P1)** | API 扩展 + 事件触发 + 宏注册 | ~5 文件 | Phase A |
| **C (P2)** | 工具箱 + 编辑器 + 脚本库 | ~12 文件 | Phase B |