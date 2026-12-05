import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { VideoAdapter } from '../adapters/videoAdapter'
import type { AdapterContext } from '../types'
import type { ProcessOptions, ProcessResult } from '../processRunner'

let workspace = ''

beforeEach(() => {
  workspace = mkdtempSync(join(tmpdir(), 'agent-os-video-'))
})

afterEach(() => {
  rmSync(workspace, { recursive: true, force: true })
})

function context(): AdapterContext {
  return {
    jobId: 'job-video',
    workspace,
    signal: new AbortController().signal,
    progress: () => undefined,
    log: () => undefined,
  }
}

function fakeRunner(seen: Array<Record<string, unknown>> = []) {
  return async (options: ProcessOptions): Promise<ProcessResult> => {
    const request = JSON.parse(readFileSync(options.args[1], 'utf8')) as Record<string, unknown>
    seen.push(request)
    writeFileSync(String(request.output), 'fake mp4')
    return { exitCode: 0, stdout: '', stderr: '', timedOut: false, cancelled: false }
  }
}

describe('VideoAdapter', () => {
  it('declares the weather video tool', () => {
    const adapter = new VideoAdapter(fakeRunner(), 'python')
    expect(adapter.tools().map((tool) => tool.toolId)).toEqual(['video.weather'])
  })

  it('runs the weather renderer and returns an MP4 artifact', async () => {
    const seen: Array<Record<string, unknown>> = []
    const adapter = new VideoAdapter(fakeRunner(seen), 'python')
    const result = await adapter.execute(
      'video.weather',
      { city: '汕头', outputName: 'weather-shantou.mp4' },
      context(),
    )
    expect(result.ok).toBe(true)
    expect(result.artifacts?.[0]?.path.endsWith('weather-shantou.mp4')).toBe(true)
    expect(existsSync(result.artifacts?.[0]?.path ?? '')).toBe(true)
    expect(seen[0]?.city).toBe('汕头')
  })

  it('requires a city', async () => {
    const adapter = new VideoAdapter(fakeRunner(), 'python')
    await expect(adapter.execute('video.weather', {}, context())).rejects.toThrow('城市')
  })
})
