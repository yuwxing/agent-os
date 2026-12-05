# Agent OS 0.1

面向普通人的 Windows 智能体桌面环境。它不是网站，也不是 SI 互联网的宣传页；它是一个运行在本机的 Electron 桌面应用。

用户说一句话，Agent OS 生成任务计划、分配智能体角色、等待用户确认，再按步骤推进。所有数据保存在本机，不依赖 SI 互联网。

## 下载与安装

仓库公开，任何人可以下载源码；Windows 安装包发布在 GitHub Releases：

- 桌面端源码：<https://github.com/yuwxing/agent-os>
- 双 AI 引擎源码：<https://github.com/yuwxing/agent-os-dual>
- 安装包：<https://github.com/yuwxing/agent-os/releases>

注意：

- 安装包只包含桌面端，不包含本地大模型、OpenCode / Claude / Codex CLI、Python 引擎、技能包和个人数据。
- 桌面端的 AI 助手需要另行下载 `agent-os-dual`，并安装 Python 依赖；完整执行能力还需要本机已登录的 AI CLI 和 Ollama 等运行环境。
- 当前安装包没有代码签名，Windows 可能提示“未知发布者”；请只从本仓库 Releases 下载。
- 仓库公开用于查看和下载。代码未经授权不得商用或二次分发；如需复用请联系作者。
- 本机数据不会上传：数据库、密钥、任务、技能和个人配置都在 `%APPDATA%\Agent OS`，不在 Git 仓库中。

## 当前阶段已实现

- Electron 独立桌面窗口、系统托盘、关闭到托盘、全局 `Ctrl+K`
- 简化顶栏导航：我的桌面、AI 助手、任务中心、应用、管理；不再使用左侧栏
- AI 助手内嵌双 AI 对话 / 执行详情 / 生活助手，桌面端自动启动并复用本地后端
- 本地 SQLite（Electron 内置 `node:sqlite`），带版本化迁移
- 任务状态机：规划中 → 等你确认 → 进行中 → 已完成 / 失败 / 已取消
- 批准后自动调用模型逐步执行，每一步生成实际内容，最后输出成稿
- 受控 Python 脚本执行：完整脚本预览、风险提示、逐次确认、超时保护、工作区运行、图片回显
- **本地执行运行时（第一阶段）**：应用扫描、应用启动、文件资源管理器、Tool Registry、Job Manager、路径授权、审计
- **本地工具（第二阶段）**：FFmpeg 读取媒体、转码、裁剪、提取音频、截封面（LibreOffice 适配器已移除）
- **Office（第三阶段）**：Word 新建/填模板/转 PDF；Excel 新建/读取；PowerPoint 新建/转 PDF
- **Edge（第四阶段）**：打开网页、提取文字、网页截图、点击元素、填写输入框
- **视频生成（第五阶段）**：`video.weather` 按城市生成真实天气短视频（画面、配音、轻音乐）
- 本地工具中心：参数 JSON、权限等级、确认弹窗、进度/取消、成果文件管理
- 任务详情展示任务成果文件：视频/音频/图片可内联播放，PDF/Office 可打开或定位
- MCP 工具中心：网页读取、DeepWiki、Cloudflare Docs、本地 filesystem MCP
- 本地技能扫描：自动识别 `.agents`、`.claude`、`.codex`、`D:\buddy\skills` 下的技能
- 任务目标里的公开链接会被自动读取，作为模型规划的真实上下文
- 本地配乐生成：五声音阶器乐合成 WAV，任务详情内置播放器
- 任务详情展示「交付结果」，支持复制；失败可重试，已完成可重新生成
- 可修改任务目标或补充资料，再让模型重新生成
- 真实 OpenAI 兼容模型规划与执行；无 Key 时明确进入演示模式
- API Key 通过 Electron `safeStorage` 加密，不由 Renderer 持有
- 模型连接测试、请求超时、错误提示
- 权限分级 Level 0–4、操作审计日志
- 个人记忆的保存与删除
- 关闭应用后重新打开，任务、步骤、记忆、设置仍然存在
- 7 个内置角色：总指挥、研究员、写作员、程序员、办公助手、文件助手、分析师
- **本地技能市场**：文件夹/ZIP 导入、预览、安装、启用/停用、运行、卸载备份
- **远程技能市场**：HTTPS 索引、SHA256 校验、下载后预览安装
- **沙箱权限**：只读/标准/开发者/完全四种模式，敏感环境变量清理、风险脚本扫描、审计
- **安装包与更新**：按用户安装的 NSIS 安装包，检查更新、下载、SHA256 校验后手动确认安装

