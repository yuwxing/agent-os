# 远程技能市场示例

## 生成索引

在 PowerShell 中运行：

```powershell
cd .\examples\remote-skill-market
powershell -NoProfile -ExecutionPolicy Bypass -File .\build-index.ps1
```

会生成：

- `skills/sample-skill.zip`
- `index.json`

## 托管

把整个 `remote-skill-market` 目录放到任意 **HTTPS** 静态目录（GitHub Pages、对象存储、内网 HTTPS 服务器）。

调试时可以用本机 HTTP：

```powershell
python -m http.server 8799
```

然后在 Agent OS → Skill 商店 → 远程技能 填入：

```text
http://127.0.0.1:8799/index.json
```

## 自定义

复制 `sample-skill`，修改 `SKILL.md` 和脚本，然后重新运行 `build-index.ps1`。

索引字段说明见 `docs/REMOTE_SKILL_MARKET.md`。
