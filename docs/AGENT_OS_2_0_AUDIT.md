# Agent OS 2.0 当前工程审计与迁移计划

日期：2026-11-26  
对象：`D:\AI-OS\agent-os`  
基线备份：`D:\AI-OS\backups\agent-os-pre-v1-20261125-214418`  
基线状态：TypeScript 通过；11 个测试文件、37 个测试通过。

## 1. 当前真实架构

```text
Electron 主进程
├─ main.ts：单主窗口、托盘、Ctrl+K、Ctrl+Shift+K
├─ preload.ts：白名单 IPC 桥
├─ ipc/registerIpc.ts：任务、模型、本地工具、漫剧、文件、MCP、设置
├─ database/index.ts：SQLite + 迁移 v1-v3
├─ services/
│  ├─ taskService：任务、步骤、工具执行、校验
│  ├─ modelClient：OpenAI-compatible Chat Completions
│  ├─ ollamaService：Ollama 状态、模型列表、流式 chat、pull/delete
│  ├─ hardwareService：CPU/内存/GPU/磁盘真实检测
│  ├─ comicService：多漫剧项目 + 本地阶段引擎 + 可配置根目录
│  ├─ desktopOrganizerService：桌面/下载整理
│  └─ mcpService / skillService / memoryService
└─ local/localRuntime
   ├─ Explorer / Office / FFmpeg / Edge / System / Video
   ├─ ToolRegistry / JobManager / PathPolicy / Permission / Audit
   └─ 24 个本地工具

Renderer
├─ React 19 + Tailwind
├─ Tab 状态导航：桌面、任务、文件、模型、漫剧、团队、工作流、应用、记忆、商店、安全、设置
├─ DesktopPage：命令输入、漫剧卡片、整理、统计
├─ 国风/简洁主题
└─ 单窗口，无窗口管理器
```

## 2. 已有功能清单

- 单窗口 Electron 桌面程序、托盘、全局快捷键
- 云端模型配置、API Key 加密
- Ollama 本地模型：状态、模型列表、流式问答、拉取/删除、本地/云端偏好
- 真实硬件检测
- 任务规划/批准/执行/取消/失败恢复
- 工具步骤自动执行、Job、审计、成果
- 错误分类重试
- 启动时中断任务恢复
- 结构化结果校验
- 文件空间、最近成果
- AI 漫剧多项目、10 阶段本地流水线、可配置项目根目录
- 桌面/下载整理、日期归档、重复文件/照片、撤销
- Office Word/Excel/PowerPoint、FFmpeg、Edge、系统应用启动
- 可见 Edge 窗口（登录场景）
- MCP、Skill 扫描、个人记忆
- 本地应用/工具/Job/成果页面
- 国风/简洁主题

## 3. 当前与 2.0 目标的差距

| 目标 | 当前 | 差距 |
|---|---|---|
| 桌面外壳 | 单主窗口 + 左侧 Tab | 无桌面图标、任务栏、窗口容器 |
| 多窗口 | 仅一个 BrowserWindow | 无 WindowManager、无窗口状态持久化 |
| 动态应用 | 内置页面/漫剧项目 | 无 App Manifest、安装/启动/升级/卸载 |
| 应用生成 | 无 | 无模板、代码生成、沙箱、测试、注册 |
| Agent 编排 | 单 Planner + 线性步骤 | 无 Agent 注册/版本/多 Agent/DAG |
| Skill 运行 | 只扫描 Skill 文件 | 无 Skill manifest/运行沙箱 |
| 模型路由 | 手动本地/云端偏好 | 无任务级能力路由、成本记录、回退链 |
| 权限系统 | 工具审批 + 高风险计划确认 | 无单步令牌、无生成代码沙箱 |
| 应用注册 | Windows apps 只读扫描 | 无内部应用注册表 |
| 桌面布局 | 无 | 无持久化布局 |
| 应用市场 | 页面雏形 | 无 manifest、安装器、签名 |

## 4. 可复用模块

- `local/localRuntime`、ToolRegistry、JobManager、PathPolicy、Permission、Audit
- `taskService` 的恢复、重试、校验
- `ollamaService`、`hardwareService`
- `comicService` 的项目/阶段/引擎
- Office/FFmpeg/Edge/Explorer/System 适配器
- SQLite 迁移框架
- React 页面与主题
- 文件空间、模型中心、漫剧页面

## 5. 技术债务与风险

1. 主进程只有一个窗口，窗口管理需要新增，不是替换。
2. Tab 页面和业务状态耦合在 `App.tsx`，拆成独立应用窗口前需要抽离页面容器。
3. 漫剧引擎是 Python 子进程，动态应用安装时必须处理运行时依赖。
4. FFmpeg、Office、Edge、Ollama 都是外部依赖，新机器必须检测并可解释缺失。
5. 没有内部 App Manifest/安装器；不能把静态页面改名为“动态应用”。
6. 没有生成代码沙箱；不能把任意生成代码直接放进 Renderer。
7. 安装包未签名，NSIS 覆盖升级偶发失败。
8. 现有 `apps` 表是 Windows 应用扫描结果，不能直接当内部应用注册表。
9. 数据库没有桌面布局、内部应用、应用版本、权限声明表。
10. 当前任务只支持线性步骤，不支持 DAG/暂停恢复。

## 6. 迁移路线

### Phase A（先做，不破坏现有功能）

1. 新增 `WindowManager` 主进程模块：打开/关闭/最小化/最大化/聚焦内部应用窗口。
2. 新增独立应用窗口入口：`index.html?app=<appId>`。
3. 先接入真实页面：AI 漫剧、文件空间、模型中心、工作流。
4. 桌面增加“应用图标”区域，点击用独立窗口打开。
5. 保留现有 Tab 和单窗口，作为回退路径。

### Phase B

- 内部应用注册表（数据库 v4）
- App Manifest
- 窗口状态/桌面布局持久化
- 任务栏/运行中窗口切换

### Phase C

- Agent Registry / Skill Registry / DAG
- 模型路由
- 应用生成模板与沙箱

### Phase D

- 应用构建器、安装/升级/卸载
- 市场 manifest、签名、权限审核

## 7. 本次实施范围

本次只做 Phase A 的第一刀：

- WindowManager 主进程
- 独立内部应用窗口
- AI 漫剧/文件空间/模型中心/工作流 4 个真实页面在新窗口打开
- 桌面快捷入口
- 不删除现有 Tab、不删除数据、不伪造动态应用生成

后续 Agent 编排、App 生成、安装器、市场不在此次虚假完成。
