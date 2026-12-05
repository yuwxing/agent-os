import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FFmpegAdapter } from '../adapters/ffmpegAdapter'
import { createPathPolicy } from '../pathPolicy'
import type { AdapterContext } from '../types'
import type { ProcessOptions, ProcessResult } from '../processRunner'

let root = ''
let workspace = ''

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'agent-os-ffmpeg-src-'))
  workspace = mkdtempSync(join(tmpdir(), 'agent-os-ffmpeg-out-'))
  writeFileSync(join(root, 'video.mp4'), 'fake video')
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
  rmSync(workspace, { recursive: true, force: true })
})

function context(): AdapterContext {
  return {
    jobId: 'job-ffmpeg',
    workspace,
    signal: new AbortController().signal,
    progress: () => undefined,
    log: () => undefined,
  }
}

function fakeRunner(seen: ProcessOptions[] = []): (options: ProcessOptions) => Promise<ProcessResult> {
  return async (options) => {
    seen.push(options)
    if (options.command.includes('ffprobe')) {
      return {
        exitCode: 0,
        stdout: JSON.stringify({ format: { duration: '12.5' }, streams: [] }),
        stderr: '',
        timedOut: false,
        cancelled: false,
      }
    }
    const output = options.args[options.args.length - 1]
    if (output && !output.startsWith('-')) writeFileSync(output, 'fake output')
    return { exitCode: 0, stdout: '', stderr: '', timedOut: false, cancelled: false }
  }
}

describe('FFmpegAdapter', () => {
  it('probes media information', async () => {
    const adapter = new FFmpegAdapter(() => createPathPolicy(root, []), fakeRunner(), 'ffmpeg', 'ffprobe')
    const result = await adapter.execute('ffmpeg.probe', { file: join(root, 'video.mp4') }, context())
    expect(result.ok).toBe(true)
    expect((result.data as { format?: { duration?: string } }).format?.duration).toBe('12.5')
  })

  it('converts media and returns an artifact', async () => {
    const seen: ProcessOptions[] = []
    const adapter = new FFmpegAdapter(
      () => createPathPolicy(root, []),
      fakeRunner(seen),
      'ffmpeg',
      'ffprobe',
    )
    const result = await adapter.execute(
      'ffmpeg.convert',
      { file: join(root, 'video.mp4'), format: 'mp4' },
      context(),
    )
    expect(result.ok).toBe(true)
    expect(result.artifacts?.[0]?.path.endsWith('video-converted.mp4')).toBe(true)
    expect(seen.some((options) => options.args.includes('-i'))).toBe(true)
  })

  it('trims media with start and duration', async () => {
    const seen: ProcessOptions[] = []
    const adapter = new FFmpegAdapter(
      () => createPathPolicy(root, []),
      fakeRunner(seen),
      'ffmpeg',
      'ffprobe',
    )
    const result = await adapter.execute(
      'ffmpeg.trim',
      { file: join(root, 'video.mp4'), start: '00:00:10', duration: '00:00:30' },
      context(),
    )
    expect(result.ok).toBe(true)
    const convert = seen.find((options) => options.args.includes('-ss'))
    expect(convert?.args).toContain('-ss')
    expect(convert?.args).toContain('-t')
  })

  it('rejects paths outside the granted folder', async () => {
    const adapter = new FFmpegAdapter(
      () => createPathPolicy(workspace, []),
      fakeRunner(),
      'ffmpeg',
      'ffprobe',
    )
    await expect(
      adapter.execute('ffmpeg.probe', { file: join(root, 'video.mp4') }, context()),
    ).rejects.toThrow('授权')
  })
})
