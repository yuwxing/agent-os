# Agent OS 更新清单示例

## 生成

把新版本安装包放到本目录，运行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\build-update.ps1 -Installer .\Agent-OS-Setup-0.1.1.exe -Version 0.1.1 -Notes "修复若干问题"
```

会生成 `update.json`，包含版本、下载地址、SHA256 和大小。

## 托管

把 `update.json` 和安装包放到任意 **HTTPS** 静态目录。

在 Agent OS → 系统设置 → 版本与更新 填入：

```text
https://example.com/agent-os/update.json
```

## 说明

- 只允许 HTTPS；localhost 可用 HTTP 调试
- 下载后强制 SHA256 校验
- 下载完成后打开安装程序，由用户确认安装
- 真正的静默自动更新需要 electron-updater + 代码签名 + 发布服务器，当前版本不包含
