# Agent OS 沙箱权限 1.0

入口：桌面 Agent OS → **管理 → 安全中心 → 当前安全模式**。

## 一、四种安全模式

| 模式 | 说明 |
| --- | --- |
| 只读 | 禁止写入、删除、执行进程、联网、外部发送；只能查看 |
| 标准（推荐） | 允许工作区内读写和启动应用，高风险操作仍需确认；禁止外部发送 |
| 开发者 | 允许技能脚本和网络访问；高风险脚本会记录，但不再阻止 |
| 完全 | 不额外拦截，只保留工具自身的确认和审计 |

默认是**标准**。修改后立即生效。

## 二、工具执行拦截

所有本地工具在 `PermissionManager.assertTool` 统一检查：

- 只读模式：阻止 `write / delete / process / network / external-send` 以及权限等级 ≥ 2 的工具
- 标准模式：阻止 `external-send`（对外发消息/发送类）
- 开发者 / 完全：不额外拦截，但工具自身的 `requiresApproval` 仍然生效

被阻止的操作会写入审计日志，结果为 `blocked`。

## 三、技能脚本沙箱

### 1. 只读模式
技能脚本完全不能运行。

### 2. 环境变量清洗
每次运行技能前，会移除名称包含以下关键字的变量：

`API_KEY / TOKEN / SECRET / PASSWORD / CREDENTIAL / AUTH / COOKIE /
PRIVATE_KEY / OPENAI / DEEPSEEK / OPENROUTER / GEMINI / ANTHROPIC /
AZURE / AWS / GITHUB / OPENCODE`

并注入：

```text
AGENT_OS_SANDBOX=1
PYTHONIOENCODING=utf-8
```

### 3. 高风险脚本扫描
标准模式会检查脚本内容，发现以下关键字会直接阻止：

- 递归删除根目录
- PowerShell 递归删除
- 强制删除文件
- 格式化磁盘
- 关机/重启
- 终止系统进程
- 修改注册表
- 修改系统账户
- 删除数据库
- `Invoke-Expression` / `iex`

开发者 / 完全模式允许执行，但审计日志会记录风险项。

### 4. 进程与输出
- 默认超时 120 秒（技能运行可配置）
- 输出上限 60KB
- 取消/超时会终止进程树（`taskkill /T /F`）

## 四、审计

安全中心展示最近审计记录：

- 技能安装 / 卸载 / 启停 / 运行
- 工具执行
- 权限阻止
- 安全模式切换

## 五、已验证

- 只读模式：技能运行被阻止
- 只读模式：启动应用工具被阻止
- 标准模式：敏感环境变量已移除（`DEEPSEEK_API_KEY`、`OPENROUTER_API_KEY` 不存在）
- 标准模式：含 `taskkill` 关键字的脚本被阻止
- 开发者模式：同一脚本可运行
- 默认标准模式已恢复

## 六、边界与限制

- 这是**应用层沙箱**，不是 Windows 内核级沙箱
- 网络访问在标准/开发者模式下仍可发生；完全阻断网络需要 Windows 防火墙/容器
- 技能脚本仍然拥有当前用户权限
- 只读模式最安全，但会阻止大部分工具
- 完全模式不建议日常使用

## 七、相关文件

- `electron/local/permissionManager.ts`：工具权限拦截
- `electron/services/skillRunnerService.ts`：环境清洗、风险扫描
- `electron/local/processRunner.ts`：进程超时、输出限制、进程树清理
- `electron/services/settingsService.ts`：安全模式读写
- `src/pages/SecurityPage.tsx`：安全中心界面
