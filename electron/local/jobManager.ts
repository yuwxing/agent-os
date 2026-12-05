import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { JobInfo, ToolResult } from '../../shared/types'
import {
  addJobEvent,
  cancelJob,
  createJob,
  failJob,
  finishJob,
  listJobs,
  updateJobProgress,
} from './repository'
import type { AdapterContext } from './types'

export interface JobStore {
  createJob(input: {
    taskId?: string | null
    stepId?: string | null
    toolId: string
    input: unknown
  }): JobInfo
  updateJobProgress(id: string, progress: number, message?: string): void
  finishJob(id: string, result: ToolResult, startedAtMs: number): JobInfo
  failJob(id: string, message: string, startedAtMs: number): JobInfo
  cancelJob(id: string): JobInfo
  listJobs(limit?: number): JobInfo[]
  addJobEvent(jobId: string, level: 'info' | 'warn' | 'error', message: string, data?: unknown): void
}

const defaultStore: JobStore = {
  createJob,
  updateJobProgress,
  finishJob,
  failJob,
  cancelJob,
  listJobs,
  addJobEvent,
}

export class JobManager {
  private active = new Map<string, AbortController>()

  constructor(
    private store: JobStore = defaultStore,
    private workspaceRoot = join(tmpdir(), 'agent-os-jobs'),
  ) {}

  async run(
    toolId: string,
    input: Record<string, unknown>,
    execute: (ctx: AdapterContext) => Promise<ToolResult>,
    meta: { taskId?: string | null; stepId?: string | null } = {},
  ): Promise<{ job: JobInfo; result: ToolResult }> {
    const job = this.store.createJob({
      taskId: meta.taskId,
      stepId: meta.stepId,
      toolId,
      input,
    })
    const controller = new AbortController()
    this.active.set(job.id, controller)
    const startedAt = Date.now()
    const jobWorkspace = join(this.workspaceRoot, job.id)
    mkdirSync(jobWorkspace, { recursive: true })
    const ctx: AdapterContext = {
      jobId: job.id,
      taskId: meta.taskId,
      stepId: meta.stepId,
      workspace: jobWorkspace,
      signal: controller.signal,
      progress: (value, message) => this.store.updateJobProgress(job.id, value, message),
      log: (message, data) => this.store.addJobEvent(job.id, 'info', message, data),
    }

    try {
      const result = await execute(ctx)
      const finished = this.store.finishJob(job.id, result, startedAt)
      return { job: finished, result }
    } catch (error) {
      const message = error instanceof Error ? error.message : '任务执行失败'
      const retryable = /timeout|timed out|etimedout|econnreset|econnrefused|429|503|temporarily|aborted/i.test(
        message,
      )
      const failed = this.store.failJob(job.id, message, startedAt)
      return {
        job: failed,
        result: {
          ok: false,
          summary: message,
          error: {
            code: retryable ? 'transient_error' : 'adapter_error',
            message,
            retryable,
          },
        },
      }
    } finally {
      this.active.delete(job.id)
    }
  }

  list(limit = 50): JobInfo[] {
    return this.store.listJobs(limit)
  }

  cancel(jobId: string): JobInfo {
    const controller = this.active.get(jobId)
    if (controller) controller.abort()
    return this.store.cancelJob(jobId)
  }
}
