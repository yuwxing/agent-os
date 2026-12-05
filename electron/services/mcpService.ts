import { app } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { McpCallResult, McpServerInfo, McpToolInfo } from '../../shared/types'
import { addAuditLog } from '../database'
import { readUrlText } from './webService'

interface Preset {
  id: string
  name: string
  description: string
  transport: 'stdio' | 'http' | 'builtin'
  url?: string
  packageName?: string
  requiresAuth?: boolean
}

interface Connection {
  client: {
    listTools(): Promise<{ tools: Array<{ name: string; description?: string; inputSchema?: unknown }> }>
    callTool(params: { name: string; arguments: Record<string, unknown> }): Promise<unknown>
    close(): Promise<void>
  }
  tools: McpToolInfo[]
}

const PRESETS: Preset[] = [
  {
    id: 'web',
    name: '网页读取',
    description: '读取公开网页并转成文本。内置工具，不走第三方 MCP 服务。',
    transport: 'builtin',
  },
  {
    id: 'deepwiki',
    name: 'DeepWiki',
    description: '查询 GitHub 仓库的文档结构、内容和问答。公开服务，无需 Key。',
    transport: 'http',
    url: 'https://mcp.deepwiki.com/mcp',
  },
  {
    id: 'cloudflare-docs',
    name: 'Cloudflare Docs',
    description: '搜索 Cloudflare 官方文档。公开服务，无需 Key。',
    transport: 'http',
    url: 'https://docs.mcp.cloudflare.com/mcp',
  },
  {
    id: 'filesystem',
    name: '本地文件（MCP）',
    description: '通过官方 filesystem MCP 访问 Agent OS 工作区，仅限该目录。',
    transport: 'stdio',
    packageName: '@modelcontextprotocol/server-filesystem',
  },
]

const WEB_TOOL: McpToolInfo = {
  serverId: 'web',
  name: 'read_url',
  description: '读取一个公开 http/https 网页，返回标题、来源和正文文本。',
  inputSchema: {
    type: 'object',
    properties: {
      url: { type: 'string', description: '要读取的公开网页地址' },
      maxChars: { type: 'number', description: '最多返回多少字符，默认 12000' },
    },
    required: ['url'],
  },
}

const connections = new Map<string, Connection>()
const errors = new Map<string, string>()