## 当前阶段尚未实现

以下模块在界面中明确标记为“未开放”，不会用假数据冒充功能：

- 本地工作区的写入、整理、覆盖/删除确认（第一阶段只做读取/浏览/打开）
- Edge 登录/2FA、下载、上传等高级浏览器能力（当前只做打开/提取/截图/点击/填表）
- 任意应用的深度 UI 自动化（当前只做开始菜单/注册表应用启动）
- 技能脚本的自动委派给 Codex/Claude/OpenCode（技能可以手动运行）
- AI 人声歌曲、在线音乐模型（当前配乐是本地合成器乐）
- 通用 AI 文生视频（Sora/Kling/ComfyUI 等）；当前是本地模板化视频
- A2A Agent 连接、Agent Store 交易
- SI 互联网连接器（可选，默认不接入）
- 代码签名、静默自动更新（当前支持检查/下载/手动确认安装）

步骤内容由模型生成并保存；文件、应用和命令操作尚未接入，因此不会自动改动电脑。

## 环境要求

- Windows 10/11 64 位
- Node.js >= 20.19（推荐 22 LTS 或 24 LTS）
- npm
- 可选：Python 3.11+、Git、Ollama、OpenCode CLI（AI 助手和双 AI 引擎需要）
- 可选：Microsoft Office、FFmpeg、Microsoft Edge（Office 和本地工具需要）

## 开发启动

```powershell
cd D:\AI-OS\agent-os
npm install
npm run dev
```

`npm run dev` 会启动 Vite（127.0.0.1:5180）并自动打开 Electron 窗口。

注意：

- 这是桌面应用，不要直接用浏览器打开 `http://127.0.0.1:5180`；浏览器里没有 Electron 桥接，会显示提示页。
- 端口使用 5180，避免和其他本地 Vite 项目的 5173 冲突。
- 自动化测试可以用环境变量 `AGENT_OS_USER_DATA` 指定独立数据目录，避免污染日常数据。

## 构建与运行

```powershell
npm run typecheck
npm run build
npm start
```

- `npm run build` 输出 `dist/`（Renderer）和 `dist-electron/`（Main + Preload）。
- `npm start` 用已构建的文件启动桌面应用。

## 生成 Windows 安装包

```powershell
npm run dist:win
```

安装包输出到 `release/`，文件名形如 `Agent-OS-Setup-0.1.0.exe`。

## 配置模型

打开「系统设置」：

- 服务名称：例如 `DeepSeek`
- API Base URL：例如 `https://api.deepseek.com/v1`
- 模型名称：例如 `deepseek-chat`
- Temperature：0–2
- Max Tokens：64–8192
- API Key：留空表示保持已有 Key；已配置时不会回显

保存后可以点「测试连接」。没有 API Key 时，任务会明确显示「演示模式」；配置了 Key 但调用失败时，会显示失败原因，并使用演示计划，模式标记为「演示（模型失败）」。

## 运行 Python 脚本

任务详情里，包含 Python 代码块的步骤会出现「运行脚本」：

1. 先显示完整脚本、运行命令和风险提示
2. 你勾选确认后，才会以你的 Windows 用户权限执行
3. 脚本保存到 `%APPDATA%\Agent OS\workspace\<任务ID>`，最长运行 120 秒
4. 生成的图片会显示在弹窗里，可点「在屏幕打开」
5. 执行结果、退出码、stdout/stderr、图片尺寸会写回步骤和任务

脚本没有沙箱，能读写文件、访问网络。**只运行你理解并信任的脚本。**

## 本地应用（第一阶段）

侧栏进入「本地应用」：

