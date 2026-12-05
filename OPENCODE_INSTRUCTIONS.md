# Agent OS 开发约束

## 产品边界

- 本项目是运行在 Windows 上的 Electron 桌面应用，不是网站。
- 不要部署到 Cloudflare Pages，也不要把 SI 互联网的网页代码混进来。
- SI 互联网是独立云端服务，Agent OS 在没有它的情况下必须完整可用。
- Agent Store 第一阶段只做内置角色展示，不做交易和支付。

## 不可突破的安全边界

- `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`
- Renderer 只能调用 preload 暴露的白名单方法
- 模型只能生成计划，不能直接操作文件、命令或系统设置
- 高风险工具必须经过权限检查、用户逐次确认、审计记录
- API Key 只能通过 safeStorage 加密保存在主进程，不能进入 Renderer、日志或源码
- 不得用假数据或假动画冒充真实执行

## 技术约束

- Electron + React + TypeScript + Vite + Tailwind + Lucide
- 本地数据使用 SQLite（当前为 Electron 内置 `node:sqlite`，带迁移）
- 主进程和 preload 使用 CommonJS；不要给 package.json 加 `"type": "module"`
- 渲染层不要直接访问 Node.js
- 业务逻辑不要堆在单个 `App.tsx` 中

## 验证命令

```powershell
npm run typecheck
npm run build
npm run dev
npm run dist:win
```

必须真实执行并报告结果。不能只说“应该可以”。

## 当前阶段

已完成：桌面窗口、托盘、Ctrl+K、SQLite、任务状态机、演示/真实规划与执行、safeStorage、权限审计、记忆、重启恢复、安装包、受控 Python 脚本执行（完整脚本预览 + 勾选确认 + 超时 + 图片回显）。

未完成：专用文件管理工具、Windows 应用桥、Agent Store 安装、SI 连接器、代码签名、完整安装/卸载验证。详见 `docs/ACCEPTANCE.md`。
