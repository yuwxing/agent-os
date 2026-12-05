# Agent OS 1.0 目标架构与升级计划

基线：`D:\AI-OS\agent-os`  
基线备份：`D:\AI-OS\backups\agent-os-pre-v1-20261125-214418`  
原则：保留现有工程，渐进升级，不破坏数据库、漫剧项目、模型配置和已有功能。

## 1. 产品分层

```text
Agent OS Desktop
├─ Agent Desktop / Command Center
├─ Task Center / File Space / Workflow Center
├─ Model Center / Agent Team / Ecosystem
├─ Model Runtime
│  ├─ local: Ollama / llama.cpp
│  └─ cloud: OpenAI-compatible providers
├─ Agent Runtime
│  ├─ Planner / Researcher / Office / Creator / Developer / Verifier
│  └─ Agent Team + Task DAG
├─ Computer Runtime
│  ├─ filesystem / Office / Edge / FFmpeg / app launcher
│  └─ Tool Registry + Permission + Job + Artifact
├─ Memory Runtime
│  ├─ preferences / projects / history
│  └─ local embeddings + file index
├─ Ecosystem Runtime
│  ├─ Agent / Skill / Model manifests
│  └─ local install / update / rollback
└─ Security Runtime
   ├─ IPC whitelist / path policy / approvals
   ├─ encrypted secrets / audit
   └─ cloud data transfer consent
```

现有 `electron/local`、`electron/services`、`shared` 继续复用。新增能力以适配器/服务形式接入，不重写现有任务与工具链。

## 2. 模型运行时接口

统一模型能力接口（逻辑定义，不绑定供应商）：

```ts
interface ModelRuntime {
  info(): Promise<ModelInfo>
  health(): Promise<HealthStatus>
  chat(input: ChatInput): Promise<ChatResult>
  stream(input: ChatInput, onChunk: (chunk: StreamChunk) => void): Promise<ChatResult>
  embeddings(input: EmbeddingInput): Promise<EmbeddingResult>
  vision(input: VisionInput): Promise<ChatResult>
  toolCall(input: ToolCallInput): Promise<ToolCallResult>
  cancel(requestId: string): Promise<void>
}
```

每个 Provider 返回 `capabilities`，不支持的能力必须明确报错，不能伪装成功。

### Local Provider

- 先实现 Ollama Provider：检测安装、服务状态、模型列表、拉取/删除、流式 chat、取消。
- 再实现 llama.cpp Provider：可执行文件检测、模型文件、启动参数、HTTP 服务或子进程模式。
- 本地模型下载必须显示真实进度、校验文件、允许用户选择目录。
- 模型推荐必须基于真实硬件检测，不把 6GB 显存描述成可以运行所有大模型。

### Cloud Provider

- 保留现有 OpenAI-compatible Chat Completions。
- 扩展 stream / vision / embeddings 能力，按 Provider 声明支持情况。
- API Key 继续使用 `safeStorage` 或 Windows 凭据存储。
- 云端升级必须由用户开启，自动切换必须提示并记录费用/数据边界。

### Model Router

按任务类型和模型能力选择：

```text
task -> requiredCapabilities -> availableModels -> privacy/cost policy -> selectedModel
```

默认本地优先；本地能力不足时建议云端，不自动产生付费调用。路由结果写入任务步骤和审计。

## 3. Agent Runtime

保留现有任务表和步骤表，增加 Agent 运行状态与版本信息。

```text
Planner
  -> Agent Team
    -> Skill
      -> Tool/Computer Runtime
        -> Verifier
          -> Output/Artifact
```

要求：

- Agent 有 ID、版本、系统指令、模型策略、能力、权限、可调用 Skill。
- Task DAG 支持依赖、最大重试次数、最大执行时间、取消/暂停/恢复。
- Agent 不得无限循环，不得无限制互相调用。
- 每次工具调用进入现有 Tool Registry / Job / Audit。
- 失败重试只重跑失败节点；断点通过任务状态和步骤记录恢复。

## 4. Computer Runtime

现有 `electron/local` 已覆盖 Explorer、Office、FFmpeg、Edge、应用启动。后续做统一能力声明：

- `list / inspect / read / create / update / move / copy / delete / launch / close / execute`
- 每种工具只声明真实支持的动作，不伪造全接口。
- 文件删除、覆盖、外发、购买、发布必须审批。
- 不读取浏览器密码、Cookie 或敏感会话。
- 不直接拼接模型输出为系统命令，只通过受控工具执行。

## 5. 数据与迁移

保留现有表，新增逻辑实体：

- `models`、`model_downloads`、`hardware_profiles`
- `agent_versions`、`skills`、`skill_versions`
- `task_events`（如现有 task_logs 足够则复用，不重复建表）
- `files_index`、`permission_grants`（现有 path_grants 可扩展）
- `marketplace_items`、`installed_packages`
- `model_usage` / `cost_records`（用于本地/云端费用透明）

所有表变更使用版本迁移；不删除数据库；不丢现有任务、漫剧项目和配置。

## 6. 页面规划

目标导航：

1. 我的桌面
2. 指令中心
3. 任务中心
4. 文件空间
5. 模型中心
6. 智能体团队
7. 工作流
8. 个人记忆
9. Agent 商店
10. Skill 商店
11. 本地应用
12. 安全中心
13. 系统设置

`AI 漫剧` 保留，迁移到「工作流 / 创作应用」，不删除已有项目。

## 7. 分阶段实施

### Phase 0：审计与基线

- 工程审计
- 备份
- 类型检查/测试基线
- 本文档与 `AGENT_OS_CURRENT_AUDIT.md`

### Phase 1：桌面框架

- 导航重构：文件空间、模型中心、工作流、Agent/Skill 商店入口
- 我的桌面：真实任务、成果、模型状态、系统状态
- 保留漫剧、文件整理、任务、设置
- 不添加假模型/假硬件数据

### Phase 2：本地模型

- 硬件检测
- Ollama/llama.cpp Provider
- 模型中心、真实下载/校验/删除
- stream、取消、健康检查、路由
- 断网真实本地问答验收

### Phase 3：Agent Runtime

- Agent 注册/版本/能力
- Planner/Verifier
- Task DAG、重试、暂停/恢复
- 三步骤依赖任务验收

### Phase 4：Computer Runtime 统一

- 文件空间
- Office/Edge/FFmpeg 统一能力
- 一句话创建真实文件并打开

### Phase 5：生态

- Agent/Skill/Model manifest
- 本地安装/卸载/更新/回滚
- 权限声明与校验

### Phase 6：交付

- 安装包、更新、首启、日志、用户手册、开发者文档
- 新 Windows 机器安装验收

## 8. 当前第一条核心验收链

`分析桌面 Word -> 提炼内容 -> 生成 PPT -> 保存桌面`

Phase 4 前必须真实跑通；不允许用演示动画或假文件替代。

## 9. 外部依赖和用户操作

- 本地模型需要用户安装 Ollama 或提供 llama.cpp 模型文件。
- 云端高级模型需要用户主动配置 Key。
- 不擅自购买服务、不上传用户数据、不伪造完成状态。
