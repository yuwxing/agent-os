# Agent OS 架构说明（0.1 第一阶段）

## 一句话

Agent OS 是一个运行在 Windows 上的 Electron 桌面应用：用户说目标，主进程调用模型生成计划，Renderer 展示任务与审批，数据写入本地 SQLite，所有高风险能力留给后续受控工具层。

## 分层

```text
┌──────────────────────────────────────────────┐
│ Agent Desktop（React Renderer）               │
│ 桌面 / 任务中心 / 团队 / 记忆 / 安全 / 设置     │
└───────────────────┬──────────────────────────┘
                    │ window.agentOS（preload 白名单）
┌───────────────────▼──────────────────────────┐
│ Electron Main Process                         │
│ ├─ IPC 来源校验与参数校验                      │
│ ├─ 任务状态机（规划、审批、取消、步骤）          │
│ ├─ 模型适配层（OpenAI 兼容 + 超时 + 校验）      │
│ ├─ safeStorage（API Key 加密）                 │
│ ├─ 权限分级 Level 0–4                          │
│ ├─ 受控工具层（Python 脚本执行 + 图片回显）     │
│ ├─ 审计日志                                    │
│ └─ SQLite（node:sqlite，版本化迁移）            │
└───────────────────┬──────────────────────────┘
                    │ 可选接入（第一阶段不接）
┌───────────────────▼──────────────────────────┐
│ SI 互联网（独立云端服务，非运行依赖）           │
└──────────────────────────────────────────────┘
```

## 任务流程

```text
用户输入目标
  → 主进程创建任务（planning）
  → 配置了 API Key？调用模型规划；否则使用演示计划
  → 写入 task_steps（awaiting_approval）
  → 用户批准（running）
  → 用户逐步确认完成（completed）
```

如果配置了 Key 但模型调用失败：

- 任务标记为 `demo_fallback`
- 显示真实错误信息
- 使用演示计划，不声称真实执行

## 工具层：受控脚本执行

模型生成的 Python 代码块不会自动运行。流程是：

```text
步骤结果里的 Python 代码块
  → 用户点击「运行脚本」
  → 弹窗展示完整脚本 + 风险提示
  → 用户勾选确认并批准
  → 主进程写入工作区并执行（120 秒超时）
  → 扫描新生成的图片，检查尺寸/非空白
  → 图片以 data URL 回显，可「在屏幕打开」
  → 执行结果写回步骤和任务，并记录审计
```

工具入口：`tools:run-python`、`tools:open-image`。脚本以当前 Windows 用户权限运行，没有系统沙箱；因此必须逐次人工批准。

## 本地执行运行时（第一阶段）

```text
LocalRuntime
  ├─ ApplicationRegistry   开始菜单/注册表扫描，应用路径与版本
  ├─ AdapterRegistry       appId → adapter
  ├─ ToolRegistry          toolId → manifest，统一执行
  ├─ PermissionManager     审批与工具校验
  ├─ JobManager            Job 状态、进度、取消、失败
  ├─ ResultManager 规划中  成果文件与交付
  └─ PathPolicy            工作区 + 用户授权目录
```

第一阶段适配器：

- `ExplorerAdapter`：查看文件夹、打开文件夹、在资源管理器中定位、打开安全类型文件。
- `SystemAdapter`：启动已检测到的应用。

第二阶段适配器：

- `LibreOfficeAdapter`：转 PDF、表格转 CSV；直接调用 `soffice`，不注入隔离 profile。
- `FFmpegAdapter`：probe、转码、裁剪、提取音频、截封面；输出到 Job 工作区。
- `ProcessRunner`：统一进程启动、超时、进程树终止、stdout/stderr、取消信号。
- 工具结果中的 artifacts 写入 `artifacts` 表，「成果」页可打开/定位。

第三阶段适配器：

- `OfficeAdapter`：Word 新建/填模板/转 PDF；Excel 新建/读取；PowerPoint 新建/转 PDF。
- 通过 Python `win32com` 助手调用 Office COM；`DispatchEx` 独立实例、`DisplayAlerts=0`、`AutomationSecurity=3`（关闭宏）。
- 输入文件走 PathPolicy，输出写 Job 工作区；结果作为 artifacts 入库。

第五阶段适配器与结果层：

- `VideoAdapter`：`video.weather`，按城市生成天气短视频；Python 渲染脚本（天气/画面/TTS/音乐/FFmpeg）以 `?raw` 打包。
- `ResultManager`：Bootstrap 返回 artifacts；任务详情按 task_id 显示「成果文件」，视频/音频/图片通过 `media:read` 内联播放。
- 任务成果与全局「成果」共用 artifacts 表。

第四阶段适配器：

- `EdgeAdapter`：打开网页、提取文字、截图、点击、填写；工具级权限与审批。
- `EdgeCdpSession`：启动系统 Edge（`--headless=new`）、独立 profile、CDP WebSocket；`Page.navigate`、`Runtime.evaluate`、`Page.captureScreenshot`。
- 只允许公开 http/https；不读取/导出 Cookie 或登录态；不提供下载/上传。
- 截图作为 artifact 入库；浏览器会话懒启动，应用退出时关闭。

