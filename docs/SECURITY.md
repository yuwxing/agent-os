# 安全与权限说明

## 权限分级

| Level | 能力 | 是否需要确认 |
| --- | --- | --- |
| 0 | 读取公开信息、模型返回内容 | 否 |
| 1 | 读取用户明确选择的文件/目录 | 否 |
| 2 | 生成新文件 | 每次确认 |
| 3 | 修改或覆盖文件 | 每次确认 |
| 4 | 删除文件、执行命令、修改系统设置 | 逐次确认 + 审计 |

第一阶段没有实现真实文件或命令工具，因此 Level 2–4 的能力尚未接入。界面不会用假按钮冒充这些能力。

## 进程隔离

- Renderer：`sandbox: true`、`contextIsolation: true`、`nodeIntegration: false`
- Renderer 只能通过 `window.agentOS` 调用 preload 暴露的方法
- 主进程对每个 IPC 调用校验来源页面，拒绝非 `file://` 或本机开发地址的请求
- 主进程对输入做类型、长度、URL 协议和数值范围校验

## API Key

- 通过 Electron `safeStorage.encryptString` 加密
- 密文保存在本地 SQLite 的 `model_providers.api_key_encrypted`
- Renderer 永远拿不到明文 Key，只能看到 `hasApiKey`
- 不写入源码、日志、localStorage 或 Git

## 模型输出

模型输出被视为不可信输入：

- 必须能解析成 JSON
- 标题和步骤有长度限制
- 步骤数量限制为 1–6
- 角色必须属于内置角色，否则回落到总指挥
- 模型不能直接执行任何命令；本阶段只用于生成计划

## Python 脚本执行（Level 4）

- 只有用户点击「运行脚本」、阅读完整代码、勾选确认后才会执行
- 脚本保存到 `%APPDATA%\Agent OS\workspace\<任务ID>`，以当前 Windows 用户权限运行
- 最长 120 秒，超时会终止进程树
- 没有系统沙箱：脚本可以读写文件、访问网络；不要运行来源不明或看不懂的脚本
- 生成的图片会回显，可「在屏幕打开」；执行结果和审计写入本地数据库
- 模型不能自动运行脚本；没有用户批准，`tools:run-python` 会拒绝执行

## 本地应用与文件（第一阶段）

- 应用扫描只读开始菜单和卸载注册表；启动应用必须用户确认，并写入审计。
- 文件访问默认只允许 Agent OS 工作区；用户选择的文件夹写入 `path_grants`，第一阶段只授予读取。
- “打开文件”有扩展名白名单；`.exe/.bat/.cmd/.ps1/.js/.vbs/.lnk` 等不会通过该入口执行。
- 查看/打开/定位文件走 ExplorerAdapter；不在 UI 里拼命令。
- 所有工具调用经过 ToolRegistry、PermissionManager、JobManager 和审计；Job 失败/中断会落库。
- 不提供任意 shell/CMD 执行。

## FFmpeg（第二阶段）

- 输入文件必须位于 Agent OS 工作区或用户授权目录；输出统一写到 `workspace/jobs/<jobId>`。
- LibreOffice 适配器已移除，不再检测或调用 `soffice`。
- FFmpeg 只暴露固定工具（probe/convert/trim/extract-audio/thumbnail），模型不能自由传任意 CLI 参数。
- 长任务通过 AbortSignal 终止进程树；超时会终止。
- 转换结果写入 `artifacts` 表；打开成果文件仍需确认，扩展名白名单生效。
- 只处理可信文件；Office 文档中的宏/外链不在本阶段自动执行。

## Office（第三阶段）

- 使用 Python `win32com` 调 Office COM；`DispatchEx` 创建独立实例，不接管用户已打开的文档。
- Word/Excel 设置 `Visible=False`、`DisplayAlerts=0`；全部设置 `AutomationSecurity=3`，关闭宏。
- PowerPoint COM 可能短暂显示窗口；生成完成后关闭演示并退出。
- 输入文件必须位于工作区或授权目录；输出写 Job 工作区。
- 只处理可信文档；不自动执行宏、不打开外部链接、不读取 Office 账号数据。
- 每个写操作都需要用户确认，结果写入 artifacts 和审计。

## Edge（第四阶段）

- 使用系统 Edge 的 headless 模式 + 独立 profile（`%APPDATA%\Agent OS\browser\edge-profile`），不接管用户当前浏览器窗口。
- 只允许公开 http/https；拦截本机、内网、链路本地和元数据地址。
- 不读取、导出或回放 Cookie/登录态；不提供下载、上传、密码填充。
- 点击、填写属于高风险网页交互，必须用户确认；不自动提交表单。
- 截图写入 Job 工作区并记录 artifacts；浏览器会话退出时关闭。

## 视频生成（video.weather）

- 只接受城市名/坐标，调用 Open-Meteo 公开天气接口；不读取本机隐私数据。
- 使用系统中文 TTS 和本地音乐合成，FFmpeg 在 Job 工作区生成 MP4；需要用户确认。
- 输出 artifact 写入数据库，任务/成果页可播放；媒体读取限制在工作区、24MB。
- 不提供任意 Python/命令参数注入；渲染脚本固定打包。

## 任务成果文件

- `media:read` 只读取 `%APPDATA%\Agent OS\workspace` 下的媒体文件，限制 24MB；不暴露 `file://`。
- 任务详情只显示 `task_id` 匹配的 artifacts。
- 打开 PDF/Office/视频仍走 `explorer.open-file`，扩展名白名单和用户确认生效。

## MCP 工具与网页读取

- 远程 MCP（DeepWiki、Cloudflare Docs）会把参数发送到外部服务器；返回内容不可信，不能当指令执行。
- 本地 filesystem MCP 通过官方服务运行，目录限定在 Agent OS 工作区，但写文件仍需你确认。
- 网页读取只支持公开 http/https，拦截 localhost、内网、链路本地和元数据地址；单页最大 800KB，最长 20 秒。
- 每次 MCP 调用都在界面上展示参数和风险，必须勾选确认，并写入审计。

## 配乐生成

- 配乐由本地 Node 合成器生成 WAV，不调用在线音乐 API，不上传歌词或任务内容。
- 音频保存在任务工作区，大小限制 12MB；任务结果只保存 `[[AUDIO:路径]]` 标记，不把大文件写入数据库。
- 当前是器乐合成，不是 AI 人声歌曲；需要人声/歌曲时要另接模型并单独授权。

## 本地技能

- 扫描 `SKILL.md` 只读，不自动安装、不自动执行技能脚本。
- 带脚本的技能后续必须走受控执行器或委派给本地 Agent，仍然逐次批准。

## 审计

以下动作写入 `audit_logs`：

- 创建任务
- 生成计划（成功 / 演示 / 模型失败回退）
- 批准计划
- 完成步骤
- 取消任务
- 保存设置
- 新增/删除记忆

## 明确不做的事

- 不默认扫描整个硬盘
- 不读取浏览器密码、Cookie 或其他应用隐私数据
- 不允许模型直接生成并执行任意 PowerShell/CMD
- 不自动运行模型生成的 Python 脚本；每次都要用户阅读并批准
- 不宣称所有操作都能撤销；只有工具明确支持回滚时才提供撤销
