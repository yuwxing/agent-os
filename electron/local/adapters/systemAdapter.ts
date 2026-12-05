import { basename } from 'node:path'
import type { AppInfo, ToolManifest, ToolResult } from '../../../shared/types'
import type { ApplicationRegistry } from '../applicationRegistry'
import { activateAppWindows } from '../helpers/windowsActivate'
import type { AdapterContext, LocalAdapter } from '../types'

function normalizeAppKey(value: string): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\.exe$/, '')
    .replace(/[\s_-]+/g, '')
    .replace(/(app|应用|客户端)$/, '')
}

function matchApp(apps: AppInfo[], query: string): AppInfo | null {
  const key = normalizeAppKey(query)
  if (!key) return null
  const byName = apps.find((app) => normalizeAppKey(app.name) === key)
  if (byName) return byName
  const byExe = apps.find((app) => normalizeAppKey(basename(app.executable || '')) === key)
  if (byExe) return byExe
  if (key.length >= 2) {
    const fuzzy = apps.filter((app) => {
      const name = normalizeAppKey(app.name)
      return name.includes(key) || key.includes(name)
    })
    if (fuzzy.length === 1) return fuzzy[0]
  }
  return null
}

async function resolveApp(apps: ApplicationRegistry, query: string): Promise<AppInfo | null> {
  const direct = await apps.get(query)
  if (direct) return direct
  const cached = await apps.list()
  const found = matchApp(cached, query)
  if (found) return found
  const fresh = await apps.list(true)
  return matchApp(fresh, query)
}

const TOOLS: ToolManifest[] = [
  {
    toolId: 'system.launch-app',
    appId: 'system',
    name: '启动应用',
    description: '启动一个已经检测到的本地应用。',
    category: 'system',
    permissionLevel: 2,
    sideEffects: ['process'],
    requiresApproval: true,
    timeoutMs: 30000,
    producesArtifacts: false,
    supportsProgress: false,
    supportsCancel: false,
    inputSchema: {
      type: 'object',
      properties: {
        appId: { type: 'string', description: '应用注册表中的 appId，也可以直接使用应用名称或可执行文件名，例如“豆包”' },
      },
      required: ['appId'],
    },
  },
]

export class SystemAdapter implements LocalAdapter {
  readonly appId = 'system'

  constructor(
    private apps: ApplicationRegistry,
    private openPath: (path: string) => Promise<string>,
  ) {}

  tools(): ToolManifest[] {
    return TOOLS
  }

  async execute(
    toolId: string,
    input: Record<string, unknown>,
    ctx: AdapterContext,
  ): Promise<ToolResult> {
    if (toolId !== 'system.launch-app') throw new Error(`未知的系统工具：${toolId}`)
    const appId = String(input.appId ?? '').trim()
    if (!appId) throw new Error('缺少 appId')
    const app = await resolveApp(this.apps, appId)
    if (!app) throw new Error(`应用不存在或未检测到：${appId}`)
    if (!app.detected) throw new Error('应用路径不存在，可能已卸载')
    ctx.progress(20, `正在启动 ${app.name}`)
    const error = await this.openPath(app.launchTarget)
    if (error) throw new Error(error)
    ctx.progress(80, `正在切换 ${app.name} 到前台`)
    await activateAppWindows(app.executable, app.installPath)
    ctx.progress(100, '应用已启动')
    return { ok: true, summary: `已启动应用：${app.name}` }
  }
}
