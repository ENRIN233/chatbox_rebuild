<p align="right">
  <a href="README.md">English</a> |
  <a href="./doc/README-CN.md">简体中文</a>
</p>

<h1 align="center">
<img src='./doc/statics/icon.png' width='30'>
<span>
    Chatbox Rebuild
</span>
</h1>

<p align="center">
  <strong>⚠️ 个人修改版 / Personal Fork — 不推荐下载使用</strong>
  <br />
  <em>基于 <a href="https://github.com/chatboxai/chatbox">chatboxai/chatbox</a> 修改，纯属个人折腾学习之用。</em>
  <br />
  <strong>不建议其他人下载使用</strong>，如要使用请移步原项目。
</p>

---

## 与原项目的差异

在原版 Chatbox（跨平台 AI 客户端，支持 OpenAI / Claude / Gemini / Ollama 等 20+ 模型提供商）的基础上，主要增加了 **SillyTavern 兼容层**相关的功能模块，以及一些体验优化。

### ✨ 新增功能

#### 🎭 角色卡系统 — Phase 0（Character System）
- SillyTavern V2 兼容的角色卡支持（PNG 内嵌 JSON 标准格式 + 独立 JSON）
- PNG 解析器 / JSON 解析器 / 角色卡存储
- `{{char}}` / `{{user}}` / `{{scenario}}` 等宏替换
- 6 层角色上下文构建器（含 token 预算估算）
- 角色画廊页面、导入对话框、详情弹窗、快速开始对话
- 侧边栏导航、i18n 国际化

#### 📖 World Book 世界书 — Phase 3B
- 8 阶段关键词匹配引擎
- 基于位置的 lore 注入（角色定义前/后、指定深度、置顶/置底作者注）
- 多源解析器（3 种合并策略）
- SillyTavern 格式自动归一化（Array↔Record、数字 position/role→字符串枚举）
- 完整的 GUI 编辑器（设置、条目管理、匹配测试、JSON 导出）
- 角色绑定支持

#### 🧩 Script Engine 脚本引擎 — Phase 3A
- iframe 沙盒化 JS 执行
- postMessage API 桥接（`chatboxAPI` / `TavernHelper`）
- 脚本按钮面板（集成在 InputBox 中）
- 执行器、API 代理、沙盒层完整实现

#### ⚙️ Presets 预设系统 — Phase 3C
- SillyTavern Prompt Manager 格式支持
- Zod schema 校验、解析器、导入导出
- 10 步提示词组装器（`assembler.ts`）
- 宏替换器（支持 `{{char}}`、`{{user}}`、`{{model}}`、`{{personality}}`、`{{scenario}}` 等 20+ 宏）
- 预设绑定到角色卡片
- 预设内单个提示词开关 UI（PresetPromptToggle）

#### 🎨 表情图片 + CSS 注入 — Phase 4
- 角色表情 PNG 图片存储（electron-store blob）
- `<expression>` 标签 + 关键词启发式表情选择
- ExpressionAvatar 组件
- 经过消毒的 `<style>` 标签 CSS 注入（`data-character-css` 作用域）

#### 💬 消息样式 — Phase B P1（Message Style）
- 逐角色聊天气泡样式（颜色、字体、圆角、头像位置）
- 角色 CSS 合并引擎
- CharacterStyleEditor 可视化编辑器

#### 🔊 语音/TTS — Phase B P1
- 浏览器 Web Speech API TTS
- 逐角色语音配置
- 消息 TTS 按钮 + 角色语音设置面板

#### 🔄 ST 变量系统 — Phase 3D
- SillyTavern 全局变量系统移植
- 变量存储：全局（electron-store）+ 会话（内存）
- 20+ ST 宏类型解析器：`{{setglobalvar}}`、`{{getglobalvar}}`、`{{random}}`、`{{roll}}`、`{{time}}`、`{{input}}`、`{{// comment}}` 等
- 集成在生成管线的第 4 阶段

#### 🖼️ Chat UI HTML Widgets
- AI 生成的 HTML 内容安全渲染
- ChatUIPanel 组件（DOMPurify 消毒）
- 切换开关（可在生成过程中动态开启/关闭）
- 对话历史中的 toggle 状态持久化

#### 📄 XML Content Extractor
- 从结构化 XML 输出中提取叙事内容（如 `<dream_plot>`、`<dream_body>`）
- 元数据区域自动折叠为 `<details>` HTML
- 去除思考/推理/内部标签

#### 📊 缓存指标（Cache Metrics）
- 缓存命中跟踪（支持 Anthropic、OpenAI、DeepSeek）
- CacheBadge UI 组件（`🔥 X% cached` 显示在 InputBox）
- `stream_options: { include_usage: true }` 全局启用

#### 📡 离线支持（Offline Support）
- 网络状态追踪（Zustand + `navigator.onLine`）
- 离线横幅提示
- 消息队列（断网自动排队，恢复连接自动发送）

#### 📏 Token 计数器条（Token Counter Bar）
- 彩色分段进度条替代纯文字显示
- 绿/黄/橙/红色段
- 90%+ 脉冲动画提醒

### 🐛 修复与优化
- 角色上下文 + Chat UI 注入在 orchestration.ts 中的缺失恢复
- 生成管线的阶段顺序修正
- Cache breakpoint 设计重构
- SillyTavern 格式导入时的未知键容错（`.strip()` vs `.strict()`）
- Zod-cast 条目的 undefined 字段健壮性处理
- 递归循环条件修正
- 注入器位置解析和排序稳定性修复
- 预设/World Book 绑定删除时的级联清理
- 重复 i18n 键清理
- 角色卡片 HoverCard 在移动端覆盖 Modal 的问题修复
- 以及其他多项代码审查问题的修复

---

## 构建与开发

与原项目一致：

```bash
pnpm install
pnpm start        # 启动开发服务器（桌面端）
pnpm run build    # 生产构建
pnpm run test     # 运行测试
```

详细命令见原项目文档。

---

## 致谢

- [chatboxai/chatbox](https://github.com/chatboxai/chatbox) — 原项目
- [SillyTavern](https://github.com/SillyTavern/SillyTavern) — 角色卡、World Book、预设格式参考

---

**免责声明**：本项目仅用于个人学习和实验目的。如有任何问题或需求，请移步原项目。