function workspaceDir(): string {
  const dir = join(app.getPath('userData'), 'workspace', 'mcp')
  mkdirSync(dir, { recursive: true })
  return dir
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label}超时（${Math.round(ms / 1000)} 秒）`)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

let sdkPromise:
  | Promise<{
      Client: new (info: { name: string; version: string }, options: { capabilities: Record<string, unknown> }) => Connection['client'] & {
        connect(transport: unknown): Promise<void>
      }
      StdioClientTransport: new (options: { command: string; args: string[]; cwd?: string }) => unknown
      StreamableHTTPClientTransport: new (url: URL) => unknown
    }>
  | null = null

async function loadSdk() {
  if (!sdkPromise) {
    sdkPromise = (async () => {
      const [{ Client }, { StdioClientTransport }, { StreamableHTTPClientTransport }] = await Promise.all([
        import('@modelcontextprotocol/sdk/client/index.js'),
        import('@modelcontextprotocol/sdk/client/stdio.js'),
        import('@modelcontextprotocol/sdk/client/streamableHttp.js'),
      ])
      return { Client, StdioClientTransport, StreamableHTTPClientTransport } as never
    })()
  }
  return sdkPromise
}

export function listMcpServers(): McpServerInfo[] {
  return PRESETS.map((preset) => {
    const connection = connections.get(preset.id)
    return {
      id: preset.id,
      name: preset.name,
      description: preset.description,
      transport: preset.transport,
      url: preset.url,
      connected: Boolean(connection),
      toolCount: connection?.tools.length ?? (preset.id === 'web' ? 1 : 0),
      error: errors.get(preset.id),
      requiresAuth: preset.requiresAuth,
    }
  })
}

export async function connectMcpServer(serverId: string): Promise<McpServerInfo> {
  const preset = PRESETS.find((item) => item.id === serverId)
  if (!preset) throw new Error('未知的 MCP 服务')
  if (preset.id === 'web') {
    connections.set('web', { client: null as never, tools: [WEB_TOOL] })
    return listMcpServers().find((item) => item.id === 'web') as McpServerInfo
  }
  const existing = connections.get(serverId)
  if (existing) return listMcpServers().find((item) => item.id === serverId) as McpServerInfo

  errors.delete(serverId)
  try {
    const sdk = await loadSdk()
    const transport =
      preset.transport === 'http'
        ? new sdk.StreamableHTTPClientTransport(new URL(preset.url as string))
        : new sdk.StdioClientTransport({
            command: process.platform === 'win32' ? 'npx.cmd' : 'npx',
            args: ['-y', preset.packageName as string, workspaceDir()],
            cwd: workspaceDir(),
          })
    const client = new sdk.Client(
      { name: 'agent-os', version: app.getVersion() },
      { capabilities: {} },
    )
    await withTimeout(client.connect(transport), 45000, '连接 MCP 服务')
    const result = await withTimeout(client.listTools(), 30000, '读取工具列表')
    const tools: McpToolInfo[] = result.tools.map((tool) => ({
      serverId,
      name: tool.name,
      description: tool.description ?? '',
      inputSchema: tool.inputSchema ?? {},
    }))
    connections.set(serverId, { client, tools })
    addAuditLog({
      actor: 'user',
      action: 'mcp.connect',
      target: serverId,
      result: 'ok',
    })
    return listMcpServers().find((item) => item.id === serverId) as McpServerInfo
  } catch (error) {
    const message = error instanceof Error ? error.message : '连接失败'
    errors.set(serverId, message)
    addAuditLog({
      actor: 'system',
      action: 'mcp.connect',
      target: serverId,
      result: `failed: ${message}`,
    })
    return listMcpServers().find((item) => item.id === serverId) as McpServerInfo
  }
}

export async function listMcpTools(serverId: string): Promise<McpToolInfo[]> {
  if (serverId === 'web') return [WEB_TOOL]
  const existing = connections.get(serverId)
  if (existing) return existing.tools
  const info = await connectMcpServer(serverId)
  if (info.error) throw new Error(info.error)
  return connections.get(serverId)?.tools ?? []
}

function contentToText(response: unknown): string {
  if (!response || typeof response !== 'object') return JSON.stringify(response, null, 2)
  const value = response as {
    content?: Array<{ type?: string; text?: string; data?: string; mimeType?: string }>
    structuredContent?: unknown
    isError?: boolean
  }
  const parts: string[] = []
  for (const item of value.content ?? []) {
    if (item.type === 'text' && item.text) parts.push(item.text)
    else if (item.type === 'image') parts.push(`[图片 ${item.mimeType ?? ''}，${item.data?.length ?? 0} 字符]`)
    else if (item.type === 'resource') parts.push('[资源内容]')
  }
  if (value.structuredContent) {
    parts.push(JSON.stringify(value.structuredContent, null, 2))
  }
  const text = parts.join('\n\n').trim() || JSON.stringify(response, null, 2)
  return text.slice(0, 20000)
}

export async function callMcpTool(input: {
  serverId: string
  toolName: string
  args: Record<string, unknown>
  approved: boolean
}): Promise<McpCallResult> {
  if (!input.approved) throw new Error('需要用户明确批准后才能调用工具')
  const preset = PRESETS.find((item) => item.id === input.serverId)
  if (!preset) throw new Error('未知的 MCP 服务')
  const params = JSON.stringify(input.args ?? {}).slice(0, 500)

  addAuditLog({
    actor: 'user',
    action: 'mcp.call',
    target: `${input.serverId}/${input.toolName}`,
    params,
    approval: 'user',
    result: 'approved',
  })

  try {
    if (input.serverId === 'web') {
      const url = String(input.args.url ?? '')
      const maxChars = Number(input.args.maxChars)
      const result = await readUrlText(url, {
        maxChars: Number.isFinite(maxChars) ? maxChars : undefined,
      })
      addAuditLog({
        actor: 'system',
        action: 'mcp.call',
        target: `${input.serverId}/${input.toolName}`,
        params,
        approval: 'user',
        result: result.ok ? 'ok' : `failed: ${result.error}`,
      })
      return { ok: result.ok, text: result.text, error: result.error }
    }

    if (!connections.has(input.serverId)) {
      const info = await connectMcpServer(input.serverId)
      if (info.error) throw new Error(info.error)
    }
    const connection = connections.get(input.serverId)
    if (!connection) throw new Error('MCP 服务未连接')
    const response = await withTimeout(
      connection.client.callTool({ name: input.toolName, arguments: input.args }),
      60000,
      '调用 MCP 工具',
    )
    const text = contentToText(response)
    const isError = Boolean((response as { isError?: boolean } | null)?.isError)
    addAuditLog({
      actor: 'system',
      action: 'mcp.call',
      target: `${input.serverId}/${input.toolName}`,
      params,
      approval: 'user',
      result: isError ? 'tool_error' : 'ok',
    })
    return { ok: !isError, text, error: isError ? text.slice(0, 500) : undefined }
  } catch (error) {
    const message = error instanceof Error ? error.message : '工具调用失败'
    addAuditLog({
      actor: 'system',
      action: 'mcp.call',
      target: `${input.serverId}/${input.toolName}`,
      params,
      approval: 'user',
      result: `failed: ${message}`,
    })
    return { ok: false, text: '', error: message }
  }
}

export async function closeMcpServers(): Promise<void> {
  for (const connection of connections.values()) {
    try {
      await connection.client.close()
    } catch {
      // 忽略关闭失败
    }
  }
  connections.clear()
}
