# Agent OS 执行安全与状态审计

日期：2026-11-25  
对象：任务引擎、工具运行时、Job、数据库、结果交付  
原则：真实审计，不把计划写成已完成。

## 一、任务边界

### 当前能自主完成

- 只读浏览工作区/授权目录
- 打开文件、打开文件夹、定位
- 启动已发现的应用
- 生成 Office 文件、PDF、CSV
- FFmpeg 转码/裁剪/提取
- Edge 打开网页、提取文字、截图
- 本地天气视频
- 桌面/下载分类整理（用户先看方案）
- 本地漫剧流水线
- 本地 Ollama 问答与任务规划

### 当前需要确认

- 计划中被标记为 `requiresApproval` 的工具
- `runPython` 脚本
- 文件整理的实际移动
- 删除本地 Ollama 模型
- 漫剧全部重新生成（会覆盖成片）
- 高风险工具：`permissionLevel >= 3` 或副作用包含 `delete` / `external-send`

### 工具结果上下文

已修复：工具步骤以前只把 `summary`（例如“已提取 1972 个字符”）写入步骤结果，后续模型看不到正文。现在会把 `ToolResult.data.text` 或小型 JSON 数据写入步骤结果，供下一步分析使用。

### 可见浏览器

新增 `edge.open-visible`：

- 打开用户可见的 Edge 窗口
- 适合 Gmail 等需要登录/人工确认的网站
- 使用 Agent OS 独立 Edge profile，可持久化登录状态
- 默认自动化仍使用 headless，避免每次任务弹窗

### 已补的安全闸门

任务批准前，如果计划包含高风险工具，会弹出单独确认：

- 工具名称
- 工具 ID
- 用户确认后才批准并执行
- 取消则不执行

代码：`src/App.tsx` 的 `handleApprove`。

### 尚未解决

- 还没有“单步确认令牌”：批准计划后，普通工具仍会自动执行。
- 还没有真实的价格修改、删除数据、对外发消息工具；未来接入时必须逐次确认。
- Edge 的点击/填写属于 `permissionLevel 3`，当前走计划级高风险确认，不是逐次确认。
- 第三方 Skill 还没有独立沙箱和权限声明。

## 二、异常处理

### 当前策略

| 异常 | 当前处理 |
|---|---|
| 工具超时/网络瞬断/429/503 | JobManager 分类为 `retryable`，任务最多重试 3 次，指数退避 |
| 工具非重试错误 | 立即失败当前步骤，任务失败 |
| 计划 JSON 解析失败 | 回退演示计划，标记 `demo_fallback` |
| 计划 steps 为空 | 回退演示计划，标记 `demo_fallback` |
| 文本步骤输出为空 | 最终校验失败 |
| 工具声称成功但无 artifact | 最终校验失败 |
| artifact 不存在/为空 | 最终校验失败 |
| 任务取消 | 执行循环检查 cancelled，停止后续步骤 |

### 代码

- `electron/local/jobManager.ts`：错误分类
- `electron/services/taskService.ts`：工具重试、最终校验
- `electron/services/modelClient.ts`：计划解析与回退

### 尚未解决

- 模型调用本身没有统一的重试/超时分类。
- 工具被取消时，正在执行的子进程是否一定终止，取决于适配器是否使用 `ctx.signal`。
- 还没有失败原因分类枚举（timeout/rate_limit/invalid_output/permission）。
- 还没有任务级最大执行时间。

## 三、执行状态

### 当前已持久化

- tasks 状态
- task_steps 状态、结果、错误
- task_logs
- jobs / job_events
- artifacts
- audit_logs

### 已补的断点处理

Agent OS 启动时执行 `markInterruptedTasks()`：

- 上次处于 planning/running 的任务改为 failed
- 运行中的步骤改为 failed
- 写入“任务中断，可继续执行”日志
- 用户可点击继续执行，不会从头丢失已完成的步骤

代码：`electron/database/index.ts`、`electron/main.ts`。

### 尚未解决

- 没有真正的暂停/恢复状态机。
- 工具执行中的中间产物没有版本化。
- 任务步骤没有独立重试次数和历史尝试记录。
- 没有 DAG 依赖，只有线性步骤。

## 四、结果评估

### 已补的独立结构校验

任务完成前执行 `verifyTaskResult()`：

- 所有步骤必须 completed
- 文本步骤不能为空
- 声明产出成果的工具必须有 artifact
- artifact 必须实际存在
- artifact 大小必须大于 0
- 校验失败则任务标记 failed，不显示“成功”

通过后结果追加：

`自动校验：结构校验通过；N 个成果文件存在且非空；语义正确性仍需人工复核`

代码：`electron/services/taskService.ts`。

### 尚未解决

- 没有第二个模型做语义复核。
- 没有关键数字/事实的独立核验。
- PPT/Word 只检查文件存在，不检查页数、正文和版式。
- 没有业务级验收规则（例如“PPT 必须包含 5 页且包含某个数字”）。
- 漫剧 QC 是独立脚本检查，但只检查分辨率/编码/时长。

## 五、结论

当前 Agent OS 已经从“模型说完成就完成”升级为：

1. 高风险计划单独确认
2. 可重试错误自动重试
3. 不可重试错误立即终止
4. 中断任务启动时恢复为可继续状态
5. 完成前做结构校验
6. 成果文件必须真实存在且非空

仍未达到生产级：

- 单步权限令牌
- DAG 任务
- 暂停/恢复
- 语义级 Verifier
- 业务规则校验
- 第三方 Skill 沙箱

这些应在 Phase 3 Agent Runtime 和 Phase 4 Computer Runtime 继续补齐。
