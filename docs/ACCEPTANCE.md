# Agent OS 验收报告

测试环境：Windows，Node.js 24.18.0，Electron 35。

## 已实测通过

| 项目 | 结果 |
| --- | --- |
| `npm install` | 通过 |
| `npm run typecheck` | 通过 |
| `npm run build` | 通过 |
| Electron 窗口能打开 | 通过，窗口标题 `Agent OS` |
| 系统托盘 | 通过（`assets/icon.png` 已提供） |
| 全局 Ctrl+K | 通过（主进程注册，preload 接收） |
| 本地 SQLite 创建 | 通过，`%APPDATA%\Agent OS\data\agent-os.db` |
| 创建任务（无 Key → 演示） | 通过，状态 `awaiting_approval`，4 个步骤 |
| 批准任务 | 通过，状态 `running`，首步 `running` |
| 逐步完成 | 通过，最终状态 `completed` |
| 任务日志与审计 | 通过，bootstrap 返回任务/审计记录 |
| 个人记忆新增/删除 | 通过 |
| 模型连接测试（无 Key） | 通过，明确提示当前为演示模式 |
| 关闭重开后的持久化 | 通过，重启后任务仍为 `completed` |
| Renderer 无法绕过桥接 | 通过，浏览器直接打开会显示桌面应用提示 |
| 真实模型调用 | 通过（本地模拟的 OpenAI 兼容服务）：模式 `ai`，3 个步骤，标题来自模型 |
| 模型失败回退 | 通过：模式 `demo_fallback`，显示错误，生成演示计划，不声称已执行 |
| 规划中取消任务 | 通过：取消后保持 `cancelled`，不会在模型返回后覆盖状态 |
| 清除 API Key | 通过：回到演示模式，连接测试提示未配置 Key |
| 逐步执行并生成结果 | 通过（本地模拟模型）：4 步全部完成，每步有内容，最终结果已保存 |
| 失败重试 | 通过：失败任务保留失败步骤，修复配置后可继续执行至完成 |
| 修改目标/补充资料 | 通过：更新任务目标后重新生成，结果随之更新 |
| 真实 DeepSeek 执行 | 通过：`初中教师培训总结撰写` 使用 `deepseek-chat` 完成 4 步，生成 2921 字成稿 |
| 结果展示与复制 | 通过：任务详情出现「交付结果」，可复制全文 |
| 模型生成并执行绘图脚本 | 通过：Agent OS 生成 PIL 绘图脚本，工作区执行退出码 0，生成 `rose.png` 800×800、非空白 |
| 脚本审批 UI | 通过：完整脚本预览 → 勾选确认 → 批准运行 → 图片回显 → 在屏幕打开 |
| 显示效果检查脚本 | 通过：检查脚本输出 `文件: rose.png / 尺寸: (800, 800) / 模式: RGB / 颜色数量: 11` |
| 安装包升级 | 通过：覆盖安装到 `D:\AI-OS\AgentOS`，安装后 `runPython` 工具可用 |
| 本地 MCP filesystem | 通过：16 个工具，`list_directory` 调用成功 |
| 远程 DeepWiki MCP | 通过：3 个工具，`read_wiki_structure` 返回仓库页面结构 |
| 远程 Cloudflare Docs MCP | 通过：2 个工具，`search_cloudflare_documentation` 返回文档 |
| 内置网页读取 | 通过：读取 `example.com`，返回标题和正文 |
| 本地技能扫描 | 通过：识别 115 个去重技能，其中 53 个带脚本 |
| 任务链接自动读取 | 通过：任务目标里的公开链接会读取并追加到规划上下文 |
| 配乐生成 | 通过：生成 64 秒 WAV（22050Hz 单声道，2.8MB），任务结果写入 `[[AUDIO:路径]]` |
| 配乐播放 | 通过：任务详情显示 `<audio>` 播放器，读取 3.76MB data URL |
| 安装后功能验证 | 通过：安装版 `generateMusic`、`listMcpServers`、`listSkills` 均可用 |
| 本地应用扫描 | 通过：扫描到 125 个去重应用（开始菜单 + 注册表） |
| 本地工具注册 | 通过：5 个工具（4 个 Explorer + 1 个启动应用） |
| 文件浏览 | 通过：工作区/授权目录列表、子目录进入、文件条目读取 |
| 打开文件 | 通过：工作区 `hello.txt` 打开成功，Job 记录、审计写入 |
| 启动应用 | 通过：VLC 启动成功，UI 确认弹窗、Job、审计均正常 |
| 本地运行时测试 | 通过：`npm test` 6 个测试文件、15 个测试全部通过 |
| 数据库迁移 v2 | 通过：apps/tools/jobs/job_events/path_grants 等表已建立 |
| LibreOffice 转 PDF | 通过：`sample.txt` → `sample.pdf`（22KB），Job 成功，artifacts 记录 |
| FFmpeg probe | 通过：读取 `sample.mp4` 的媒体信息 |
| FFmpeg 转码 | 通过：`sample.mp4` → `sample-converted.mp3`（15KB） |
| FFmpeg 裁剪 | 通过：`sample-trimmed.mp4`（9.6KB） |
| 本地工具中心 UI | 通过：工具列表、JSON 参数、确认弹窗、执行成功、成果文件 |
| 成果文件页 | 通过：显示工具生成的 PDF/MP3/MP4，可打开/定位 |
| 适配器测试 | 通过：LibreOffice/FFmpeg 独立测试；全部 8 个测试文件、22 个测试通过 |
| Word 新建文档 | 通过：`phase3-doc.docx`（12KB），Job 成功，artifact 入库 |
| Word 转 PDF | 通过：`phase3-doc.pdf`（29KB） |
| Excel 新建表格 | 通过：`phase3-grades.xlsx`（9KB） |
| Excel 读取表格 | 通过：返回 3 行，包含“张三/90” |
| PowerPoint 新建演示 | 通过：`phase3-slides.pptx`（38KB） |
| PowerPoint 转 PDF | 通过：`phase3-slides.pdf`（56KB） |
| Office UI 工具调用 | 通过：工具中心 Word 新建文档，确认后成功，成果页出现 `ui-test.docx` |
| 本地工具总数 | 通过：19 个（Explorer/FFmpeg/LibreOffice/Office/启动应用） |
| 测试总量 | 通过：9 个测试文件、26 个测试全部通过 |
| Edge 打开网页 | 通过：headless Edge 打开 `example.com`，返回标题/URL |
| Edge 提取文字 | 通过：提取 917 个字符，包含中英文页面内容 |
| Edge 网页截图 | 通过：输出 PNG artifact，图片内容为 Example Domain |
| Edge 点击元素 | 通过：点击 `a` 成功 |
| Edge UI 工具调用 | 通过：工具中心打开网页，确认后成功，显示 Example Domain |
| 本地工具总数 | 通过：24 个（Explorer/FFmpeg/LibreOffice/Office/Edge/启动应用） |
| 测试总量（第四阶段） | 通过：10 个测试文件、31 个测试全部通过 |
| 汕头天气短视频 | 通过：真实天气数据 + TTS + 配乐生成 41.9 秒 1080×1920 MP4，已放入成果 |
| 任务成果文件 | 通过：天气任务详情显示「成果文件」、视频路径和内联 `<video>` 播放器 |
| 任务视频 data URL | 通过：`media:read` 返回 `data:video/mp4;base64,...`，页面不直接访问 file:// |
| 全局成果页 | 通过：天气视频、Edge 截图、PDF、MP3、MP4 均可查看 |
| Agent OS 生成视频工具 | 通过：`video.weather` 输入汕头，生成 41.97 秒 1080×1920 MP4（1.6MB），Job 成功 |
| 任务视频成果 | 通过：工具生成的 `app-weather-shantou.mp4` 关联到天气任务，任务详情显示 1 个视频播放器 |
| 本地工具总数（第五阶段） | 通过：25 个（含 `video.weather`） |
| 测试总量（第五阶段） | 通过：11 个测试文件、34 个测试全部通过 |
| 本地工具总数（当前） | 通过：24 个（移除 LibreOffice 适配器，新增 `edge.open-visible`） |
| 测试总量（当前） | 通过：11 个测试文件、37 个测试全部通过 |
| LibreOffice 移除 | 通过：删除适配器与测试，不再检测/调用 `soffice`；系统未安装 LibreOffice |
| 漫剧项目路径可配置 | 通过：新增 `comic_root` 设置和“项目位置”目录选择；新根目录实测创建并出片 |
| Agent OS 2.0 Phase A 多窗口 | 通过：主窗口可打开 `comic` 独立窗口，子窗口加载真实 AI 漫剧页面 |
| 窗口管理 API | 通过：`window:open/list/close/minimize/maximize/focus` 已接入，appId 白名单限制 |
| 桌面应用入口 | 通过：新桌面显示 10 个应用图标，AI 漫剧、文件空间、模型中心、工作流可打开独立窗口 |
| 2.0 桌面外壳 | 通过：默认隐藏左侧菜单，显示品牌/时间/命令栏/应用图标/最近任务/运行状态/底部任务栏 |
| 任务栏窗口切换 | 通过：底部任务栏显示运行中的 AI 漫剧窗口，可聚焦/关闭 |
| 命令栏图片上传 | 通过：原生图片选择器、复制到工作区、缩略图预览、附件路径写入任务 |
| 可见 Edge 浏览器 | 通过：`edge.open-visible` 打开用户可见的 Edge 窗口，适用于登录和人工确认 |
| 工具数据回传步骤 | 通过：`edge.extract-text` 提取正文进入步骤结果，后续模型可读取，不再只有“已提取 N 个字符” |
| Device Mesh M1 节点注册 | 通过：Windows 本机节点 + 家庭服务器节点注册，真实硬件/模型/能力上报 |
| Device Mesh 配对与认证 | 通过：局域网 URL + `MESH_SECRET` 配对；无密钥/错误密钥返回 401 |
| Device Mesh 心跳/离线 | 通过：停止家庭服务器显示离线 `fetch failed`，重启后恢复在线 |
| Device Mesh 远程任务 | 通过：`ping`、`model.list`、`llm.chat` 均由家庭服务器真实执行并返回结果 |
| Device Mesh 数据库迁移 v4 | 通过：`mesh_devices` / `mesh_tasks` 已建立，密钥用 safeStorage 加密 |
| 数据库迁移 v3 | 通过：`task_steps` 增加 `kind`、`tool_id`、`tool_input`，旧步骤默认按文本处理 |
| 规划器注入工具清单 | 通过：25 个工具进入规划上下文，模型只能选择清单内的 `toolId` |
| 模型自动选择工具 | 通过：`生成一个汕头天气小视频` → `video.weather`，`toolInput.city=汕头` |
| 任务工具步骤执行 | 通过：批准计划后自动调用工具，步骤与任务均为 `completed`，Job/artifact 关联到任务 |
| 天气城市坐标兜底 | 通过：汕头等常见城市内置坐标；Open-Meteo 地理编码不可用时仍能生成视频 |
| 任务工具步骤 UI | 通过：步骤显示「工具」徽章、工具 ID 与参数，工具步骤不显示「人工标记完成」 |
| 打包版自动工具任务 | 通过：`release2/win-unpacked` 中同一任务成功生成 MP4 并关联成果 |
| 文件整理预览 | 通过：扫描桌面或下载文件夹，显示分类/日期/重复照片、数量、大小和示例，不改动文件 |
| 桌面与下载分类归档 | 通过：文档/图片/音频/压缩包等自动移入「整理归档」，快捷方式和系统文件保持不动 |
| 按日期归档 | 通过：按文件修改月份放入「整理归档/按日期/YYYY-MM」 |
| 重复文件 | 通过：按内容哈希识别重复文件，保留一份，其余放入「重复文件」，不删除 |
| 重复照片清理 | 通过：只移动多余照片到「重复照片」，保留原图和其他照片 |
| 撤销整理 | 通过：本次移动的文件全部恢复，同名文件不覆盖 |
| 一句话整理 | 通过：“整理下载文件夹，按日期归档”和“清理下载里的重复照片”均能打开对应方案 |
| 测试总量（文件整理） | 通过：12 个测试文件、40 个测试全部通过 |
| 打包版文件整理 | 通过：`release4/win-unpacked` 中预览并整理 2 个文件成功 |
| 安装版文件整理入口 | 通过：更新 `D:\AI-OS\AgentOS` 后首页显示「整理文件」及桌面/下载入口 |
| 青岚国风皮肤 | 通过：默认使用原创「青岚·山河入梦」浅绿色国风皮肤，含山峦、云雾、松枝、飞鸟与印章背景 |
| 皮肤切换 | 通过：顶栏可在国风/简洁之间切换，选择保存在本机 localStorage |
| 豆包（火山方舟）接入 | 通过：设置页一键填入 `https://ark.cn-beijing.volces.com/api/v3`、推理接入点 ID 占位和配置说明 |
| AI 漫剧 16:9 样片 | 通过：1920×1080、28.5 秒、5 个镜头、字幕/配音/配乐，输出到 `D:\AI-OS\AI漫剧样片` |
| 零成本本地漫剧工作流 | 通过：`project.json` + `characters.json` + `script.md` + `运行.bat`；`state.json` 记录剧本/分镜/人物/场景/画面/配音/音乐/剪辑/QC/完成，`qc.json` 检查 1920×1080 通过 |
| AI 漫剧首页入口 | 通过：首页卡片显示阶段进度，可播放成片、打开项目、重新生成；重新生成调用本地引擎并回到 QC 通过 |
| AI 漫剧独立工作流 | 通过：侧栏 AI 漫剧页含剧本/分镜/人物/场景/画面/配音/音乐/镜头/剪辑/质检出片 10 个阶段，可单独执行；画面、配音、QC 阶段实测成功 |
| 自由剧本与多项目 | 通过：新建「雨夜 · 孤城」5 镜头项目，输出 25.5 秒成片并 QC 通过；项目可切换、复用引擎 |
| Phase 0 审计与备份 | 通过：`AGENT_OS_CURRENT_AUDIT.md`、`AGENT_OS_ARCHITECTURE.md`；源码与用户数据已备份 |
| Phase 1 导航框架 | 通过：文件空间、模型中心、工作流、Agent 商店、Skill 商店、AI 漫剧导航均可打开 |
| Phase 1 文件空间 | 通过：真实工作区浏览、打开/定位文件、最近成果列表 |
| Phase 1 模型中心 | 通过：显示真实云端配置；本地模型明确标注未接入，不伪造硬件/下载数据 |
| Phase 2 硬件检测 | 通过：i5-10400 6核12线程、15.8GB、RTX 2060 6144MB、磁盘空间均为真实检测 |
| Phase 2 Ollama 状态 | 通过：Ollama 0.32.6 运行中，真实模型 `qwen2.5-coder:7b` |
| Phase 2 本地流式问答 | 通过：Ollama `/api/chat` 流式返回真实回答 |
| Phase 2 本地任务执行 | 通过：本地模型生成 5 步计划并完成，最终输出秋日短句 |
| Phase 2 Ollama 预设 | 通过：`http://127.0.0.1:11434/v1` 无 Key 可连接并执行任务 |
| Phase 2 模型拉取 | 通过：真实调用 Ollama `/api/pull`，收到 writing manifest/success/done 事件 |
| Phase 2 模型删除 | 已实现：删除前确认，调用 Ollama `/api/delete`（未删除用户唯一模型做破坏性测试） |
| Phase 2 本地/云端偏好 | 通过：偏好本地时任务使用 `qwen2.5-coder:7b`，模式 `ai`，无需 API Key |
| 执行审计：任务中断恢复 | 通过：启动时将上次 planning/running 任务标记为可继续的 failed，保留步骤进度 |
| 执行审计：错误分类重试 | 通过：可重试工具错误最多 3 次退避重试；非重试错误立即终止 |
| 执行审计：结果校验 | 通过：完成前检查步骤、文本、artifact 存在性与大小；失败不标记完成 |
| 执行审计：高风险确认 | 通过：计划含 permissionLevel≥3 / delete / external-send 时，批准前单独弹窗确认 |
| 主进程 ESM/CJS | 已修复，主进程与 preload 均为 CommonJS |
| preload 路径 | 已修复，产出 `preload.js`，与主进程引用一致 |
| `npm run dist:win` | 通过，生成 `release/Agent-OS-Setup-0.1.0.exe` |
| 打包后的应用启动 | 通过，`release/win-unpacked/Agent OS.exe` 窗口标题 `Agent OS` |

