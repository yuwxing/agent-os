import type { PlanResult, PlanStep, TestConnectionResult, ToolManifest } from '../../shared/types'

export function isLocalEndpoint(baseUrl: string): boolean {
  try {
    const url = new URL(baseUrl)
    return (url.hostname === '127.0.0.1' || url.hostname === 'localhost') && url.port === '11434'
  } catch {
    return false
  }
}

export interface ModelConfig {
  provider: string
  source: 'local' | 'cloud'
  baseUrl: string
  model: string
  temperature: number
  maxTokens: number
  apiKey: string
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

const ALLOWED_AGENTS = ['总指挥', '研究员', '写作员', '程序员', '办公助手', '文件助手', '分析师']

const AGENT_ALIASES: Record<string, string> = {
  commander: '总指挥',
  researcher: '研究员',
  writer: '写作员',
  programmer: '程序员',
  office: '办公助手',
  'office assistant': '办公助手',
  file: '文件助手',
  'file assistant': '文件助手',
  analyst: '分析师',
}

function endpoint(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/chat/completions`
}

function normalizeAgent(value: string): string {
  const text = value.trim()
  if (ALLOWED_AGENTS.includes(text)) return text
  return AGENT_ALIASES[text.toLowerCase()] ?? '总指挥'
}

export async function completeChat(
  config: ModelConfig,
  messages: ChatMessage[],
  maxTokens = config.maxTokens,
  timeoutMs = 90000,
): Promise<string> {
  return request(config, messages, maxTokens, timeoutMs)
}

async function request(config: ModelConfig, messages: ChatMessage[], maxTokens: number, timeoutMs: number): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(endpoint(config.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: config.temperature,
        max_tokens: maxTokens,
      }),
      signal: controller.signal,
    })
    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).slice(0, 200)
      throw new Error(`模型服务返回 ${response.status}${detail ? `：${detail}` : ''}`)
    }
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const content = data.choices?.[0]?.message?.content
    if (typeof content !== 'string' || !content.trim()) {
      throw new Error('模型服务没有返回有效文字')
    }
    return content
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(`模型请求超时（${Math.round(timeoutMs / 1000)} 秒）`)
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}

function extractJson(text: string): unknown {
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('模型没有返回 JSON 计划')
  return JSON.parse(cleaned.slice(start, end + 1))
}

export async function planTask(
  goal: string,
  config: ModelConfig,
  tools: ToolManifest[] = [],
): Promise<PlanResult> {
  const toolLines = tools
    .map((tool) => {
      const schema = tool.inputSchema as { properties?: Record<string, unknown> } | undefined
      const keys = schema?.properties ? Object.keys(schema.properties).join(', ') : ''
      return `- ${tool.toolId}（${tool.name}）：${tool.description}${keys ? `；参数：${keys}` : ''}`
    })
    .join('\n')

  const local = isLocalEndpoint(config.baseUrl)
  const systemPrompt = local
    ? '你是 Agent OS 的任务规划器。只输出严格 JSON，不要 Markdown，不要解释。' +
      '格式：{"title":"不超过20字的任务名","steps":[{"title":"具体步骤","agent":"角色"}]}。' +
      `步骤 2-6 个，角色只能从以下选择：${ALLOWED_AGENTS.join('、')}。` +
      '只做规划，不要声称已经执行任何操作，不要输出系统命令。'
    : '你是 Agent OS 的任务规划器。根据用户目标输出严格 JSON，不要 Markdown，不要解释。' +
      '格式：{"title":"不超过20字的任务名","steps":[{"title":"具体步骤","agent":"角色","toolId":"可选","toolInput":{}}]}。' +
      `步骤 2-6 个，角色只能从以下选择：${ALLOWED_AGENTS.join('、')}。` +
      '只做规划，不要声称已经执行任何操作，不要输出系统命令。\n' +
      '可用本地工具（只能从这里选，不能编造；不需要工具就不要用）：\n' +
      (toolLines || '（当前没有可用工具）') +
      '\n如果步骤需要调用工具，请加 "toolId" 和 "toolInput"（JSON 对象）。例如：' +
      '{"title":"生成汕头天气视频","agent":"办公助手","toolId":"video.weather","toolInput":{"city":"汕头"}}；' +
      '{"title":"把 Word 转成 PDF","agent":"办公助手","toolId":"office.word.export-pdf","toolInput":{"file":"目标文件路径"}}；' +
      '{"title":"在可见浏览器打开 Gmail","agent":"办公助手","toolId":"edge.open-visible","toolInput":{"url":"https://mail.google.com"}}。' +
      '需要登录或人工确认的网站优先用 edge.open-visible；路径必须来自用户目标，不要猜；不需要工具时只输出 title/agent。'

  const content = await request(
    config,
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: goal },
    ],
    config.maxTokens,
    45000,
  )

  const parsed = extractJson(content) as { title?: unknown; steps?: unknown }
  const title = String(parsed.title ?? '').trim().slice(0, 60) || goal.slice(0, 20)
  const rawSteps = Array.isArray(parsed.steps) ? parsed.steps : []
  if (rawSteps.length === 0) throw new Error('模型返回的计划没有步骤')

  const allowedTools = new Set(tools.map((tool) => tool.toolId))
  const steps: PlanStep[] = rawSteps.slice(0, 6).map((step, index) => {
    const value = step as {
      title?: unknown
      agent?: unknown
      toolId?: unknown
      toolInput?: unknown
    }
    const stepTitle = String(value.title ?? '').trim().slice(0, 120)
    const requestedTool = String(value.toolId ?? '').trim()
    const toolId = allowedTools.has(requestedTool) ? requestedTool : ''
    const toolInput =
      toolId &&
      value.toolInput &&
      typeof value.toolInput === 'object' &&
      !Array.isArray(value.toolInput)
        ? (value.toolInput as Record<string, unknown>)
        : {}
    return {
      title: stepTitle || `步骤 ${index + 1}`,
      agent: normalizeAgent(String(value.agent ?? '')),
      ...(toolId ? { toolId, toolInput } : {}),
    }
  })

  return { title, steps }
}

export async function testConnection(config: ModelConfig): Promise<TestConnectionResult> {
  const started = Date.now()
  try {
    const content = await request(
      { ...config, temperature: 0 },
      [{ role: 'user', content: '只回复 OK' }],
      8,
      20000,
    )
    return {
      ok: true,
      message: `连接成功：${content.trim().slice(0, 20)}`,
      latencyMs: Date.now() - started,
      model: config.model,
    }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : '连接失败',
      latencyMs: Date.now() - started,
      model: config.model,
    }
  }
}

export function demoPlan(goal: string): PlanResult {
  const text = goal.trim()
  const title = text.length > 22 ? `${text.slice(0, 22)}…` : text

  if (/整理|文件|桌面|归档|分类/.test(text)) {
    return {
      title: `整理：${title}`,
      steps: [
        { title: '确认要整理的工作目录和文件范围', agent: '文件助手' },
        { title: '按文档、图片、表格、PDF 等类型分类', agent: '文件助手' },
        { title: '生成整理方案和目标目录清单', agent: '总指挥' },
        { title: '等待你批准后再移动文件', agent: '文件助手' },
      ],
    }
  }

  if (/写|文章|总结|通知|讲稿|文案/.test(text)) {
    return {
      title: `写作：${title}`,
      steps: [
        { title: '明确读者、用途和重点信息', agent: '研究员' },
        { title: '列出提纲和结构', agent: '写作员' },
        { title: '写出初稿', agent: '写作员' },
        { title: '检查事实、语气和格式', agent: '总指挥' },
      ],
    }
  }

  if (/代码|项目|程序|脚本|调试|检查/.test(text)) {
    return {
      title: `代码：${title}`,
      steps: [
        { title: '确认项目范围和技术栈', agent: '程序员' },
        { title: '阅读关键文件并定位问题', agent: '程序员' },
        { title: '给出修改方案和风险评估', agent: '程序员' },
        { title: '等待你批准后再修改文件', agent: '总指挥' },
      ],
    }
  }

  if (/研究|资料|行业|比较|查一下|调研/.test(text)) {
    return {
      title: `研究：${title}`,
      steps: [
        { title: '明确研究问题和判断标准', agent: '研究员' },
        { title: '收集可靠资料并标注来源', agent: '研究员' },
        { title: '对比关键指标，提炼结论', agent: '分析师' },
        { title: '整理成可读的报告', agent: '写作员' },
      ],
    }
  }

  if (/分析|数据|表格|统计|计算/.test(text)) {
    return {
      title: `分析：${title}`,
      steps: [
        { title: '确认数据范围和口径', agent: '分析师' },
        { title: '清洗并整理数据', agent: '分析师' },
        { title: '计算关键指标并检查异常', agent: '分析师' },
        { title: '输出结论和图表建议', agent: '写作员' },
      ],
    }
  }

  return {
    title,
    steps: [
      { title: '理解目标，确认交付物和边界', agent: '总指挥' },
      { title: '拆成可执行的小步骤', agent: '总指挥' },
      { title: '按步骤完成主要内容', agent: '办公助手' },
      { title: '检查结果并整理交付清单', agent: '总指挥' },
    ],
  }
}
