import { describe, expect, it, vi } from 'vitest'
import type { JobInfo, ToolManifest, ToolResult } from '../../../shared/types'
import { AdapterRegistry } from '../adapterRegistry'
import { JobManager, type JobStore } from '../jobManager'
import { PermissionManager } from '../permissionManager'
import { ToolRegistry } from '../toolRegistry'
import type { LocalAdapter } from '../types'

function manifest(toolId: string, appId = 'test'): ToolManifest {
  return {
    toolId,
    appId,
    name: toolId,
    description: 'test tool',
    category: 'system',
    permissionLevel: 2,
    sideEffects: ['process'],
    requiresApproval: true,
    timeoutMs: 10000,
    producesArtifacts: false,
    supportsProgress: false,
    supportsCancel: false,
  }
}

function createJobs() {
  const jobs = new Map<string, JobInfo>()
  let count = 0
  const store: JobStore = {
    createJob(input) {
      count += 1
      const job: JobInfo = {
        id: `job-${count}`,
        taskId: input.taskId ?? null,
        stepId: input.stepId ?? null,
        toolId: input.toolId,
        status: 'running',
        progress: 0,
        message: '',
        error: '',
        startedAt: new Date().toISOString(),
        finishedAt: '',
        durationMs: 0,
      }
      jobs.set(job.id, job)
      return job
    },
    updateJobProgress(id, progress) {
      const job = jobs.get(id)
      if (job) job.progress = progress
    },
    finishJob(id, result: ToolResult) {
      const job = jobs.get(id) as JobInfo
      job.status = result.ok ? 'succeeded' : 'failed'
      job.progress = 100
      return job
    },
    failJob(id, message) {
      const job = jobs.get(id) as JobInfo
      job.status = 'failed'
      job.error = message
      return job
    },
    cancelJob(id) {
      const job = jobs.get(id) as JobInfo
      job.status = 'cancelled'
      return job
    },
    listJobs() {
      return [...jobs.values()]
    },
    addJobEvent() {
      // no-op
    },
  }
  return new JobManager(store)
}

function adapterWith(tools: ToolManifest[]): LocalAdapter {
  return {
    appId: tools[0]?.appId ?? 'test',
    tools: () => tools,
    execute: async (toolId) => ({ ok: true, summary: `ran ${toolId}` }),
  }
}

describe('ToolRegistry', () => {
  it('requires approval and runs through the job manager', async () => {
    const adapters = new AdapterRegistry()
    adapters.register(adapterWith([manifest('test.echo')]))
    const audit = vi.fn()
    const registry = new ToolRegistry(adapters, createJobs(), new PermissionManager(), {
      persist: () => undefined,
      audit,
    })
    registry.sync()

    await expect(registry.run('test.echo', { a: 1 }, false)).rejects.toThrow('确认')
    const { job, result } = await registry.run('test.echo', { a: 1 }, true)
    expect(result.ok).toBe(true)
    expect(job.status).toBe('succeeded')
    expect(audit).toHaveBeenCalled()
  })

  it('rejects duplicate tool ids', () => {
    const adapters = new AdapterRegistry()
    adapters.register(adapterWith([manifest('test.same')]))
    adapters.register({ ...adapterWith([manifest('test.same', 'test2')]), appId: 'test2' })
    const registry = new ToolRegistry(adapters, createJobs(), new PermissionManager(), {
      persist: () => undefined,
      audit: () => undefined,
    })
    expect(() => registry.sync()).toThrow('重复')
  })
})
