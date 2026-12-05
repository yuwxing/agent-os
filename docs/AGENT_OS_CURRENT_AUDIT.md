# Agent OS 当前工程审计

审计时间：2026-11-25  
审计对象：`D:\AI-OS\agent-os`  
备份目录：`D:\AI-OS\backups\agent-os-pre-v1-20261125-214418`  
基线检查：`npm run typecheck` 通过；`npm test` 12 个测试文件、40 个测试全部通过。\n\n> 2026-11-26 更新：LibreOffice 适配器已移除，不再检测或调用 `soffice`；漫剧项目根目录已改为可配置。

## 1. 真实技术栈

| 项目 | 当前实际值 |
|---|---|
| 桌面框架 | Electron 35.x，主进程 CommonJS 输出 |
| 前端 | React 19 + TypeScript 5.8 |
| 构建 | Vite 6 + vite-plugin-electron |
| 样式 | Tailwind CSS 3 |
| 数据库 | SQLite，Electron `node:sqlite`，当前迁移版本 1/2/3 |
| 打包 | electron-builder 26，NSIS，未签名 |
| 测试 | Vitest，12 个测试文件、40 个测试 |
| Node | 开发环境 Node 24 |

## 2. 当前入口与进程边界

- 主进程：`electron/main.ts`
- 预加载：`electron/preload.ts`
- IPC 注册：`electron/ipc/registerIpc.ts`
- Renderer：`src/App.tsx`，无 React Router，使用内部 Tab 状态导航
- 数据库：`electron/database/index.ts`
- 本地工具运行时：`electron/local/localRuntime.ts`
- 服务层：`electron/services/*`
- 共享类型：`shared/types.ts`、`shared/bridge.ts`

窗口安全配置当前为：

- `contextIsolation: true`
- `sandbox: true`
- `nodeIntegration: false`
- 自定义 preload 白名单桥
- IPC 校验来源 `file://` 或本机 localhost

这部分应保留并继续强化。

## 3. 当前页面

| Tab | 页面 | 当前真实能力 |
|---|---|---|
| desktop | `DesktopPage` | 指令输入、任务统计、漫剧卡片、桌面整理、任务/Agent/系统状态/审计 |
| tasks | `TasksPage` | 任务列表、批准、执行、取消、重新规划、步骤结果、成果文件、音视频播放 |
| comic | `ComicPage` | 多漫剧项目、10 阶段工作流、单阶段执行、全部生成、QC |
| team | `TeamPage` | 内置 Agent 列表 |
| workspace | `LocalAppsPage` | 本地应用、工具中心、Job、成果文件 |
| memory | `MemoryPage` | 个人记忆新增/删除/查看 |
| store | `StorePage` | 本地 Skill 扫描、MCP 服务器与工具 |
| security | `SecurityPage` | 权限等级、审计日志 |
| settings | `SettingsPage` | 云端模型配置、豆包预设、Seedream/Seedance 接入点字段、自启动 |

## 4. 当前模块

### 4.1 任务引擎

- `electron/services/taskService.ts`
- 任务状态：planning / awaiting_approval / running / completed / failed / cancelled
- 步骤类型：text / tool
- 支持：计划生成、人工批准、自动执行工具步骤、取消、重新规划、修改目标、失败后继续
- 不支持：暂停/恢复、任务级 DAG、Agent 级调度、断点恢复、资源配额

### 4.2 模型层

- `electron/services/modelClient.ts`
- 只实现 OpenAI-compatible `POST /chat/completions`
- 支持：非流式 chat、计划生成、连接测试
- 不支持：stream、embeddings、vision、tool calling、模型能力声明、健康检查、取消
- 当前全局只有一个活动模型 Provider：`model_providers` 表
- API Key 使用 Electron `safeStorage` 加密，未明文保存
- 没有本地模型 Provider，没有 Ollama/llama.cpp，没有硬件检测，没有模型路由

### 4.3 本地工具与电脑操作

`electron/local/` 已实现：

- Explorer：列目录、打开文件/目录、定位
- 系统：启动本地应用
- LibreOffice：转 PDF/CSV
- FFmpeg：probe、转码、裁剪、截封面、提取音频
- Office：Word/Excel/PowerPoint 创建、读取、转 PDF
- Edge：打开 URL、提取文字、截图、点击、填写
- 视频：`video.weather` 天气短视频
- 文件整理：桌面/下载分类、按日期、重复文件、重复照片、撤销
- Tool Registry、Job Manager、Path Policy、Permission、Audit、Artifact

当前工具总数约 25 个。已有真实 Job、进度、审计和成果关联。

### 4.4 漫剧工作流

- `electron/services/comicService.ts`
- `src/pages/ComicPage.tsx`
- 项目目录：`D:\AI-OS\AI漫剧项目`
- 引擎：每个项目复制 `_engine/make_comic_sample.py`
- 当前阶段：剧本、分镜、人物、场景、画面、配音、音乐、镜头、剪辑、QC
- 是真实的本地 Python/PIL/System.Speech/FFmpeg 流程
- 但“画面”阶段是本地模板插画，不是 Seedream/Seedance，也不是每个故事独立 AI 画面
- 多项目与自由分镜已实现；画面风格仍受模板限制

### 4.5 MCP / Skill / 记忆

- MCP：stdio 与远程服务连接、工具列表、调用
- Skill：扫描 `.agents`、`.claude`、`.codex`、`D:\buddy\skills`
- 记忆：SQLite CRUD
- 没有统一 Agent/Skill/Model manifest，没有安装/卸载/版本/签名体系

