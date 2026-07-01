# SillyTavern Full Compatibility Design — Chatbox

**Status:** Design Document (Research Complete)
**Date:** 2026-06-30
**Depends on:** Phase 0 (Character cards) — ✅ COMPLETE, Phase 1 (GAL rendering) — ✅ COMPLETE

---

## 1. 研究结论总览

### SillyTavern 前端渲染体系包含以下子系统

| # | 子系统 | SillyTavern 名 | 已实现状态 | 优先级 |
|---|--------|---------------|-----------|--------|
| 1 | 角色卡系统 | Character Card (V2 spec) | ✅ Phase 0 完成 | P0 |
| 2 | GAL消息渲染 | regex_scripts + Visual Novel markup | ✅ Phase 1 完成 | P0 |
| 3 | Chat UI 分段 | Chat UI widgets | ✅ 已实现 `splitChatUI` + `ChatUIPanel` | P0 |
| 4 | 世界书/世界信息 | World Info (Lorebook) | ❌ 未实现 | P1 |
| 5 | 预设/提示词编排 | Presets / Advanced Formatting / Prompt Manager | ❌ 未实现 | P1 |
| 6 | 主题/皮肤/美化 | UI Customization / Themes / Custom CSS | ❌ 未实现 | P2 |
| 7 | 扩展/插件 | Extensions (TTS, SD, WebSearch, etc.) | ❌ 未实现 | P3 |

---

## 2. 世界书 (World Info / Lorebook) — P1

### 2.1 酒馆世界书架构

世界书 = 动态触发词典，根据关键词匹配，将预设文本插入 LLM prompt 的指定位置。

```
【数据模型】
worldBook = {
  entries: [WorldEntry],
  settings: GlobalSettings
}

WorldEntry {
  // === 触发器 ===
  id: string
  keys: string[]                     // 主关键词 (逗号分隔 OR 正则)
  secondaryKeys: string[]            // 可选副关键词
  selectiveLogic: AND_ANY|AND_ALL|NOT_ANY|NOT_ALL
  activationStrategy: constant | keyword | vectorized
  caseSensitive: boolean
  matchWholeWords: boolean           // 默认true
  
  // === 内容 ===
  content: string                    // 插入的文本
  title: string                      // 备注名
  enabled: boolean
  
  // === 位置 ===
  order: number                      // 插入排序 (越大越靠后)
  position: before_char_defs | after_char_defs | before_examples 
           | after_examples | top_an | bottom_an | at_depth | outlet
  depth: number                      // at_depth 模式下的消息深度 (0=底部)
  role: system | user | assistant    // at_depth 模式的子角色
  
  // === 出站 ===
  outletName: string                 // outlet 分组名, 用 {{outlet::Name}} 引用
  
  // === 概率 ===
  probability: number                // 0-100, 触发概率
  inclusionGroup: string             // 互斥组标签 (同组只有一个入选)
  groupWeight: number                // 组内权重 (默认100)
  prioritizeInclusion: boolean       // 按order值(最高)而不是随机选择
  useGroupScoring: boolean           // 按匹配关键词数量决定胜者
  
  // === 自动化 ===
  automationId: string               // 关联 STscript Quick Reply
  
  // === 过滤器 ===
  characterFilter: {                 // 角色名/标签过滤
    mode: include | exclude
    names: string[]
    tags: string[]
  }
  triggerTypes: string[]             // "normal"|"continue"|"impersonate"|"swipe"|"regenerate"|"quiet"
  
  // === 额外匹配源 ===
  extraSources: {
    characterDescription: boolean
    characterPersonality: boolean
    scenario: boolean
    personaDescription: boolean
    characterNote: boolean
    creatorNotes: boolean
  }
  
  // === 递归 ===
  nonRecursable: boolean
  preventRecursion: boolean
  delayUntilRecursion: boolean
  recursionLevel: number
  
  // === 时间效应 ===
  sticky: number                     // 激活后持续N条消息
  cooldown: number                   // 激活后冷却N条消息
  delay: number                      // 聊天至少需要N条消息才触发
  
  // === 覆盖 ===
  scanDepthOverride: number | null
  
  // === 向量化 ===
  // vectorized 状态使用 embedding 相似度替代关键词匹配
}


GlobalSettings {
  scanDepth: number                  // 默认扫描多少条历史消息
  includeNames: boolean              // 消息是否前缀角色名
  contextPercent: number             // 世界书占上下文比例%
  budget: number                     // 世界书 token 预算
  minActivations: number             // 最小激活数 (互斥于 maxRecursionSteps)
  maxDepth: number                   // minActivations 模式的最大扫描深度
  maxRecursionSteps: number          // 最大递归步数 (0=无限)
  caseSensitiveKeys: boolean
  matchWholeWords: boolean
  alertOnOverflow: boolean
  insertionStrategy: sorted_evenly | character_lore_first | global_lore_first
  vectorStorageEnabled: boolean
  vectorMaxEntries: number
  vectorQueryMessages: number
}
```

