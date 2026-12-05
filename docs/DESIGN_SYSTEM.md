# Agent OS Design System 1.0

视觉母版：**Agent OS 主界面（国风主题 guofeng）**。
所有模块必须使用本文档定义的令牌与组件规范，不再各自发明配色。

## 一、源文件

| 文件 | 作用 |
| --- | --- |
| `src/design-system/tokens.css` | 全局设计令牌（颜色、圆角、阴影、字体、间距） |
| `src/design-system/components.css` | 公共组件原语（按钮、卡片、输入框、徽章、空状态等） |
| `src/guofeng.css` | 现有主界面主题，已改为引用设计令牌 |
| `src/main.tsx` | 在全局入口导入设计系统 |
| `web/styles.css`（双 AI 控制台） | 镜像同一套令牌，作为嵌入模块使用 |

主界面是唯一视觉基准。新增页面不得引入新的主色、阴影风格或字体体系。

## 二、核心令牌

### 墨色 / 文字

| Token | 值 | 用途 |
| --- | --- | --- |
| `--aos-ink` | `#25332b` | 主文字、深色图标 |
| `--aos-ink-strong` | `#18241d` | 强调标题 |
| `--aos-ink-soft` | `#5d7162` | 次级文字 |
| `--aos-ink-faint` | `#91a393` | 辅助说明、占位 |

### 纸张 / 表面

| Token | 值 | 用途 |
| --- | --- | --- |
| `--aos-paper` | `#eaf4ea` | 页面纸色背景 |
| `--aos-paper-soft` | `#f4faf3` | 浅纸色 |
| `--aos-surface` | `rgba(250,255,248,.9)` | 卡片 / 面板 |
| `--aos-surface-strong` | `#fbfff9` | 弹窗、输入框、气泡 |
| `--aos-sidebar-top` | `#14271e` | 侧边栏顶部 |
| `--aos-sidebar-bottom` | `#1d3327` | 侧边栏底部 |

### 品牌色

| Token | 值 | 用途 |
| --- | --- | --- |
| `--aos-accent` | `#4f7f63` | 主按钮、链接、执行 AI |
| `--aos-accent-dark` | `#3e6b52` | 主按钮 hover |
| `--aos-jade` | `#2f5e49` | 深玉色、成功 |
| `--aos-gold` | `#a89e70` | 监督 AI、次要强调 |
| `--aos-gold-strong` | `#8a7c4d` | 金色文字 / 图标 |

### 语义色

| Token | 值 | 用途 |
| --- | --- | --- |
| `--aos-success` | `#2f7a5a` | 通过 / 正常运行 |
| `--aos-warning` | `#a07a2c` | 等待 / 需人工 |
| `--aos-danger` | `#b34a3f` | 失败 / 错误 |
| `--aos-info` | `#4f7f63` | 信息 / 执行中 |

### 形状与阴影

| Token | 值 |
| --- | --- |
| `--aos-radius-xs` | 6px |
| `--aos-radius-sm` | 8px（按钮、输入框） |
| `--aos-radius-md` | 12px（小面板） |
| `--aos-radius-lg` | 16px（卡片） |
| `--aos-radius-xl` | 20px（大容器） |
| `--aos-shadow-card` | `0 18px 48px -30px rgba(35,63,44,.45), 0 1px 0 rgba(255,255,255,.72) inset` |
| `--aos-shadow-pop` | `0 20px 48px -24px rgba(23,43,33,.35)` |

### 字体

| Token | 值 | 用途 |
| --- | --- | --- |
| `--aos-font-serif` | `"Noto Serif SC","Songti SC","STSong","Microsoft YaHei",serif` | 品牌、页面标题、模块标题 |
| `--aos-font-ui` | `"Microsoft YaHei","PingFang SC","Noto Sans SC",system-ui,sans-serif` | 正文与控件 |
| `--aos-font-mono` | `"Cascadia Code",Consolas,"Courier New",monospace` | 日志、代码、路径 |

## 三、公共组件原语

`src/design-system/components.css` 提供：

- `.aos-card` / `.aos-panel`：卡片与面板
- `.aos-btn` / `.aos-btn-primary` / `.aos-btn-ghost` / `.aos-btn-danger`
- `.aos-input`：输入框
- `.aos-badge` + 语义变体
- `.aos-status-dot`：状态点
- `.aos-empty` / `.aos-empty-title` / `.aos-empty-sub`
- `.aos-section-title` / `.aos-meta` / `.aos-divider`
- `.aos-code`

新模块优先复用这些类；现有 Tailwind 页面可逐步迁移，不要求一次性重写。

## 四、双 AI 控制台映射

双 AI 控制台通过 `web/styles.css` 镜像相同令牌：

| 角色 | 颜色 |
| --- | --- |
| 执行 AI（OpenCode） | `--aos-accent` 玉绿 |
| 监督 AI（Gemini / 当前监督者） | `--aos-gold-strong` 金褐 |
| Python 调度 | `--aos-ink` 墨色 |
| 成功 / 通过 | `--aos-success` |
| 需人工 / 等待 | `--aos-warning` |
| 失败 | `--aos-danger` |
| 侧边栏 | `--aos-sidebar-top → --aos-sidebar-bottom` 深绿 |
| 页面背景 | `--aos-paper` 宣纸绿白 |

桌面 Agent OS 与双 AI 页面现在共用：
深绿侧边栏、宣纸背景、玉绿主操作、金色监督者、细描边、轻纸感阴影。

## 五、使用规则

1. 禁止新增大面积蓝色、紫色或高饱和渐变。
2. 主操作只用玉绿；次要强调用金褐。
3. 成功/警告/失败只使用语义色。
4. 卡片与面板使用纸质半透明白，不纯白堆叠。
5. 标题使用宋体栈，正文使用雅黑；日志/代码使用等宽字体。
6. 阴影只用于卡片和弹窗，避免多层漂浮。
7. 新页面必须复用 `.aos-*` 原语或既有 Tailwind + `--gf-*` 变量。
8. 桌面嵌入模块需同时隐藏重复顶部栏，保持与外壳同一视觉层级。

## 六、主题

- `guofeng` 是默认与母版主题。
- `clean` 主题保留，但同样引用设计令牌，不得出现独立配色体系。
- 双 AI 控制台作为嵌入模块，固定跟随 guofeng 令牌。

## 七、验收

- 主界面、双 AI 对话、工作台、任务中心、质量报告、模型配置视觉一致。
- 桌面嵌入和独立浏览器显示一致。
- 1024 / 1366 / 1440 / 1920 宽度无遮挡、无横向滚动。
- 所有状态色来自真实后端数据，不使用固定假状态。