### 4.6 安全

- 权限等级 0–4
- 路径访问策略、路径授权
- 高风险工具审批
- 审计日志
- Controller 不暴露 Node
- 需要继续增加：命令白名单、文件覆盖确认、云端传输确认、第三方包沙箱

## 5. 数据存储

| 数据 | 位置 |
|---|---|
| SQLite | `%APPDATA%\Agent OS\data\agent-os.db` |
| 工作区 | `%APPDATA%\Agent OS\workspace` |
| 漫剧项目 | `D:\AI-OS\AI漫剧项目` |
| 漫剧样片 | `D:\AI-OS\AI漫剧样片` |
| 安装版 | `D:\AI-OS\AgentOS` |
| 构建产物 | `D:\AI-OS\agent-os\release*` |

当前数据库表：

`agents, approvals, apps, artifacts, audit_logs, job_events, jobs, memories, model_providers, path_grants, schema_migrations, settings, task_logs, task_steps, tasks, tool_registry, tools, workspaces`

数据库迁移版本：1、2、3。

## 6. 当前真实可用功能

- Windows 桌面窗口、托盘、全局 Ctrl+K
- 云端模型连接、API Key 安全存储、连接测试
- 任务规划、批准、执行、取消、失败后继续
- 工具步骤自动执行，Job/审计/成果关联
- 文件浏览、打开、定位
- 启动本地应用
- Word/Excel/PPT 创建与 PDF 转换
- LibreOffice 转换
- FFmpeg 转码/裁剪/封面/音频
- Edge 自动化基础能力
- 天气短视频
- 桌面/下载整理、日期归档、重复文件/照片、撤销
- MCP 连接与调用
- Skill 扫描
- 个人记忆
- AI 漫剧多项目与本地阶段流水线
- 青岚/简洁主题切换
- Windows NSIS 安装包（当前安装器升级存在已知问题）

## 7. 当前尚未完成

- 本地模型运行时（Ollama / llama.cpp）
- 真实硬件检测与模型推荐
- 统一模型接口：stream / embeddings / vision / tool calling / cancel
- 模型中心、下载管理、模型文件校验与卸载
- 模型路由与本地/云端自动切换提示
- Agent Runtime、Agent 版本、Agent 间协作、DAG 任务
- 任务暂停/恢复、断点恢复、资源限制
- 文件空间页面与文件索引
- 独立工作流页面（目前只有漫剧）
- Agent Store / Skill Store / Model Store 的市场规范与安装器
- 第三方包 manifest、签名、依赖、沙箱
- 首次启动引导、硬件兼容提示、用户手册、开发者文档
- 自动更新
- 云端数据传输授权 UI
- 本地 Embedding / 本地知识库
- 真正的 AI 漫剧画面（Seedream/Seedance 未接入）

## 8. 当前问题与风险

1. **模型层过窄**：只有全局一个云端 Chat Completions Provider，无法支撑 Local-first 战略。
2. **没有本地模型**：断网后只能使用已有工具和演示规划，不能完成本地大模型问答。
3. **页面规划不足**：没有模型中心、文件空间、工作流中心、独立 Agent/Skill 商店。
4. **漫剧画面与故事不匹配**：本地模板只改变字幕和配音，视觉模板固定，不能满足自由创作。
5. **任务引擎没有暂停/恢复和 DAG**：复杂任务的资源控制和恢复能力不足。
6. **缺少 Agent 版本化和权限范围**：内置 Agent 只是数据库行，没有独立运行时。
7. **安装器升级问题**：NSIS 覆盖升级曾卡在关闭旧进程，当前安装版多次通过替换 `resources\app.asar` 更新。
8. **没有 Git 仓库**：本次已先做完整备份。
9. **测试以本地适配器为主**：缺少模型 Provider、IPC 权限、数据库迁移、端到端任务测试。
10. **大量 release 目录**：`release2`–`release11` 占用空间，应在后续清理策略中处理，不直接删除用户安装版。

## 9. 必须保留

- 现有 Electron/React/TypeScript/Vite 技术路线
- 现有 SQLite 数据库和所有用户数据
- 任务、工具、Job、成果、审计
- Office/LibreOffice/FFmpeg/Edge/Explorer/应用启动
- 文件整理、撤销
- 漫剧项目和本地引擎
- 云端模型配置和加密 Key
- 现有浅绿色/国风主题与简洁主题
- 安装版 `D:\AI-OS\AgentOS`

## 10. 升级原则

1. 渐进式重构，不推倒重做。
2. 新能力通过服务/适配器接入，不把所有逻辑塞进 Renderer。
3. 所有模型能力必须有真实健康检查和失败状态。
4. 所有高风险操作必须经过权限与确认。
5. 每个阶段完成后运行类型检查、测试、构建，并更新验收文档。
6. 不删除现有数据；数据库只通过迁移升级。
7. 不虚构硬件、模型、执行或下载状态。

## 11. Phase 0 结论

当前工程是一个可运行的 Agent OS 原型，已经具备真实的本地工具执行、任务流、成果与审计能力，但还不是 Local-first AI 操作系统。

下一阶段应优先补齐：

1. 工程文档与基线（本阶段）
2. 新导航与桌面框架（Phase 1）
3. 本地模型运行时与模型中心（Phase 2）
4. Agent Runtime（Phase 3）
5. Computer Runtime 统一接口（Phase 4）
6. 生态包格式与安装器（Phase 5）
7. 安装、更新、首启、文档（Phase 6）