### 2.2 上下文来源绑定

```
Chat Lore → Persona Lore → Character Lore / Global Lore (按策略混合)
```

- **Character Lore**: 每个角色可绑定一个主要的世界书文件 (通过角色管理界面的地球按钮)。角色卡导出时会嵌入到 V2 JSON 的 `character_book` 字段中。
- **Persona Lorebook**: 绑定在 Persona 上，该 persona 激活时生效
- **Chat Lore**: 单个对话独有，仅在特定对话中激活

### 2.3 完整激活算法 (11阶段)

```
Phase 1: 源收集 — Chat Lore → Persona Lore → Character Lore → Global WI
Phase 2: 扫描缓冲构造 — 最近 N 条消息 + 前缀名 + 额外匹配源
Phase 3: 关键词初次匹配 — constant永远匹配, keyword检查主键, 可选过滤器
Phase 4: 概率门 — 按 probability 随机过滤
Phase 5: 包含组解析 — 组内竞争, 只留胜者
Phase 6: 预算执行 — constant优先, 按 order 排序, 直到 token 预算耗尽
Phase 7: 时间效应 — 标记 sticky/cooldown/delay
Phase 8: 递归扫描 — 已激活条目的 content 可触发其他条目 (受 maxRecursionSteps 限制)
Phase 9: 注入 — 每个 entry 的 content 插入到其指定 position
Phase 10: 自动化执行 — 执行关联的 STscript Quick Reply (每个 automationId 只执行一次)
Phase 11: 溢出检查 — 若 alertOnOverflow 且预算超限, 弹警告
```

### 2.4 Chatbox 适配方案

**核心思路**: 世界书作为独立的 `.json` 文件 (与酒馆格式完全兼容), 可在角色卡导入时自动导入, 也可单独导入。

**需要新建的文件:**
```
CREATE src/renderer/character/world-book/
  types.ts            — WorldEntry, WorldBook Zod schemas (兼容酒馆JSON)
  parser.ts           — parseWorldBookJSON(file): WorldBook
  matcher.ts          — matchWorldEntries(entries, messages, settings): ActivatedEntry[]
  injector.ts         — injectWorldInfo(messages, activatedEntries): Message[]
  store.ts            — worldBookStore CRUD (独立存储, 可通过 id 绑定到角色)
  index.ts            — barrel export
  __tests__/
    types.test.ts
    parser.test.ts
    matcher.test.ts
    injector.test.ts
    store.test.ts

MODIFY src/renderer/character/types.ts     — CharacterCard 上加 character_book?: WorldBook
MODIFY src/renderer/stores/session/orchestration.ts — 在 context 构建 pipeline 中插入世界书匹配+注入阶段
MODIFY src/renderer/character/context-builder.ts    — buildCharacterContext 中激活 Layer 2/4 预留位
```

### 2.5 酒馆世界书 JSON 文件格式

```json
{
  "entries": {
    "entry-uuid-1": {
      "id": "entry-uuid-1",
      "keys": ["keyword1", "keyword2"],
      "content": "Lore content inserted when triggered.",
      "enabled": true,
      "insertion_order": 100,
      "position": "after_char_defs",
      "caseSensitive": false,
      "matchWholeWords": true,
      "secondary_keys": [],
      "selective_logic": 0,
      "constant": false,
      "vectorized": false,
      "probability": 100,
      "useGroupScoring": false,
      "group": "",
      "groupWeight": 100,
      "getGroupScoring": false,
      "delay_until_recursion": false,
      "non_recursable": false,
      "prevent_recursion": false,
      "depth": 4,
      "role": "system",
      "sticky": 0,
      "cooldown": 0,
      "delay": 0,
      "comment": "",
      "automation_id": "",
      "character_filter": "",
      "character_exclude_filter": "",
      "scan_depth": null
    }
  }
}
```

