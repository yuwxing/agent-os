import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ToolManifest, ToolResult } from '../../../shared/types'
import { assertPublicUrl } from '../../services/webService'
import { EdgeCdpSession, type BrowserSession } from '../browser/edgeCdpSession'
import type { AdapterContext, LocalAdapter } from '../types'

const TOOLS: ToolManifest[] = [
  {
    toolId: 'edge.open-url',
    appId: 'edge',
    name: '打开网页',
    description: '用 Microsoft Edge 打开一个公开网页。',
    category: 'browser',
    permissionLevel: 1,
    sideEffects: ['network'],
    requiresApproval: false,
    timeoutMs: 90000,
    producesArtifacts: false,
    supportsProgress: true,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: { url: { type: 'string', description: '公开 http/https 地址' } },
      required: ['url'],
    },
  },
  {
    toolId: 'edge.open-visible',
    appId: 'edge',
    name: '可见浏览器打开网页',
    description: '打开一个用户能看到的 Edge 窗口，适合需要登录或人工确认的网站。',
    category: 'browser',
    permissionLevel: 1,
    sideEffects: ['network', 'ui'],
    requiresApproval: false,
    timeoutMs: 90000,
    producesArtifacts: false,
    supportsProgress: true,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: { url: { type: 'string', description: '必须是 http/https 地址' } },
      required: ['url'],
    },
  },
  {
    toolId: 'edge.extract-text',
    appId: 'edge',
    name: '提取网页文字',
    description: '提取当前页面或指定网页的可读文字。',
    category: 'browser',
    permissionLevel: 1,
    sideEffects: ['network'],
    requiresApproval: false,
    timeoutMs: 90000,
    producesArtifacts: false,
    supportsProgress: true,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: { url: { type: 'string', description: '可选；不填则读取当前页面' } },
    },
  },
  {
    toolId: 'edge.screenshot',
    appId: 'edge',
    name: '网页截图',
    description: '用 Edge 截取网页画面，保存为 PNG。',
    category: 'browser',
    permissionLevel: 2,
    sideEffects: ['network', 'write'],
    requiresApproval: true,
    timeoutMs: 90000,
    producesArtifacts: true,
    supportsProgress: true,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: { url: { type: 'string', description: '可选；不填则截取当前页面' } },
    },
  },
  {
    toolId: 'edge.click',
    appId: 'edge',
    name: '点击网页元素',
    description: '用 CSS 选择器点击当前页面上的元素。',
    category: 'browser',
    permissionLevel: 3,
    sideEffects: ['network', 'ui'],
    requiresApproval: true,
    timeoutMs: 60000,
    producesArtifacts: false,
    supportsProgress: false,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: { selector: { type: 'string', description: 'CSS 选择器' } },
      required: ['selector'],
    },
  },
  {
    toolId: 'edge.fill',
    appId: 'edge',
    name: '填写网页输入框',
    description: '用 CSS 选择器找到输入框并填入文字（不会自动提交）。',
    category: 'browser',
    permissionLevel: 3,
    sideEffects: ['network', 'ui'],
    requiresApproval: true,
    timeoutMs: 60000,
    producesArtifacts: false,
    supportsProgress: false,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: {
        selector: { type: 'string', description: 'CSS 选择器' },
        value: { type: 'string', description: '要填入的文字' },
      },
      required: ['selector', 'value'],
    },
  },
]

export class EdgeAdapter implements LocalAdapter {
  readonly appId = 'edge'
  private session: BrowserSession | null = null

  constructor(
    private createSession: (visible: boolean) => Promise<BrowserSession> = (visible) =>
      EdgeCdpSession.launch(visible),
  ) {}

  tools(): ToolManifest[] {
    return TOOLS
  }

  private async getSession(): Promise<BrowserSession> {
    if (!this.session) this.session = await this.createSession(false)
    return this.session
  }

  private async reset(): Promise<void> {
    if (!this.session) return
    const session = this.session
    this.session = null
    try {
      await session.close()
    } catch {
      // ignore
    }
  }

  async execute(
    toolId: string,
    input: Record<string, unknown>,
    ctx: AdapterContext,
  ): Promise<ToolResult> {
    if (ctx.signal.aborted) throw new Error('操作已取消')
    try {
      if (toolId === 'edge.open-visible') {
        await this.reset()
        const session = await this.createSession(true)
        this.session = session
        const url = assertPublicUrl(String(input.url ?? '')).toString()
        ctx.progress(20, '正在打开可见浏览器')
        const info = await session.navigate(url)
        ctx.progress(100, '网页已打开')
        return {
          ok: true,
          summary: `已在可见 Edge 打开：${info.title || info.url}`,
          data: info,
        }
      }

      const session = await this.getSession()

      if (toolId === 'edge.open-url') {
        const url = assertPublicUrl(String(input.url ?? '')).toString()
        ctx.progress(20, '正在打开网页')
        const info = await session.navigate(url)
        ctx.progress(100, '网页已打开')
        return {
          ok: true,
          summary: `已打开：${info.title || info.url}`,
          data: info,
        }
      }

      if (toolId === 'edge.extract-text') {
        if (input.url) {
          const url = assertPublicUrl(String(input.url)).toString()
          ctx.progress(20, '正在打开网页')
          await session.navigate(url)
        }
        ctx.progress(70, '正在提取文字')
        const text = (await session.text()).slice(0, 20000)
        ctx.progress(100, '提取完成')
        return {
          ok: true,
          summary: `已提取 ${text.length} 个字符`,
          data: { text },
        }
      }

      if (toolId === 'edge.screenshot') {
        if (input.url) {
          const url = assertPublicUrl(String(input.url)).toString()
          ctx.progress(20, '正在打开网页')
          await session.navigate(url)
        }
        ctx.progress(60, '正在截图')
        const buffer = await session.screenshot()
        const output = join(ctx.workspace, `edge-${Date.now()}.png`)
        writeFileSync(output, buffer)
        ctx.progress(100, '截图完成')
        return {
          ok: true,
          summary: `网页截图已保存：${output}`,
          artifacts: [{ path: output, kind: 'image', mime: 'image/png' }],
          data: { output },
        }
      }

      if (toolId === 'edge.click') {
        const selector = String(input.selector ?? '').trim()
        if (!selector) throw new Error('缺少 CSS 选择器')
        const clicked = await session.click(selector)
        if (!clicked) throw new Error('没有找到要点击的元素')
        return { ok: true, summary: `已点击：${selector}`, data: { selector } }
      }

      if (toolId === 'edge.fill') {
        const selector = String(input.selector ?? '').trim()
        const value = String(input.value ?? '')
        if (!selector) throw new Error('缺少 CSS 选择器')
        const filled = await session.fill(selector, value)
        if (!filled) throw new Error('没有找到可填写的输入框')
        return { ok: true, summary: `已填写：${selector}`, data: { selector } }
      }

      throw new Error(`未知的 Edge 工具：${toolId}`)
    } catch (error) {
      await this.reset()
      throw error
    }
  }

  async dispose(): Promise<void> {
    await this.reset()
  }
}