工具调用链：`ToolRegistry → PermissionManager → JobManager → Adapter → Audit`。UI 只拿 manifest 和结果，不拼命令、不写适配器逻辑。

目录授权：Agent OS 工作区默认可读；用户选择的文件夹写入 `path_grants`（第一阶段只读）。应用启动和打开文件需要用户确认。

后续阶段说明：LibreOffice 适配器将直接调用已安装的 `soffice`，**不采用隔离 profile 方案**。

## 任务成果（Result Manager）

- Bootstrap 同时返回最近 200 个 artifacts。
- 任务详情按 `task_id` 过滤 artifacts，显示「成果文件」。
- 视频/音频/图片通过 `media:read` 读取工作区文件并转 data URL，在任务详情内联播放；不暴露 `file://`。
- PDF/Office 通过 `explorer.open-file` 打开或 `explorer.reveal` 定位。
- 全局「成果」页继续展示所有工具产物。

## MCP 与本地技能

- `mcpService` 用 `@modelcontextprotocol/sdk` 连接：
  - 内置 `web`：读取公开网页，带 SSRF 防护。
  - 远程 `deepwiki`、`cloudflare-docs`：Streamable HTTP，无 Key。
  - 本地 `filesystem`：stdio 启动官方 MCP 服务，目录限定在工作区。
- 连接缓存、工具列表、60 秒调用超时、结果截断、逐次审批和审计。
- `skillService` 只读取本地 `SKILL.md` 和脚本数量，不自动执行技能；后续通过脚本执行器或委派给本地 Agent 运行。

## 网页读取与配乐

- 任务目标含公开链接时，规划前会读取最多 2 个页面，把正文追加到目标上下文，并记录审计。
- 配乐由本地合成器生成 64 秒 WAV（五声音阶、古琴/瑟/埙风格），写入任务工作区；任务结果用 `[[AUDIO:路径]]` 标记，Renderer 读取后显示播放器。
- 这是本地器乐合成，不依赖在线音乐 API；AI 人声歌曲需要后续接入音乐模型。

## IPC 通道

| 通道 | 作用 |
| --- | --- |
| `agent-os:bootstrap` | 一次性读取任务、设置、记忆、角色、权限、审计 |
| `settings:save` | 校验并保存模型设置；API Key 走 safeStorage |
| `settings:test` | 测试模型连接 |
| `tasks:create` | 创建任务并规划 |
| `tasks:approve` | 批准计划，进入进行中 |
| `tasks:complete-step` | 人工确认一个步骤完成 |
| `tasks:cancel` | 取消任务 |
| `tasks:replan` | 重新生成计划 |
| `memory:add` / `memory:delete` | 个人记忆 |
| `tools:run-python` | 用户批准后运行工作区内的 Python 脚本 |
| `tools:open-image` | 打开工作区内生成的图片 |
| `skills:list` / `skills:open` | 扫描本地技能、打开技能目录 |
| `mcp:servers` / `mcp:connect` / `mcp:tools` | MCP 服务与工具列表 |
| `mcp:call` | 用户批准后调用 MCP 工具 |
| `music:generate` / `music:read` | 生成配乐、读取工作区音频 |
| `media:read` | 读取工作区内的视频/音频/图片，返回 data URL |
| `local:apps` / `local:workspace` | 扫描本地应用、返回工作区路径 |
| `local:launch-app` | 用户确认后启动应用 |
| `local:tools` / `local:run-tool` | 本地工具列表与执行 |
| `local:jobs` | 运行记录 |
| `local:artifacts` | 工具生成的成果文件列表 |
| `local:pick-folder` / `local:list-folder` | 选择并浏览授权文件夹 |
| `local:open-folder` / `local:reveal` / `local:open-file` | 文件资源管理器操作 |

Renderer 不能直接访问 Node、文件系统或任意 IPC 通道。

## 数据库表

`schema_migrations`、`settings`、`model_providers`、`agents`、`tasks`、`task_steps`、`task_logs`、`memories`、`audit_logs`、`workspaces`、`tool_registry`。

迁移按版本号执行，当前版本为 1。

## 安全设计

- `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`
- Preload 只暴露固定方法
- 主进程验证 IPC 来源：`file://` 或本机 `127.0.0.1/localhost`
- API Key 只在主进程解密，Renderer 只拿到 `hasApiKey`
- 模型输出作为不可信输入：提取 JSON、校验标题/步骤数量/角色、限制长度
- Python 脚本执行属于 Level 4：必须展示完整脚本、用户勾选确认、逐次审计；超时自动终止
- 脚本无沙箱，以用户权限运行；文件、Windows 应用等专用工具仍待后续阶段接入

## 与 SI 互联网、Agent Store 的边界

- Agent OS 断网、无 SI 账号也能完整使用核心功能。
- SI 互联网负责智能体身份、发现、跨设备协作，是可选外部服务。
- Agent Store 负责能力安装与更新，第一阶段只展示内置角色。
- 不把 SI 网站代码、Cloudflare 配置或 Pages 部署混入本项目。
