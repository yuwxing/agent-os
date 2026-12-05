import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ToolManifest, ToolResult } from '../../../shared/types'
import WEATHER_VIDEO_SCRIPT from '../helpers/weather_video.py?raw'
import { runProcess, type ProcessOptions, type ProcessResult } from '../processRunner'
import type { AdapterContext, LocalAdapter } from '../types'

const TOOLS: ToolManifest[] = [
  {
    toolId: 'video.weather',
    appId: 'video',
    name: '生成天气短视频',
    description: '按城市获取真实天气，生成竖屏天气短视频（画面、配音、轻音乐）。',
    category: 'media',
    permissionLevel: 2,
    sideEffects: ['network', 'write', 'process'],
    requiresApproval: true,
    timeoutMs: 600000,
    producesArtifacts: true,
    supportsProgress: true,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: {
        city: { type: 'string', description: '城市名，例如 汕头' },
        lat: { type: 'number', description: '可选；不确定城市坐标时留空自动查询' },
        lon: { type: 'number' },
        outputName: { type: 'string', description: '可选；默认 weather-城市-日期.mp4' },
      },
      required: ['city'],
    },
  },
]

function safeName(value: unknown, fallback: string): string {
  const raw = String(value ?? '').trim()
  if (!raw) return fallback
  const name = raw.replace(/[\\/:*?"<>|]/g, '-')
  return name.toLowerCase().endsWith('.mp4') ? name : `${name}.mp4`
}

export class VideoAdapter implements LocalAdapter {
  readonly appId = 'video'

  constructor(
    private runner: (options: ProcessOptions) => Promise<ProcessResult> = runProcess,
    private python = process.env.AGENT_OS_PYTHON || 'python',
  ) {}

  tools(): ToolManifest[] {
    return TOOLS
  }

  async execute(
    toolId: string,
    input: Record<string, unknown>,
    ctx: AdapterContext,
  ): Promise<ToolResult> {
    if (toolId !== 'video.weather') throw new Error(`未知的视频工具：${toolId}`)
    const city = String(input.city ?? '').trim()
    if (!city) throw new Error('缺少城市名')
    const output = join(ctx.workspace, safeName(input.outputName, `weather-${city}-${Date.now()}.mp4`))
    const helper = join(ctx.workspace, 'weather_video.py')
    const request = join(ctx.workspace, 'weather-request.json')
    writeFileSync(helper, WEATHER_VIDEO_SCRIPT, 'utf8')
    writeFileSync(
      request,
      JSON.stringify(
        {
          city,
          lat: input.lat === undefined || input.lat === '' ? undefined : Number(input.lat),
          lon: input.lon === undefined || input.lon === '' ? undefined : Number(input.lon),
          output,
        },
        null,
        2,
      ),
      'utf8',
    )

    ctx.progress(10, '正在获取天气并生成视频')
    const result = await this.runner({
      command: this.python,
      args: [helper, request],
      cwd: ctx.workspace,
      timeoutMs: 600000,
      signal: ctx.signal,
    })
    if (result.cancelled) throw new Error('视频生成已取消')
    if (result.timedOut) throw new Error('视频生成超时')
    if (result.exitCode !== 0) {
      throw new Error(`视频生成失败：${(result.stderr || result.stdout).slice(0, 800)}`)
    }
    if (!existsSync(output)) throw new Error('视频生成完成但没有找到输出文件')
    ctx.progress(100, '视频已生成')
    return {
      ok: true,
      summary: `天气短视频已生成：${output}`,
      artifacts: [{ path: output, kind: 'video', mime: 'video/mp4' }],
      data: { output },
    }
  }
}
