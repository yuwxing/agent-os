# 剧本创作台

## 已实现

从「工作流」打开「剧本创作台」，固定 8 步：

1. 剧本：模型根据主题写 `script.md`，可以手动修改。
2. 分镜：把剧本落成 `project.json` 的 `shots`。
3. 人物：生成 `characters.json`。
4. 场景：把风格/场景写入 `project.json` 的 `style`。
5. 画面：本地引擎生成关键帧。
6. 配音：本地引擎生成逐镜音轨。
7. 音乐：本地引擎生成 `music.wav`。
8. 动态镜头：本地引擎生成逐镜 `scene-N.mp4`。

每一步都会写 `reports/01.md` 到 `reports/08.md`，记录产出数量、路径和状态。前一步未完成时，后一步拒绝执行；某一步失败后停止，不会继续往下跑。

## 文件位置

默认根目录：

```text
<Documents>\Agent OS\剧本创作台
```

可用环境变量覆盖：

```text
AGENT_OS_SCREENPLAY_ROOT
```

每个项目文件：

```text
script-<timestamp>/
  script.md
  project.json
  characters.json
  generation.json
  meta.json
  state.json
  reports/
  _engine/make_comic_sample.py
  work/
```

## 使用

1. 打开「工作流」→「剧本创作台」。
2. 填写创作主题，可选片名/主角名/主角设定。
3. 新建项目。
4. 执行 01；模型生成后可在文本框手动修改并保存，保存会重置 02–08。
5. 按顺序执行 02–08，或点「自动执行到 08」。
6. 08 只产出视频片段，不会自动拼接成片。

## 真实执行证据

- 测试项目：`script-1795683342154`
- 模型：Ollama `qwen2.5-coder:7b`
- 01 剧本：6 个镜头
- 02 分镜：6 个镜头
- 03 人物：1 个人物
- 04 场景：1 套风格
- 05 画面：6 张关键帧
- 06 配音：6 条逐镜音轨（引擎另生成 voice-full.wav）
- 07 音乐：1 条 `music.wav`
- 08 动态镜头：6 个 `scene-*.mp4`
- 全部写入 `reports/`，状态文件为 `state.json`

## 限制

- 01 依赖已配置的本地/云端模型；没有模型时步骤失败，不会伪造剧本。
- 03/04 的人物和场景来自 01 同一次模型输出的结构化字段，没有独立模型调用。
- 05–08 是本地模板动态漫引擎，不是 Seedream/Seedance AI 画面。
- 08 之后没有自动合成、字幕、QC；这些仍在原「AI 漫剧」工作流里。
- 手动修改剧本后，02–08 会重置为未完成，必须重新执行。
- 当前项目根目录使用系统文档目录；如需固定到 `D:\AI-OS`，设置 `AGENT_OS_SCREENPLAY_ROOT`。
