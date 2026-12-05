# Agent OS 安装包与更新 1.0

## 一、安装包

构建：

```powershell
cd D:\AI-OS\agent-os
npm run dist:win
```

产物：

```text
release\Agent-OS-Setup-0.1.0.exe
```

配置（`electron-builder.yml`）：

- NSIS 安装包
- 按用户安装（`perMachine: false`）
- 不需要管理员权限
- 允许选择安装目录
- 创建桌面和开始菜单快捷方式
- 安装完成后可立即运行
- 卸载不删除用户数据

当前没有代码签名证书，Windows 可能提示“未知发布者”。正式分发建议购买代码签名。

## 二、更新检查

入口：Agent OS → 系统设置 → 版本与更新。

流程：

1. 填入更新清单 URL
2. 点击「检查更新」
3. 有新版本显示版本号和更新说明
4. 点击「下载并安装」
5. 下载后强制 SHA256 校验
6. 校验通过后打开安装程序，由用户确认安装

只允许 HTTPS；localhost 可用于本地调试。安装包最大 200MB，清单最大 512KB。

## 三、更新清单格式

```json
{
  "version": "0.1.1",
  "url": "./Agent-OS-Setup-0.1.1.exe",
  "sha256": "64位十六进制sha256",
  "size": 91730449,
  "publishedAt": "2026-12-05",
  "notes": "修复若干问题，优化体验。"
}
```

`url` 支持相对清单文件的路径。示例：

- `examples/update/update.json`
- `examples/update/build-update.ps1`

## 四、发布步骤

1. 修改 `package.json` 版本号
2. `npm run dist:win`
3. 把新安装包放到 HTTPS 静态目录
4. 运行 `build-update.ps1` 生成 `update.json`
5. 上传 `update.json` 和安装包
6. 在 Agent OS 系统设置中填入清单 URL

## 五、为什么不是静默自动更新

真正的后台静默更新需要：

- `electron-updater`
- 代码签名证书
- 稳定的发布服务器 / GitHub Releases
- 更新包签名与回滚策略

当前版本做的是“检查版本 → 下载 → 校验 → 打开安装程序”，用户仍需确认安装。这样不需要额外服务器组件，也不会在后台偷偷替换程序。

## 六、相关文件

- `electron/services/updateService.ts`：检查、下载、SHA256 校验
- `src/components/UpdatePanel.tsx`：版本与更新界面
- `electron-builder.yml`：NSIS 安装配置
- `examples/update/`：清单与生成脚本

## 七、已验证

- `npm run dist:win` 成功生成 `Agent-OS-Setup-0.1.0.exe`
- NSIS 按用户安装配置生效
- 更新清单校验与版本比较
- SHA256 不匹配时拒绝打开安装包
- 更新 URL 只允许 HTTPS（localhost 调试例外）
