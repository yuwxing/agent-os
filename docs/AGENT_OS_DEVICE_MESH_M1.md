# Agent OS Device Mesh M1 报告

日期：2026-11-26  
范围：Windows 主机 + 家庭服务器 Node（局域网/本机回环）  
状态：核心协议、配对、心跳、能力上报、远程任务、离线检测已真实跑通；外部机器、TLS 和跨平台 Node 尚未完成。

## 已实现

### Windows 节点

- 当前 Windows Agent OS 自动作为本机节点出现在设备网络。
- 上报真实硬件：CPU、核心/线程、内存、GPU。
- 上报真实 Ollama 模型列表。
- 上报能力：files、office、ffmpeg、edge、image-processing、video-rendering、llm-inference（取决于本机实际）。

### 家庭服务器 Node

- 独立脚本：`assets/mesh/homeNode.mjs`。
- 环境变量：
  - `MESH_SECRET`（至少 12 字符，必填）
  - `MESH_PORT`（默认 47831）
  - `MESH_HOST`（默认 0.0.0.0，仅用于局域网）
  - `MESH_NAME`
- 端点：
  - `GET /mesh/info`：设备 ID、平台、主机名、能力、模型、硬件
  - `POST /mesh/execute`：任务执行
- 支持任务：
  - `ping`
  - `echo`
  - `system.info`
  - `model.list`
  - `llm.chat`（转发到本机 Ollama）
- 所有端点要求 `X-AgentOS-Mesh-Secret`，无密钥/错误密钥返回 401。

### 设备注册与能力

- 数据库迁移 v4：
  - `mesh_devices`
  - `mesh_tasks`
- 设备密钥使用 Electron `safeStorage` 加密保存，不返回 Renderer。
- 只允许 `localhost`、`127.0.0.1` 和私有局域网地址（10/172.16-31/192.168）配对，拒绝公网域名。
- 能力、模型、硬件来自真实节点上报，不使用模拟数据。

### 调度与任务

- 远程任务：`POST /mesh/execute`，保存到 `mesh_tasks`。
- 任务状态、结果、错误真实记录。
- 超时 120 秒。
- 暂停设备后任务拒绝执行。
- 删除设备不删除设备上的文件。
- 设备刷新/心跳会更新在线、能力、模型、最近心跳和错误。

### 桌面 UI

新增「设备网络」应用：

- 本机节点 + 局域网设备
- 在线/离线
- CPU/内存/GPU
- 能力标签
- 模型列表
- 最近心跳
- Ping / 查询模型 / 远程问答
- 暂停/启用、删除
- 添加设备（URL + 配对密钥）
- 明确标注第一阶段边界

## 实测结果

1. Windows 本机节点出现在设备网络：通过。
2. 家庭服务器 Node 启动并上报设备：通过。
3. 配对设备：通过。
4. 无密钥/错误密钥访问：401。
5. 查询家庭服务器模型：返回 `qwen2.5-coder:7b`。
6. 发送 `ping`：返回 `pong`。
7. 发送 `llm.chat`：家庭服务器 Ollama 返回真实回答。
8. 停止家庭服务器后刷新：显示离线，错误 `fetch failed`。
9. 重启家庭服务器后刷新：恢复在线。
10. 暂停/删除设备：数据库和 UI 已实现；暂停任务拒绝执行。
11. 现有 Agent OS 功能：未删除，漫剧/任务/模型/文件仍可用。
12. 类型检查、构建、37 个测试通过。

## 未完成 / 边界

- 测试环境只有一台物理 Windows 机器；家庭服务器通过本机回环端口模拟，尚未在两台真实设备上验收。
- 通信是局域网 HTTP + 共享密钥，尚未加 TLS/双向证书；不能暴露公网。
- 未实现 mDNS 自动发现、WebSocket/gRPC/WebRTC、断点恢复、幂等任务。
- 远程任务类型目前只有 ping/echo/system.info/model.list/llm.chat。
- 没有文件传输、跨设备模型张量切分、算力市场。
- Android/iOS/macOS Node 未实现。

## 下一步

M1 真实双机验收：

1. 在另一台 Windows 或 Linux 家庭服务器启动 `homeNode.mjs`。
2. 在 Agent OS 里用私有局域网地址配对。
3. 验证能力、模型、ping、llm.chat、拔网线离线/恢复。
4. 之后再加 TLS、设备证书、mDNS、任务恢复。
