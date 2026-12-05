import { useEffect, useState } from 'react'
import { AlertTriangle, Check, Copy, ExternalLink, Loader2, Play, X } from 'lucide-react'
import type { ToolManifest, ToolRunResponse } from '../lib/types'

function exampleArgs(tool: ToolManifest): string {
  if (tool.toolId === 'video.weather') {
    return JSON.stringify({ city: '汕头', outputName: 'weather-shantou.mp4' }, null, 2)
  }
  if (tool.toolId === 'edge.open-url') {
    return JSON.stringify({ url: 'https://example.com' }, null, 2)
  }
  if (tool.toolId === 'edge.extract-text') {
    return JSON.stringify({ url: 'https://example.com' }, null, 2)
  }
  if (tool.toolId === 'edge.screenshot') {
    return JSON.stringify({ url: 'https://example.com' }, null, 2)
  }
  if (tool.toolId === 'edge.click') {
    return JSON.stringify({ selector: 'a' }, null, 2)
  }
  if (tool.toolId === 'edge.fill') {
    return JSON.stringify({ selector: 'input[name=q]', value: 'Agent OS' }, null, 2)
  }
  if (tool.toolId === 'office.word.create') {
    return JSON.stringify(
      { title: '测试文档', content: '这是 Agent OS 生成的正文。', outputName: 'document.docx' },
      null,
      2,
    )
  }
  if (tool.toolId === 'office.word.fill-template') {
    return JSON.stringify(
      {
        template: 'C:\\Users\\user\\Documents\\template.docx',
        replacements: { '{{姓名}}': '张三', '{{日期}}': '2026-11-24' },
        outputName: 'filled.docx',
      },
      null,
      2,
    )
  }
  if (tool.toolId === 'office.word.export-pdf') {
    return JSON.stringify({ file: 'C:\\Users\\user\\Documents\\example.docx' }, null, 2)
  }
  if (tool.toolId === 'office.excel.create') {
    return JSON.stringify(
      {
        sheetName: '成绩',
        rows: [
          ['姓名', '分数'],
          ['张三', '90'],
          ['李四', '85'],
        ],
        outputName: 'grades.xlsx',
      },
      null,
      2,
    )
  }
  if (tool.toolId === 'office.excel.read-range') {
    return JSON.stringify({ file: 'C:\\Users\\user\\Documents\\grades.xlsx', sheet: '成绩' }, null, 2)
  }
  if (tool.toolId === 'office.ppt.create') {
    return JSON.stringify(
      {
        title: '今日汇报',
        slides: [
          { title: '本周进展', bullets: ['完成任务 A', '完成任务 B'] },
          { title: '下一步', bullets: ['继续推进任务 C'] },
        ],
        outputName: 'slides.pptx',
      },
      null,
      2,
    )
  }
  if (tool.toolId === 'office.ppt.export-pdf') {
    return JSON.stringify({ file: 'C:\\Users\\user\\Documents\\slides.pptx' }, null, 2)
  }
  if (tool.toolId.startsWith('libreoffice.')) {
    return JSON.stringify({ file: 'C:\\Users\\user\\Documents\\example.docx' }, null, 2)
  }
  if (tool.toolId === 'ffmpeg.probe') {
    return JSON.stringify({ file: 'C:\\Users\\user\\Videos\\example.mp4' }, null, 2)
  }
  if (tool.toolId === 'ffmpeg.convert') {
    return JSON.stringify({ file: 'C:\\Users\\user\\Videos\\example.mp4', format: 'mp4' }, null, 2)
  }
  if (tool.toolId === 'ffmpeg.trim') {
    return JSON.stringify(
      {
        file: 'C:\\Users\\user\\Videos\\example.mp4',
        start: '00:00:10',
        duration: '00:00:30',
      },
      null,
      2,
    )
  }
  if (tool.toolId === 'ffmpeg.extract-audio') {
    return JSON.stringify({ file: 'C:\\Users\\user\\Videos\\example.mp4', format: 'mp3' }, null, 2)
  }
  if (tool.toolId === 'ffmpeg.thumbnail') {
    return JSON.stringify({ file: 'C:\\Users\\user\\Videos\\example.mp4', time: '00:00:05' }, null, 2)
  }
  if (tool.toolId.startsWith('explorer.')) {
    return JSON.stringify({ path: 'C:\\Users\\user\\Documents' }, null, 2)
  }
  return JSON.stringify({}, null, 2)
}

