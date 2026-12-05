import { existsSync, statSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import type { ToolManifest, ToolResult } from '../../../shared/types'
import type { PathPolicy } from '../pathPolicy'
import { runProcess, type ProcessOptions, type ProcessResult } from '../processRunner'
import type { AdapterContext, LocalAdapter } from '../types'

const TOOLS: ToolManifest[] = [
  {
    toolId: 'ffmpeg.probe',
    appId: 'ffmpeg',
    name: '读取媒体信息',
    description: '读取音视频的时长、编码、分辨率等信息。',
    category: 'media',
    permissionLevel: 1,
    sideEffects: ['read', 'process'],
    requiresApproval: false,
    timeoutMs: 60000,
    producesArtifacts: false,
    supportsProgress: false,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: { file: { type: 'string' } },
      required: ['file'],
    },
  },
  {
    toolId: 'ffmpeg.convert',
    appId: 'ffmpeg',
    name: '转换媒体格式',
    description: '把音视频转成 mp4/webm/mp3/wav/gif。',
    category: 'media',
    permissionLevel: 2,
    sideEffects: ['read', 'write', 'process'],
    requiresApproval: true,
    timeoutMs: 600000,
    producesArtifacts: true,
    supportsProgress: true,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: {
        file: { type: 'string' },
        format: { type: 'string', enum: ['mp4', 'webm', 'mp3', 'wav', 'gif'] },
      },
      required: ['file', 'format'],
    },
  },
  {
    toolId: 'ffmpeg.trim',
    appId: 'ffmpeg',
    name: '裁剪音视频',
    description: '从指定时间开始截取一段音视频。',
    category: 'media',
    permissionLevel: 2,
    sideEffects: ['read', 'write', 'process'],
    requiresApproval: true,
    timeoutMs: 600000,
    producesArtifacts: true,
    supportsProgress: true,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: {
        file: { type: 'string' },
        start: { type: 'string', description: '开始时间，例如 00:00:10' },
        duration: { type: 'string', description: '持续时长，例如 00:00:30' },
      },
      required: ['file', 'start', 'duration'],
    },
  },
  {
    toolId: 'ffmpeg.extract-audio',
    appId: 'ffmpeg',
    name: '提取音频',
    description: '从视频中提取 mp3/wav/m4a 音频。',
    category: 'media',
    permissionLevel: 2,
    sideEffects: ['read', 'write', 'process'],
    requiresApproval: true,
    timeoutMs: 600000,
    producesArtifacts: true,
    supportsProgress: true,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: {
        file: { type: 'string' },
        format: { type: 'string', enum: ['mp3', 'wav', 'm4a'] },
      },
      required: ['file', 'format'],
    },
  },
  {
    toolId: 'ffmpeg.thumbnail',
    appId: 'ffmpeg',
    name: '截取视频封面',
    description: '在指定时间截取一帧 JPG 图片。',
    category: 'media',
    permissionLevel: 2,
    sideEffects: ['read', 'write', 'process'],
    requiresApproval: true,
    timeoutMs: 120000,
    producesArtifacts: true,
    supportsProgress: false,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: {
        file: { type: 'string' },
        time: { type: 'string', description: '截图时间，例如 00:00:05' },
      },
      required: ['file'],
    },
  },
]

const AUDIO_ARGS: Record<string, string[]> = {
  mp3: ['-vn', '-c:a', 'libmp3lame', '-q:a', '2'],
  wav: ['-vn', '-c:a', 'pcm_s16le'],
  m4a: ['-vn', '-c:a', 'aac'],
}

const VIDEO_ARGS: Record<string, string[]> = {
  mp4: ['-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-c:a', 'aac', '-movflags', '+faststart'],
  webm: ['-c:v', 'libvpx-vp9', '-c:a', 'libopus'],
  gif: ['-vf', 'fps=10,scale=w=640:h=-1:force_original_aspect_ratio=decrease', '-loop', '0'],
}

export class FFmpegAdapter implements LocalAdapter {
  readonly appId = 'ffmpeg'

  constructor(
    private policy: () => PathPolicy,
    private runner: (options: ProcessOptions) => Promise<ProcessResult> = runProcess,
    private ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg',
    private ffprobe = process.env.FFPROBE_PATH || 'ffprobe',
  ) {}

  tools(): ToolManifest[] {
    return TOOLS
  }