## 尚未验证

| 项目 | 原因 |
| --- | --- |
| 真实服务商的其他模型 | 已用 DeepSeek 验证一次完整执行；豆包需要用户自己的火山方舟 API Key 和推理接入点 ID 后验证 |
| 文件删除/覆盖 | 桌面整理只移动、不删除、不覆盖；删除能力尚未开放 |
| Edge 登录/2FA、下载、上传 | 未接入；当前只做打开/提取/截图/点击/填表 |
| 任意应用的深度 UI 自动化 | 第一阶段只做开始菜单/注册表应用启动 |
| 完整安装/卸载流程 | 安装包已生成，未执行静默安装和卸载回归 |
| 代码签名 | 未配置证书；Windows SmartScreen 可能提示未知发布者 |
| 自动更新 | 未实现 |

## 已知问题

- Electron 35 的 `node:sqlite` 会输出 `ExperimentalWarning: SQLite is an experimental feature`，不影响功能；后续可切换到正式方案或封装警告。
- 开发端口使用 5180，避免与本地其他 Vite 项目（5173）冲突。
- 文本步骤由模型执行；计划中的本地工具会在批准后自动执行，所有工具调用写入审计，计划外操作不会执行。
- 当前 NSIS 覆盖升级仍可能卡在关闭旧进程；本轮安装版通过替换 `resources\app.asar` 更新，后续需要修正安装器。
- 旧原型的数据（`%APPDATA%\agent-os\data\agent-os.json`）不会自动迁移到新数据库。

## 剧本创作台

| 项目 | 结果 |
| --- | --- |
| 工作流入口 | 通过：工作流 → 剧本创作台独立窗口 |
| 新建项目 | 通过：主题/片名/主角/设定写入项目目录 |
| 01 剧本 | 通过：Ollama qwen2.5-coder:7b 生成 6 镜头剧本 |
| 02 分镜 | 通过：project.json 写入 6 个 shots |
| 03 人物 | 通过：characters.json 写入 1 个人物 |
| 04 场景 | 通过：project.json style 写入 |
| 05 画面 | 通过：6 张 frame-*.png |
| 06 配音 | 通过：6 条 voice-*.wav（另有 voice-full.wav） |
| 07 音乐 | 通过：music.wav |
| 08 动态镜头 | 通过：6 个 scene-*.mp4 |
| 顺序约束 | 通过：前一步未完成时后一步禁用/拒绝 |
| 失败停止 | 通过：步骤失败写入 state.json，后续不执行 |
| 手动改剧本 | 通过：保存后 02–08 重置为未完成 |
| 安装包 | 通过：release24/Agent-OS-Setup-0.1.0.exe，已同步 release/ |