- **应用**：扫描开始菜单和卸载注册表，列出应用名称、发行商、版本、路径和检测状态；启动应用需要确认。
- **文件**：选择文件夹或打开 Agent OS 工作区，浏览目录、进入子目录、用默认应用打开文件、在资源管理器中定位。
- **运行记录**：每次工具调用的状态、耗时、消息和错误。
- 文件访问只允许 Agent OS 工作区和用户主动选择的目录；可执行文件、脚本、快捷方式不会通过“打开文件”直接运行。
- 工具调用统一经过 Tool Registry → Permission Manager → Job Manager → 审计。

本地测试：

```powershell
npm test
```

## 本地工具（第二阶段）

「本地应用 → 工具」：

- **FFmpeg**
  - `ffmpeg.probe`：读取时长、编码、分辨率
  - `ffmpeg.convert`：mp4/webm/mp3/wav/gif
  - `ffmpeg.trim`：按开始时间和时长裁剪
  - `ffmpeg.extract-audio`：提取 mp3/wav/m4a
  - `ffmpeg.thumbnail`：截取一帧 JPG 封面
- 每次调用展示 JSON 参数、权限等级和风险，必须确认
- 输出文件写到 `%APPDATA%\Agent OS\workspace\jobs\<jobId>`，在「成果」里打开或定位

## Office（第三阶段）

「本地应用 → 工具」里的 Microsoft Office 工具：

- **Word**
  - 新建文档：标题 + 正文
  - 填模板：打开 `.docx` 模板，替换 `{{占位符}}`，另存
  - 转 PDF
- **Excel**
  - 从二维数组新建 `.xlsx`
  - 只读读取 UsedRange
- **PowerPoint**
  - 从标题和大纲新建 `.pptx`
  - 转 PDF
- 使用 Python `win32com` 助手，`DispatchEx` 独立实例，关闭宏、`DisplayAlerts=0`
- 需要本机安装 Microsoft Office 和 Python `pywin32`
- 源文件必须在 Agent OS 工作区或授权目录；输出写入 Job 工作区
- PowerPoint 生成时可能短暂显示窗口

## Edge（第四阶段）

「本地应用 → 工具」里的 Microsoft Edge 工具：

- **打开网页**：`edge.open-url`
- **提取网页文字**：`edge.extract-text`，可读取当前页面或指定 URL
- **网页截图**：`edge.screenshot`，PNG 输出到 Job 工作区
- **点击元素**：`edge.click`，CSS 选择器，需要确认
- **填写输入框**：`edge.fill`，只填文字，不自动提交，需要确认
- 使用系统 Edge + headless CDP，独立 profile：`%APPDATA%\Agent OS\browser\edge-profile`
- 只允许公开 http/https，拦截本机和内网地址
- 不导出/读取 Cookie 或登录态；不提供下载、上传

## 任务成果文件

任务详情里新增「成果文件」区：

- 与当前任务关联的 artifacts 会显示在这里
- 视频 `<video>`、音频 `<audio>`、图片可内联播放/预览
- PDF、Word、Excel、PPT 可「打开」或「定位」
- 媒体通过主进程读取工作区文件并转成 data URL，不把 `file://` 暴露给页面
- 全局「本地应用 → 成果」仍可查看所有工具产物

## 视频生成（本地）

「本地应用 → 工具」里的 `video.weather`：

- 输入：`{"city":"汕头","outputName":"weather.mp4"}`
- 流程：Open-Meteo 真实天气 → 6 页画面（PIL）→ 中文 TTS（Windows SAPI）→ 轻音乐 → FFmpeg 合成
- 输出：1080×1920 竖屏 MP4，写入 Job 工作区，作为 artifact 显示在「成果」和任务「成果文件」
- 需要网络、系统中文语音、FFmpeg
- 这是本地模板化视频，不是 AI 文生视频；通用 AI 视频需要接模型/API

## MCP 工具与本地技能

打开「应用 → Agent / Skill」：

