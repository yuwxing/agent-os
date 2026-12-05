# Agent OS 2.0 Phase A 报告：多窗口基础

日期：2026-11-26  
状态：真实多窗口基础已接入；动态应用生成、市场、完整桌面外壳尚未完成。

## 已完成

- 新增 `docs/AGENT_OS_2_0_AUDIT.md`：当前架构、2.0 差距、可复用模块、迁移路线。
- 新增主进程 `WindowManager`：
  - `open` / `list` / `close` / `minimize` / `maximize` / `focus`
  - 应用白名单：`comic`、`files`、`models`、`workflows`、`settings`
  - 限制未知 appId，不暴露任意 URL
- 新增独立应用窗口：
  - `index.html?app=comic`
  - `index.html?app=files`
  - `index.html?app=models`
  - `index.html?app=workflows`
  - `index.html?app=settings`
- 新增 `StandaloneApp`：应用窗口内使用真实页面，不是截图或假界面。
- 新增真正的默认桌面外壳 `ShellPage`：
  - 不再显示左侧十几个菜单
  - 顶部品牌、时间、全局 AI 命令栏
  - 10 个应用图标入口
  - 最近任务、运行状态
  - 底部任务栏显示运行中的应用窗口
- 「经典工作台」保留，旧任务/整理/审计入口仍可进入。
- 桌面命令栏新增图片上传：
  - 原生图片选择器
  - 图片复制到 Agent OS 工作区
  - 缩略图预览和移除
  - 附件路径写入任务目标
  - 当前图片理解取决于所选模型能力
- “我的桌面”新增「桌面应用」入口：
  - AI 漫剧
  - 文件空间
  - 模型中心
  - 工作流
- 保留原有左侧导航、单窗口、数据库、漫剧项目、任务和模型配置。
- 新增 IPC：
  - `window:open`
  - `window:list`
  - `window:close`
  - `window:minimize`
  - `window:maximize`
  - `window:focus`

## 实测

- 从主窗口打开 `comic` 独立窗口成功。
- `list()` 返回窗口 id、appId、标题和 bounds。
- 子窗口加载 `?app=comic`，真实显示 AI 漫剧项目、阶段、项目切换和工作流按钮。
- 类型检查、构建通过。
- 当前测试：11 个测试文件、37 个测试通过。

## 未完成

- 完整桌面外壳（桌面图标自由拖动、右键菜单、底部任务栏、桌面布局持久化）
- 内部应用注册表和 App Manifest（当前是内置 appId 白名单）
- 动态应用生成/构建/安装/升级/卸载
- Agent Orchestrator、DAG、Skill 运行沙箱
- 窗口位置/大小持久化、Alt+Tab、崩溃恢复
- 应用市场和权限审核

本报告不把上述未完成项称为完成。
