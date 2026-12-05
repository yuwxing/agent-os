# Agent OS 远程技能市场 1.0

入口：桌面 Agent OS → **应用 → Skill 商店 → 远程技能**。

## 一、工作方式

1. 填入技能索引 URL（JSON）
2. 加载市场，显示技能列表
3. 点击「预览安装」
4. 下载 ZIP → 校验 SHA256 → 预览脚本 / 依赖 / 权限
5. 确认安装到本地技能市场

安装不会自动运行脚本。

## 二、索引格式

```json
{
  "name": "Agent OS 技能市场",
  "version": 1,
  "skills": [
    {
      "id": "demo-skill",
      "name": "示例技能",
      "version": "1.0.0",
      "description": "这个技能做什么",
      "url": "./skills/demo-skill.zip",
      "sha256": "64位十六进制sha256",
      "size": 12345,
      "permissions": ["script"],
      "requiresBins": ["python"],
      "author": "Agent OS",
      "homepage": "https://example.com"
    }
  ]
}
```

- `url` 支持相对索引文件的路径
- `sha256` 必须是 64 位十六进制
- `size` 单位字节，最大 30MB
- 索引最大 2MB，最多 500 条

## 三、安全规则

- 只允许 **HTTPS** 技能源
- `localhost / 127.0.0.1` 允许 HTTP，仅用于本地调试
- 禁止 URL 中包含账号密码
- 下载后强制 SHA256 校验，不一致直接拒绝
- 下载大小限制 30MB
- 安装前必须预览脚本、依赖和权限
- 安装不自动运行；运行仍使用沙箱权限
- 下载、校验失败、安装均写入审计日志

## 四、当前不做的

- 不做技能签名（未来可加公钥验签）
- 不做自动更新技能（需要版本比较与后台检查）
- 不做云端账号和付费技能
- 不做自动执行安装脚本

## 五、测试结果

- 加载本地 HTTP 调试索引：通过
- 相对 URL 解析：通过
- SHA256 校验安装：通过
- 预览对话框：通过
- 安装到本地技能目录：通过
- 卸载清理：通过
- 测试后已恢复标准模式、清理测试技能与市场 URL

## 六、相关文件

- `electron/services/remoteSkillService.ts`：索引、下载、校验
- `electron/services/skillMarketService.ts`：安装、卸载、预览
- `src/pages/StorePage.tsx`：远程技能界面
- `src/components/SkillInstallDialog.tsx`：安装预览

## 七、示例

`examples/remote-skill-market/` 下提供了索引模板和说明，可自行放到 HTTPS 静态目录或 GitHub Pages。