**注意**: 实际 JSON 格式是 `{ entries: { "id": {...} } }` (对象, 非数组)。

---

## 3. 预设/提示词编排 (Presets) — P1

### 3.1 酒馆预设体系

```
Prompt Manager (Chat Completion API)
  ├── Main Prompt              — 系统主指令
  ├── Auxiliary Prompt         — 辅助指令
  ├── Post-History Instructions — 尾巴指令 (最高优先级)
  ├── Custom Prompts           — 用户自定义插入的 prompt
  │   ├── Name (内部引用)
  │   ├── Role (System/Assistant/User)
  │   ├── Triggers (normal/continue/impersonate/swipe/regenerate/quiet)
  │   ├── Position (Relative | In-Chat at depth N)
  │   └── Content (支持 {{macro}} 替换)
  ├── Format Templates         — {0}=World Info, {{scenario}}, {{personality}}
  ├── Group Nudge              — 群聊强制某角色回复
  ├── New Chat Marker          — 标记新对话开始
  ├── Continue Nudge           — 继续生成指令
  └── Stopping Strings         — JSON 数组, 切割输出

Advanced Formatting (Text Completion API)  — 类似但非 Chat Completion 专用
```

### 3.2 Prompt 模板变量系统

```
{{char}}        → 角色名
{{user}}        → 用户名
{{persona}}     → 角色设定描述
{{scenario}}    → 场景
{{personality}} → 性格
{{original}}    → 保留全局 PHI 的占位符 (在 per-character override 中)
{{model}}       → 当前模型名
{{wi_before}}   → position=before_char 的世界书内容
{{wi_after}}    → position=after_char 的世界书内容
{{outlet::Name}} → 具名 outlet 的所有条目内容 (按 order 排序，换行分隔)
{{memory}}      → 记忆/摘要
{{mesExamples}} → 对话示例
{{chatHistory}} → 聊天历史
```

### 3.3 最终 Prompt 组装顺序

```
1. System Role — Main Prompt ({{char}}, {{user}} 宏展开)
2. World Info (before_char_defs)
3. Character definitions (description + personality + scenario)
4. World Info (after_char_defs)
5. Persona definitions
6. World Info (at_depth 位置)
7. Data Bank / Memory / Summaries
8. Example Messages
9. Chat History (with injected prompts at depth)
10. User current message
11. Continue Nudge / Group Nudge
12. Post-History Instructions (highest priority, can override main prompt)
```

### 3.4 Chatbox 适配方案

**核心思路**: 不复制酒馆复杂的 GUI 预设编辑器, 而是导入酒馆预设文件并转换为 chatbox 的系统提示词架构。

```
CREATE src/renderer/character/presets/
  types.ts          — PresetData, PromptItem Zod schemas
  parser.ts         — parseSillyTavernPreset(file): PresetData
  assembler.ts      — assemblePrompt(preset, context): Message[] (输出 LLM-ready messages)
  store.ts          — presetStore (独立存储)
  index.ts

MODIFY src/renderer/stores/session/orchestration.ts — 使用预设而非硬编码的 context 构建
```

**策略**: 第一阶段支持预设文件的导入和转换, 不对预设进行 GUI 编辑。用户可以:
1. 导入酒馆预设文件 (`.json`)
2. 绑定预设到角色或会话 (默认预设 vs 角色专属预设)
3. 预设中的变量 (`{{char}}`, `{{user}}` 等) 在运行时自动替换

---

## 4. 主题/皮肤/美化 — P2

### 4.1 酒馆主题系统

- **Theme colors**: 调色板, 通过 UI 自定义颜色设置
- **Background images**: 聊天背景图
- **Custom CSS**: 全局自定义 CSS 注入
- **Message styling**: 通过 CSS class 控制消息气泡样式
- **No formal theme file format** — 酒馆的主题是分散的 UI 设置 + CSS 注入

### 4.2 Chatbox 适配方案