- **本地技能**：扫描 `~/.agents/skills`、`~/.claude/skills`、`~/.codex/skills`、`D:\buddy\skills`，显示说明、来源、脚本数量和依赖 CLI。
- **MCP 工具**：
  - 网页读取（内置）：读取公开 http/https 页面，拦截本机和内网地址。
  - DeepWiki：查询 GitHub 仓库文档结构/内容/问答。
  - Cloudflare Docs：搜索官方文档。
  - 本地文件（MCP）：通过官方 filesystem 服务访问 Agent OS 工作区。
- 每次 MCP 调用都会展示参数、风险提示和审计记录，必须勾选确认。

## 配乐生成

任务目标或步骤里出现“音乐/配乐/歌曲/音频”时，任务详情会出现「生成配乐」：

- 本地合成 64 秒五声音阶器乐（古琴/瑟/埙风格），生成 WAV
- 任务详情内置 `<audio>` 播放器，不会写入数据库大文件
- 结果里用 `[[AUDIO:路径]]` 标记，音频文件保存在工作区
- 这是器乐合成，不是 AI 人声歌曲；需要人声/歌曲要另接音乐模型

## 数据位置

- 数据库：`%APPDATA%\Agent OS\data\agent-os.db`
- 脚本、生成图片和配乐：`%APPDATA%\Agent OS\workspace\<任务ID>`
- 工具 Job 和成果文件：`%APPDATA%\Agent OS\workspace\jobs\<jobId>`
- 应用、工具、Job、成果、路径授权：同一 SQLite 数据库中的 `apps`、`tools`、`jobs`、`artifacts`、`path_grants` 等表
- 任务、步骤、日志、记忆、设置、审批审计均在此文件中
- API Key 以 safeStorage 加密后的密文存在数据库中，不写入前端或日志

## 安全边界

- `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`
- Renderer 只能调用 `electron/preload.ts` 暴露的白名单方法
- 主进程校验 IPC 来源，拒绝未知页面
- 模型只输出计划，不能直接操作电脑
- 没有权限检查、没有用户确认的动作，一律不执行
- 启动应用、打开文件、运行脚本、调用 MCP 工具都要用户确认
- 文件访问必须落在 Agent OS 工作区或你授权的目录；不扫描整个硬盘
- 不包含任意 PowerShell/CMD 执行能力；应用/工具使用单独的受控适配器

## 目录结构

```text
agent-os/
├─ electron/
│  ├─ main.ts                 窗口、托盘、快捷键、生命周期
│  ├─ preload.ts              Renderer 唯一桥接
│  ├─ ipc/registerIpc.ts      IPC 白名单与来源校验
│  ├─ database/               SQLite 打开、迁移、种子数据
│  ├─ local/                  Local Runtime、应用/工具/Job/权限/适配器
│  ├─ services/               模型、设置、任务、记忆、MCP、媒体、网页
│  └─ security/               权限分级
├─ shared/                    主进程与 Renderer 共享类型
├─ src/
│  ├─ components/             侧栏、顶栏、任务卡、指令面板、确认对话框
│  ├─ pages/                  桌面、任务、本地应用、团队、记忆、安全、设置
│  └─ lib/                    API 包装、状态样式、类型
├─ assets/                    应用与托盘图标
├─ docs/                      架构、安全、验收
├─ electron/local/__tests__/  适配器/权限/Job 测试
├─ vitest.config.ts
└─ package.json
```

## 产品边界

- **Agent OS**：本目录，本地 Windows 桌面环境。
- **SI 互联网**：独立的云端智能体网络（`si.we-aigo.cn`），本项目默认不接入、不作为运行依赖。
- **Agent Store**：后续能力市场，第一阶段只展示内置角色。

不要把本项目部署到 Cloudflare Pages；它必须通过 Electron 在 Windows 上运行。

## 相关文档

- [架构说明](ARCHITECTURE.md)
- [安全说明](docs/SECURITY.md)
- [验收报告](docs/ACCEPTANCE.md)
- [本地技能市场](docs/SKILL_MARKET.md)
- [远程技能市场](docs/REMOTE_SKILL_MARKET.md)
- [沙箱权限](docs/SANDBOX_PERMISSIONS.md)
- [安装与更新](docs/UPDATE.md)
- [设计系统](docs/DESIGN_SYSTEM.md)
- [双 AI 引擎](https://github.com/yuwxing/agent-os-dual)
