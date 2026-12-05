# Phase 2 报告：本地模型系统

日期：2026-11-25  
状态：本地模型问答与本地任务执行已跑通；模型下载管理、llama.cpp、自动路由仍待完成。

## 已完成

### 真实硬件检测

新增 `electron/services/hardwareService.ts`：

- Windows 版本、架构
- CPU 型号、物理核心、线程
- 系统内存
- NVIDIA GPU、显存、驱动（`nvidia-smi`）
- C 盘可用/总空间

本机实测：

- Intel Core i5-10400
- 6 核 / 12 线程
- 15.8 GB 内存
- NVIDIA GeForce RTX 2060 / 6144 MB / 驱动 511.79
- C 盘 36.2 GB 可用 / 215.8 GB

检测失败时返回未知/空列表，不编造数据。

### Ollama Provider

新增 `electron/services/ollamaService.ts`：

- 检测 Ollama 是否安装
- 检测本地服务是否运行
- 读取真实模型列表
- 读取模型大小、参数规模、量化、上下文、能力
- 流式 chat（NDJSON）
- 取消请求

本机实测：

- Ollama 0.32.6
- 服务运行中
- 模型：`qwen2.5-coder:7b`
- 大小约 4.7 GB
- 量化 Q4_K_M
- 上下文 32768

### 本地模型问答

模型中心新增“本地模型问答”：

- 模型列表来自 `/api/tags`
- 流式输出
- 可停止
- 断网可用
- 不伪造模型列表

实测本地回答：

`我是Qwen，一个由阿里云开发的语言模型，旨在帮助用户获得准确、有用的信息。`

### 本地模型任务执行

- 设置页新增「Ollama 本地」预设
- Base URL：`http://127.0.0.1:11434/v1`
- 无 API Key 也可使用
- 任务规划支持本地 OpenAI-compatible Chat Completions
- 本地规划使用精简提示词，避免小模型被工具清单干扰

实测任务：

用户目标：`写一句关于秋天的短句`

结果：

- 模式：`ai`
- 模型：`qwen2.5-coder:7b`
- 5 个步骤全部完成
- 最终结果：`秋风瑟瑟，落叶纷飞，小城街道铺满金黄色的地毯。`

### 模型中心

- 云端配置真实展示
- 本地 Ollama 状态真实展示
- 硬件真实展示
- 本地问答真实流式输出
- Seedream/Seedance 明确标注“真实调用尚未启用”
- 本地模型不可用时不显示假数据
- 模型拉取：真实调用 Ollama `/api/pull`，显示状态和百分比
- 模型删除：用户确认后调用 Ollama `/api/delete`
- 任务模型偏好：本地 / 云端切换，本机设置持久化
- 本地模型路由：偏好为本地时，任务使用 Ollama 模型，不要求 API Key

### 模型拉取实测

对已安装模型 `qwen2.5-coder:7b` 执行一次 pull：

- 收到真实 `writing manifest` / `success` 状态
- 收到 `done` 事件
- 没有下载假进度

### 本地任务路由实测

- 设置偏好：`local`
- 本地模型：`qwen2.5-coder:7b`
- 创建任务：`写一句关于夏天的短句`
- 模式：`ai`
- 模型：`qwen2.5-coder:7b`
- 未要求 API Key

## 验收

- `npm run typecheck`：通过
- `npm run build`：通过
- `npm test`：12 个测试文件、40 个测试通过
- Ollama 状态检测：通过
- 本地流式问答：通过
- 本地任务规划 + 执行：通过
- 模型中心 UI：通过

## 尚未完成

- 模型下载后的单独文件校验（当前依赖 Ollama 自身 manifest）
- 模型下载目录自定义（当前使用 Ollama 默认目录）
- llama.cpp Provider
- 自动模型路由（本地优先、能力不足再建议云端）
- 云端/本地切换提示与费用/数据边界 UI
- 本地 Embedding 与文件索引
- 模型设置持久化到模型中心（当前通过设置页）
- 模型健康检查缓存与资源占用监控

以上未完成项不应被描述为已完成。

## 下一步

继续 Phase 2：

1. 模型拉取/删除与真实进度
2. 模型下载目录设置
3. 本地模型选择器与模型路由
4. llama.cpp Provider
5. 断网本地工作流验收