export function LocalToolDialog({
  open,
  tool,
  busy,
  response,
  error,
  onClose,
  onRun,
  onOpenArtifact,
  onRevealArtifact,
}: {
  open: boolean
  tool: ToolManifest | null
  busy: boolean
  response: ToolRunResponse | null
  error: string
  onClose: () => void
  onRun: (args: Record<string, unknown>) => void
  onOpenArtifact: (path: string) => void
  onRevealArtifact: (path: string) => void
}) {
  const [argsText, setArgsText] = useState('{}')
  const [ack, setAck] = useState(false)
  const [localError, setLocalError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!open || !tool) return
    setArgsText(exampleArgs(tool))
    setAck(false)
    setLocalError('')
    setCopied(false)
  }, [open, tool?.toolId])

  if (!open || !tool) return null

  function run() {
    setLocalError('')
    let parsed: unknown
    try {
      parsed = JSON.parse(argsText || '{}')
    } catch {
      setLocalError('参数不是合法 JSON，请检查引号、逗号和括号。')
      return
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setLocalError('参数必须是 JSON 对象。')
      return
    }
    onRun(parsed as Record<string, unknown>)
  }

  async function copyResult() {
    const text = response?.result.summary ?? ''
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // ignore
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-900/40 px-4 py-10 backdrop-blur-[2px]">
      <div className="w-full max-w-3xl rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Play size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900">{tool.name}</p>
            <p className="truncate text-xs text-slate-500">
              {tool.appId} · {tool.description}
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] text-slate-600">
            Level {tool.permissionLevel}
          </span>
          <button
            onClick={onClose}
            disabled={busy}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-800">
            <p className="font-semibold">本地工具调用</p>
            <p className="mt-1">
              工具会在你的电脑上读取文件并生成新文件。请确认参数中的路径是你授权的工作区或文件夹。
            </p>
            <p className="mt-1">副作用：{tool.sideEffects.join('、') || '无'}。</p>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-600">参数（JSON）</p>
            <textarea
              value={argsText}
              onChange={(event) => setArgsText(event.target.value)}
              rows={7}
              className="w-full resize-y rounded-xl border border-slate-200 bg-slate-950 px-3.5 py-3 font-mono text-[11px] leading-relaxed text-slate-100 outline-none focus:border-blue-400"
            />
          </div>

          <details className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            <summary className="cursor-pointer font-medium">查看参数结构</summary>
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words text-[11px]">
              {JSON.stringify(tool.inputSchema, null, 2)}
            </pre>
          </details>

          <label className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-3 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={ack}
              onChange={(event) => setAck(event.target.checked)}
              className="mt-0.5"
            />
            <span>我确认这次工具调用，并知道它会读取/生成文件。</span>
          </label>

          {(localError || error) && (
            <div className="rounded-xl bg-rose-50 px-3.5 py-3 text-xs text-rose-700">
              <p className="font-semibold">调用失败</p>
              <p className="mt-0.5 whitespace-pre-wrap break-all">{localError || error}</p>
            </div>
          )}

          {response && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${
                    response.result.ok ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {response.result.ok ? <Check size={13} /> : <AlertTriangle size={13} />}
                  {response.result.ok ? '执行成功' : '执行失败'}
                </span>
                <span className="text-slate-500">Job {response.job.status} · {response.job.durationMs} ms</span>
                <button
                  onClick={() => void copyResult()}
                  className="ml-auto inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 hover:bg-slate-50"
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  {copied ? '已复制' : '复制摘要'}
                </button>
              </div>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-white px-3 py-2 text-[11px] leading-relaxed text-slate-600">
                {response.result.summary}
              </pre>
              {response.result.data !== undefined && (
                <details className="rounded-lg bg-white px-3 py-2 text-[11px] text-slate-600">
                  <summary className="cursor-pointer font-medium">查看返回数据</summary>
                  <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words">
                    {JSON.stringify(response.result.data, null, 2)}
                  </pre>
                </details>
              )}
              {response.result.artifacts && response.result.artifacts.length > 0 && (
                <div>
                  <p className="mb-2 text-[11px] font-semibold text-slate-600">成果文件</p>
                  <div className="space-y-1.5">
                    {response.result.artifacts.map((artifact) => (
                      <div
                        key={artifact.path}
                        className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                      >
                        <span className="min-w-0 flex-1 truncate text-[11px] text-slate-600" title={artifact.path}>
                          {artifact.path}
                        </span>
                        <button
                          onClick={() => onOpenArtifact(artifact.path)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 px-2 py-1 text-[10px] text-slate-600 hover:bg-slate-50"
                        >
                          <ExternalLink size={11} /> 打开
                        </button>
                        <button
                          onClick={() => onRevealArtifact(artifact.path)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 px-2 py-1 text-[10px] text-slate-600 hover:bg-slate-50"
                        >
                          定位
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <button
            onClick={onClose}
            disabled={busy}
            className="rounded-full border border-slate-300 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            关闭
          </button>
          <button
            onClick={run}
            disabled={busy || !ack}
            className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
            {busy ? '正在执行…' : '批准并运行'}
          </button>
        </div>
      </div>
    </div>
  )
}