  async execute(
    toolId: string,
    input: Record<string, unknown>,
    ctx: AdapterContext,
  ): Promise<ToolResult> {
    const file = String(input.file ?? '').trim()
    if (!file) throw new Error('缺少媒体文件路径')
    const policy = this.policy()
    const safeFile = policy.assertAllowed(file, 'read')
    if (!existsSync(safeFile) || !statSync(safeFile).isFile()) throw new Error('媒体文件不存在')
    const ext = extname(safeFile)
    const base = basename(safeFile, ext)

    if (toolId === 'ffmpeg.probe') {
      ctx.progress(20, '正在读取媒体信息')
      const result = await this.runner({
        command: this.ffprobe,
        args: ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', safeFile],
        timeoutMs: 60000,
        signal: ctx.signal,
      })
      if (result.cancelled) throw new Error('读取已取消')
      if (result.exitCode !== 0) throw new Error(result.stderr || 'ffprobe 读取失败')
      let data: unknown = {}
      try {
        data = JSON.parse(result.stdout)
      } catch {
        data = { raw: result.stdout.slice(0, 2000) }
      }
      ctx.progress(100, '读取完成')
      return { ok: true, summary: '已读取媒体信息', data }
    }

    if (toolId === 'ffmpeg.convert') {
      const format = String(input.format ?? '').toLowerCase()
      const args = VIDEO_ARGS[format] ?? AUDIO_ARGS[format]
      if (!args) throw new Error('不支持的输出格式')
      const output = join(ctx.workspace, `${base}-converted.${format}`)
      return this.runMedia(ctx, safeFile, output, args, format)
    }

    if (toolId === 'ffmpeg.trim') {
      const start = String(input.start ?? '').trim()
      const duration = String(input.duration ?? '').trim()
      if (!start || !duration) throw new Error('缺少开始时间或时长')
      const output = join(ctx.workspace, `${base}-trimmed${ext}`)
      return this.runMedia(
        ctx,
        safeFile,
        output,
        ['-ss', start, '-t', duration, '-c', 'copy'],
        'media',
        true,
      )
    }

    if (toolId === 'ffmpeg.extract-audio') {
      const format = String(input.format ?? 'mp3').toLowerCase()
      const args = AUDIO_ARGS[format]
      if (!args) throw new Error('不支持的音频格式')
      const output = join(ctx.workspace, `${base}-audio.${format}`)
      return this.runMedia(ctx, safeFile, output, args, 'audio')
    }

    if (toolId === 'ffmpeg.thumbnail') {
      const time = String(input.time ?? '00:00:01').trim()
      const output = join(ctx.workspace, `${base}-thumb.jpg`)
      ctx.progress(20, '正在截取封面')
      const result = await this.runner({
        command: this.ffmpeg,
        args: ['-y', '-ss', time, '-i', safeFile, '-frames:v', '1', '-q:v', '2', output],
        timeoutMs: 120000,
        signal: ctx.signal,
      })
      if (result.cancelled) throw new Error('截图已取消')
      if (result.exitCode !== 0) throw new Error(result.stderr || 'ffmpeg 截图失败')
      ctx.progress(100, '封面已生成')
      return {
        ok: true,
        summary: `已生成封面：${output}`,
        artifacts: [{ path: output, kind: 'image', mime: 'image/jpeg' }],
        data: { output },
      }
    }

    throw new Error(`未知的 FFmpeg 工具：${toolId}`)
  }

  private async runMedia(
    ctx: AdapterContext,
    input: string,
    output: string,
    encodeArgs: string[],
    kind: 'media' | 'audio' | string,
    inputBeforeSs = false,
  ): Promise<ToolResult> {
    const args = inputBeforeSs
      ? ['-y', '-i', input, ...encodeArgs, output]
      : ['-y', '-i', input, ...encodeArgs, output]
    ctx.progress(10, '正在调用 FFmpeg')
    const result = await this.runner({
      command: this.ffmpeg,
      args,
      cwd: ctx.workspace,
      timeoutMs: 600000,
      signal: ctx.signal,
      onStdout: (chunk) => {
        if (chunk.includes('out_time_ms=')) {
          ctx.progress(50)
        }
      },
    })
    if (result.cancelled) throw new Error('处理已取消')
    if (result.timedOut) throw new Error('FFmpeg 处理超时')
    if (result.exitCode !== 0) throw new Error(result.stderr || 'ffmpeg 处理失败')
    if (!existsSync(output)) throw new Error('FFmpeg 没有生成输出文件')
    ctx.progress(100, '处理完成')
    const ext = extname(output).toLowerCase()
    const artifactKind =
      ['.mp3', '.wav', '.m4a'].includes(ext)
        ? 'audio'
        : ['.jpg', '.jpeg', '.png', '.gif'].includes(ext)
          ? 'image'
          : 'video'
    return {
      ok: true,
      summary: `已生成媒体文件：${output}`,
      artifacts: [{ path: output, kind: artifactKind }],
      data: { output },
    }
  }
}
