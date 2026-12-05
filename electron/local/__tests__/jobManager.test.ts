import { describe, expect, it } from 'vitest'
import type { JobInfo, ToolResult } from '../../../shared/types'
import { JobManager, type JobStore } from '../jobManager'

function createFakeStore() {
  const jobs = new Map<string, JobInfo>()
  const events: string[] = []
  let counter = 0
  const store: JobStore = {
    createJob(input) {
      counter += 1
      const job: JobInfo = {
        id: `job-${counter}`,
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
    updateJobProgress(id, progress, message) {
      const job = jobs.get(id)
      if (job) {
        job.progress = progress
        job.message = message ?? ''
        events.push(`${id}:${message ?? ''}`)
      }
    },
    finishJob(id, result: ToolResult) {
      const job = jobs.get(id) as JobInfo
      job.status = result.ok ? 'succeeded' : 'failed'
      job.progress = 100
      job.message = result.summary
      job.finishedAt = new Date().toISOString()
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
    addJobEvent(jobId, _level, message) {
      events.push(`${jobId}:${message}`)
    },
  }
  return { store, jobs, events }
}

describe('JobManager', () => {
  it('records progress and success', async () => {
    const { store, events } = createFakeStore()
    const manager = new JobManager(store)
    const { job, result } = await manager.run('test.echo', { text: 'hi' }, async (ctx) => {
      ctx.progress(50, 'half')
      return { ok: true, summary: 'done', data: { text: 'hi' } }
    })
    expect(result.ok).toBe(true)
    expect(job.status).toBe('succeeded')
    expect(job.progress).toBe(100)
    expect(events.some((event) => event.includes('half'))).toBe(true)
  })

  it('turns adapter errors into failed jobs', async () => {
    const { store } = createFakeStore()
    const manager = new JobManager(store)
    const { job, result } = await manager.run('test.fail', {}, async () => {
      throw new Error('boom')
    })
    expect(result.ok).toBe(false)
    expect(job.status).toBe('failed')
    expect(job.error).toContain('boom')
  })
})
