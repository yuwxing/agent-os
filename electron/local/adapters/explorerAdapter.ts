import { existsSync } from 'node:fs'
import type { FolderListing, ToolManifest, ToolResult } from '../../../shared/types'
import type { PathPolicy } from '../pathPolicy'
import type { AdapterContext, LocalAdapter } from '../types'

export interface ExplorerPlatform {
  pickFolder(): Promise<string | null>
  pickImages?(): Promise<string[]>
  listFolder(path: string): Promise<FolderListing>
  openPath(path: string): Promise<string>
  showItemInFolder(path: string): Promise<void>
}

const TOOLS: ToolManifest[] = [
  {
    toolId: 'explorer.list-folder',
    appId: 'explorer',
    name: '查看文件夹',
    description: '列出已授权文件夹里的文件和子文件夹。',
    category: 'file',
    permissionLevel: 1,
    sideEffects: ['read'],
    requiresApproval: false,
    timeoutMs: 30000,
    producesArtifacts: false,
    supportsProgress: false,
    supportsCancel: false,
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'string', description: '已授权的文件夹路径' } },
      required: ['path'],
    },
  },
  {
    toolId: 'explorer.open-folder',
    appId: 'explorer',
    name: '打开文件夹',
    description: '用 Windows 文件资源管理器打开已授权文件夹。',
    category: 'file',
    permissionLevel: 1,
    sideEffects: ['ui'],
    requiresApproval: false,
    timeoutMs: 30000,
    producesArtifacts: false,
    supportsProgress: false,
    supportsCancel: false,
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'string' } },
      required: ['path'],
    },
  },
  {
    toolId: 'explorer.reveal',
    appId: 'explorer',
    name: '在资源管理器中定位',
    description: '打开文件所在文件夹并选中该文件。',
    category: 'file',
    permissionLevel: 1,
    sideEffects: ['ui'],
    requiresApproval: false,
    timeoutMs: 30000,
    producesArtifacts: false,
    supportsProgress: false,
    supportsCancel: false,
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'string' } },
      required: ['path'],
    },
  },
  {
    toolId: 'explorer.open-file',
    appId: 'explorer',
    name: '打开文件',
    description: '用默认应用打开文档、图片、音视频等文件；可执行文件不允许。',
    category: 'file',
    permissionLevel: 2,
    sideEffects: ['process', 'ui'],
    requiresApproval: true,
    timeoutMs: 30000,
    producesArtifacts: false,
    supportsProgress: false,
    supportsCancel: false,
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'string' } },
      required: ['path'],
    },
  },
]

export class ExplorerAdapter implements LocalAdapter {
  readonly appId = 'explorer'

  constructor(
    private platform: ExplorerPlatform,
    private policy: () => PathPolicy,
  ) {}

  tools(): ToolManifest[] {
    return TOOLS
  }

  async execute(
    toolId: string,
    input: Record<string, unknown>,
    ctx: AdapterContext,
  ): Promise<ToolResult> {
    const path = String(input.path ?? '').trim()
    if (!path) throw new Error('缺少文件夹或文件路径')
    const policy = this.policy()

    if (toolId === 'explorer.list-folder') {
      const safePath = policy.assertFolder(path)
      ctx.progress(10, '正在读取文件夹')
      const listing = await this.platform.listFolder(safePath)
      ctx.progress(100, '文件夹读取完成')
      return {
        ok: true,
        summary: `已列出 ${listing.entries.length} 个项目`,
        data: listing,
      }
    }

    if (toolId === 'explorer.open-folder') {
      const safePath = policy.assertFolder(path)
      ctx.progress(30, '正在打开文件资源管理器')
      const error = await this.platform.openPath(safePath)
      if (error) throw new Error(error)
      ctx.progress(100, '已打开文件夹')
      return { ok: true, summary: `已打开文件夹：${safePath}` }
    }

    if (toolId === 'explorer.reveal') {
      const safePath = policy.assertAllowed(path, 'read')
      if (!existsSync(safePath)) throw new Error('文件或文件夹不存在')
      await this.platform.showItemInFolder(safePath)
      return { ok: true, summary: `已在资源管理器中定位：${safePath}` }
    }

    if (toolId === 'explorer.open-file') {
      const safePath = policy.assertOpenableFile(path)
      ctx.progress(30, '正在用默认应用打开文件')
      const error = await this.platform.openPath(safePath)
      if (error) throw new Error(error)
      ctx.progress(100, '已打开文件')
      return { ok: true, summary: `已打开文件：${safePath}` }
    }

    throw new Error(`未知的 Explorer 工具：${toolId}`)
  }
}
