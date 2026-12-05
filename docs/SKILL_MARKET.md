# Agent OS 本地技能市场 1.0

入口：桌面 Agent OS → **应用 → Skill 商店**（Agent / Skill 中心 → 本地技能）。

## 一、能做什么

- 从**文件夹**或 **ZIP** 导入技能包
- 安装到 `%APPDATA%\Agent OS\skills\<id>`
- 查看版本、说明、脚本、依赖命令、权限声明
- 启用 / 停用
- 运行带脚本的技能（运行前仍需确认）
- 卸载（先自动备份）
- 搜索本地技能

安装**不会执行任何脚本**。运行脚本仍需在技能详情中确认。

## 二、技能包格式

最小结构：

```text
my-skill/
  SKILL.md
  hello.py
```

`SKILL.md` 示例：

```markdown
---
name: 我的技能
description: 这个技能做什么
version: 1.0.0
allowed-tools: python
metadata: {"requires":{"bins":["python"]}}
---

# 我的技能

使用说明……
```

- 文件夹根目录或一层子目录中包含 `SKILL.md` 即可
- ZIP 包同样适用
- 支持脚本：`.py .js .mjs .cjs .ps1 .sh .ts`

## 三、安装流程

1. 点击「导入技能文件夹」或「导入 ZIP」
2. 预览：名称、版本、说明、脚本列表、依赖、权限、警告
3. 点击「安装技能」
4. 安装后出现在技能列表，默认启用

已安装版本再次导入会：
- 备份旧版本到 `%APPDATA%\Agent OS\skill-backups\`
- 覆盖为新版本

## 四、启停与卸载

- **停用**：技能仍在列表，但不能运行；运行按钮显示“已停用”
- **卸载**：先备份到 `skill-backups`，再删除技能目录
- 非 Agent OS 安装的技能（来自 `.agents`、`.claude`、`.codex` 等）只能查看/运行，不能在市场卸载

## 五、安全边界

- 安装不执行脚本
- 技能运行仍使用受控执行器：超时、输出上限、进程取消
- 停用的技能无法运行
- 安装/卸载/启停写入审计日志
- 当前只做**本地市场**，不联网下载；远程市场需要哈希校验和签名后再做

## 六、相关文件

- `electron/services/skillMarketService.ts`：导入、预览、安装、卸载、启停
- `electron/services/skillService.ts`：本地技能扫描与元数据
- `electron/services/skillRunnerService.ts`：脚本运行与停用校验
- `src/components/SkillInstallDialog.tsx`：安装预览
- `src/pages/StorePage.tsx`：本地技能市场界面

## 七、测试结果

- 文件夹导入：通过
- ZIP 导入（tar/Expand-Archive）：通过
- 安装、列表版本与启用状态：通过
- 停用后运行被阻止：通过
- 启用后运行 `hello.py`：通过，输出正常
- 卸载并备份：通过
- UI 导入入口、版本/启用状态、停用/运行/打开/卸载按钮：通过

## 八、下一步

- 远程技能源（静态 index.json / GitHub Releases）+ SHA256
- 技能依赖检查（`requires.bins` 自动检测）
- 签名与来源白名单
- 技能更新提示与版本回滚
