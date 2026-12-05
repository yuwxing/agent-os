import { statSync } from 'node:fs'
import type { ToolManifest, ToolRunResponse } from '../../shared/types'
import { addAuditLog } from '../database'
import type { AdapterRegistry } from './adapterRegistry'
import type { JobManager } from './jobManager'
import type { PermissionManager } from './permissionManager'
import { addArtifact, upsertTools } from './repository'
import type { LocalAdapter } from './types'

interface ToolRegistryOptions {
  persist?: (tools: ToolManifest[]) => void
  audit?: typeof addAuditLog
}

interface RegisteredTool {
  manifest: ToolManifest
  adapter: LocalAdapter
}

export class ToolRegistry {
  private tools = new Map<string, RegisteredTool>()

  constructor(
    private adapters: AdapterRegistry,
    private jobs: JobManager,
    private permissions: PermissionManager,
    private options: ToolRegistryOptions = {},
  ) {}

  sync(): ToolManifest[] {
    this.tools.clear()
    const manifests: ToolManifest[] = []
    for (const adapter of this.adapters.list()) {
      for (const manifest of adapter.tools()) {
        if (this.tools.has(manifest.toolId)) {
          throw new Error(`工具 ID 重复：${manifest.toolId}`)
        }
        this.tools.set(manifest.toolId, { manifest, adapter })
        manifests.push(manifest)
      }
    }
    const persist = this.options.persist ?? upsertTools
    persist(manifests)
    return manifests
  }

  list(): ToolManifest[] {
    return [...this.tools.values()]
      .map((item) => item.manifest)
      .sort((a, b) => `${a.appId}.${a.name}`.localeCompare(`${b.appId}.${b.name}`, 'zh-CN'))
  }

  get(toolId: string): ToolManifest | null {
    return this.tools.get(toolId)?.manifest ?? null
  }

  async run(
    toolId: string,
    input: Record<string, unknown>,
    approved: boolean,
    meta: { taskId?: string | null; stepId?: string | null } = {},
  ): Promise<ToolRunResponse> {
    const entry = this.tools.get(toolId)
    const manifest = this.permissions.assertTool(entry?.manifest)
    this.permissions.assertApproved(manifest, approved)

    const audit = this.options.audit ?? addAuditLog
    const params = JSON.stringify(input ?? {}).slice(0, 500)
    audit({
      taskId: meta.taskId ?? null,
      actor: 'user',
      action: `tool.run:${toolId}`,
      target: toolId,
      params,
      approval: manifest.requiresApproval ? 'user' : 'not_required',
      result: 'started',
    })

    const { job, result } = await this.jobs.run(
      toolId,
      input,
      (ctx) => (entry as RegisteredTool).adapter.execute(toolId, input, ctx),
      meta,
    )

    for (const artifact of result.artifacts ?? []) {
      try {
        addArtifact({
          jobId: job.id,
          taskId: meta.taskId,
          path: artifact.path,
          kind: artifact.kind,
          mime: artifact.mime,
          size: statSync(artifact.path).size,
        })
      } catch {
        // 成果文件统计失败不影响工具结果
      }
    }

    audit({
      taskId: meta.taskId ?? null,
      actor: 'system',
      action: `tool.run:${toolId}`,
      target: toolId,
      params,
      approval: manifest.requiresApproval ? 'user' : 'not_required',
      result: result.ok ? 'ok' : `failed: ${result.error?.message ?? result.summary}`,
    })

    return { job, result }
  }
}
