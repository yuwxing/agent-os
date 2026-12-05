import { app } from 'electron'
import { copyFileSync, mkdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import type {
  AppInfo,
  ArtifactInfo,
  FolderListing,
  JobInfo,
  ToolManifest,
  ToolRunResponse,
} from '../../shared/types'
import { addAuditLog } from '../database'
import { AdapterRegistry } from './adapterRegistry'
import { EdgeAdapter } from './adapters/edgeAdapter'
import { ExplorerAdapter } from './adapters/explorerAdapter'
import { FFmpegAdapter } from './adapters/ffmpegAdapter'
import { OfficeAdapter } from './adapters/officeAdapter'
import { SystemAdapter } from './adapters/systemAdapter'
import { VideoAdapter } from './adapters/videoAdapter'
import { ApplicationRegistry } from './applicationRegistry'
import { JobManager } from './jobManager'
import { PermissionManager } from './permissionManager'
import { createPathPolicy } from './pathPolicy'
import { ElectronPlatform } from './platform/electronPlatform'
import { addPathGrant, listArtifacts, listPathGrants, markInterruptedJobs } from './repository'
import { ToolRegistry } from './toolRegistry'

function workspaceRoot(): string {
  const root = join(app.getPath('userData'), 'workspace')
  mkdirSync(root, { recursive: true })
  return root
}

export class LocalRuntime {
  readonly apps: ApplicationRegistry
  readonly adapters: AdapterRegistry
  readonly tools: ToolRegistry
  readonly jobs: JobManager
  readonly permissions: PermissionManager
  private platform: ElectronPlatform

  constructor() {
    this.platform = new ElectronPlatform()
    this.apps = new ApplicationRegistry()
    this.adapters = new AdapterRegistry()
    this.jobs = new JobManager(undefined, join(workspaceRoot(), 'jobs'))
    this.permissions = new PermissionManager()
    const policy = createPathPolicy(workspaceRoot(), () => listPathGrants())

    this.adapters.register(new ExplorerAdapter(this.platform, () => policy))
    this.adapters.register(new FFmpegAdapter(() => policy))
    this.adapters.register(new OfficeAdapter(() => policy))
    this.adapters.register(new EdgeAdapter())
    this.adapters.register(new VideoAdapter())
    this.adapters.register(new SystemAdapter(this.apps, (path) => this.platform.openPath(path)))
    this.tools = new ToolRegistry(this.adapters, this.jobs, this.permissions)
    this.tools.sync()
    markInterruptedJobs()
  }

  listApps(force = false): Promise<AppInfo[]> {
    return this.apps.list(force)
  }

  workspacePath(): string {
    return workspaceRoot()
  }

  launchApp(appId: string, approved: boolean): Promise<ToolRunResponse> {
    return this.tools.run('system.launch-app', { appId }, approved)
  }

  listTools(): ToolManifest[] {
    return this.tools.list()
  }

  runTool(
    toolId: string,
    input: Record<string, unknown>,
    approved: boolean,
    meta: { taskId?: string | null; stepId?: string | null } = {},
  ): Promise<ToolRunResponse> {
    return this.tools.run(toolId, input, approved, meta)
  }

  listJobs(limit = 50): JobInfo[] {
    return this.jobs.list(limit)
  }

  listArtifacts(limit = 50): ArtifactInfo[] {
    return listArtifacts(limit)
  }

  async pickFolder(): Promise<string | null> {
    const path = await this.platform.pickFolder()
    if (!path) return null
    addPathGrant(path, 'read')
    addAuditLog({
      actor: 'user',
      action: 'path.grant',
      target: path,
      params: 'mode:read',
      approval: 'user',
      result: 'ok',
    })
    return path
  }

  async pickImages(): Promise<string[]> {
    const paths = (await this.platform.pickImages?.()) ?? []
    if (paths.length === 0) return []
    const uploads = join(workspaceRoot(), 'uploads')
    mkdirSync(uploads, { recursive: true })
    return paths.map((source, index) => {
      const target = join(uploads, `${Date.now()}-${index}-${basename(source)}`)
      copyFileSync(source, target)
      return target
    })
  }

  async listFolder(path: string): Promise<FolderListing> {
    const { result } = await this.tools.run('explorer.list-folder', { path }, false)
    if (!result.ok) throw new Error(result.error?.message ?? result.summary)
    return result.data as FolderListing
  }

  openFolder(path: string): Promise<ToolRunResponse> {
    return this.tools.run('explorer.open-folder', { path }, false)
  }

  revealPath(path: string): Promise<ToolRunResponse> {
    return this.tools.run('explorer.reveal', { path }, false)
  }

  openFile(path: string, approved: boolean): Promise<ToolRunResponse> {
    return this.tools.run('explorer.open-file', { path }, approved)
  }

  async dispose(): Promise<void> {
    await this.adapters.disposeAll()
  }
}

let runtime: LocalRuntime | null = null

export function initLocalRuntime(): LocalRuntime {
  if (!runtime) runtime = new LocalRuntime()
  return runtime
}

export function getLocalRuntime(): LocalRuntime {
  return initLocalRuntime()
}

export async function disposeLocalRuntime(): Promise<void> {
  if (!runtime) return
  await runtime.dispose()
  runtime = null
}