Chatbox 已有 Mantine 主题系统 + `themeStore`。酒馆主题兼容的核心是:

```
CREATE src/renderer/character/theming/
  css-injector.ts   — 安全注入自定义 CSS (DOMPurify for CSS, scoped to chat area)

策略:
- Custom CSS: 通过 DOMPurify + scoped CSS injection 实现
- 主题颜色: 映射到现有 Mantine theme system
- 背景图: 已有 `session.backgroundImage` 字段
```

---

## 5. Chat UI 分段 (Widgets) — 已实现 ✅

`splitChatUI` → 将 AI 回复分成 `[before, chat-ui-html, after]` 三段:
- `ChatUIPanel` 组件安全渲染中间段 (sanitized HTML, shadow-DOM隔离)
- 前段和后段按普通 Markdown 渲染
- 已在 `Message.tsx` 和 `orchestration.ts` 中集成

---

## 6. GAL 消息渲染 (regex_scripts) — 已实现 ✅

```
Pipeline: Raw AI text
  → ① getMergedScripts(card)        — 内置规则 + card regex_scripts
  → ② applyRegexScripts(text, ...)   — 顺序执行正则替换
  → ③ resolveInternalMarkers()      — 内部标记 → 最终 HTML
  → ④ DOMPurify.sanitize()          — XSS 防护
  → ⑤ dangerouslySetInnerHTML       — 渲染
  → ⑥ useEffect 事件委托            — CG 展开、弹幕暂停等交互
```

---

## 7. 实现优先级与路线图

### Phase 0: 角色卡基础 (✅ 已完成)
- 角色卡解析 (PNG/JSON, V1/V2)
- CharacterStore CRUD
- 6层 context builder
- 会话集成

### Phase 1: GAL渲染 (✅ 已完成)
- regex_scripts 引擎
- GALRenderer + StatusBar + SceneTag + CGRef + DanmakuBox
- Message.tsx 集成

### Phase 2: Chat UI 分段 (✅ 已完成)
- splitChatUI + ChatUIPanel
- 安全 HTML 隔离渲染

### Phase 3: 世界书 (P1 — 本设计)
- 兼容酒馆 JSON 格式的世界书
- 关键词匹配 + 位置注入引擎
- 整合到 context 构建 pipeline

### Phase 4: 预设导入 (P1)
- 酒馆预设文件解析
- 变量替换引擎 ({{char}}, {{user}}, {{outlet::Name}} 等)
- Prompt 组装器

### Phase 5: 主题/CSS (P2)
- 安全 CSS 注入
- 背景图管理

---

## 8. 关键技术约束

| 约束 | 说明 |
|------|------|
| **向量化匹配** | 需要 embedding 模型, Chatbox 现有 libSQL 向量存储 (Knowledge Base) 可复用 |
| **递归扫描** | 性能敏感, 需要用 token 预算 + maxSteps 双限 |
| **STscript** | 酒馆自己的脚本引擎, Chatbox 不实现, automationId 字段存但忽略 |
| **Expression Images** | 角色表情图 (sprites), 需要 image storage + display, P3 |
| **所有字段兼容** | 酒馆 JSON 中的全部字段都应被解析和存储, 即使在 Chatbox 中不激活 |
| **No GUI editor** | Phase 3-4 不做世界书/预设的可视化编辑器, 仅导入+使用 |

---

## 9. 数据模型扩展

### CharacterCard 扩展字段 (types.ts)

```typescript
export const CharacterCardSchema = z.object({
  // ... 现有字段 ...
  
  // ── 世界书 ──
  character_book: WorldBookSchema.optional(),
  
  // ── 扩展字段 (SilkyTavern extensions) ──
  // 已有: extensions: z.record(z.unknown()).default({})
  // 扩展中常用字段:
  //   extensions.regex_scripts → 已解析 ✅
  //   extensions.expressions  → 表情图 (P3)
  //   extensions.world_book    → 备用世界书入口
})
```

---

## 10. 下一步行动

1. **Phase 3 实现计划** — 世界书的 types, parser, matcher, injector, store
2. **Phase 4 实现计划** — 预设的 types, parser, assembler, store
3. **与用户确认优先级** — P3 (扩展) vs P2 (主题) 先做哪个