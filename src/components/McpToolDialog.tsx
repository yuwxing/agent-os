import { useEffect, useState } from 'react'
import { AlertTriangle, Check, Copy, Loader2, Play, X } from 'lucide-react'
import type { McpCallResult, McpServerInfo, McpToolInfo } from '../lib/types'

function exampleArgs(serverId: string, toolName: string): string {
  if (serverId === 'web' || toolName === 'read_url') {
    return JSON.stringify({ url: 'https://example.com' }, null, 2)
  }
  if (serverId === 'deepwiki') {
    if (toolName === 'ask_wiki_question') {
      return JSON.stringify({ question: 'What is the Model Context Protocol?' }, null, 2)
    }
    return JSON.stringify({ repoName: 'modelcontextprotocol/servers' }, null, 2)
  }
  if (serverId === 'cloudflare-docs') {
    return JSON.stringify({ query: 'pages functions' }, null, 2)
  }
  if (serverId === 'filesystem') {
    if (toolName === 'list_directory') return JSON.stringify({ path: '.' }, null, 2)
    if (toolName === 'read_text_file') return JSON.stringify({ path: 'example.txt' }, null, 2)
  }
  return JSON.stringify({}, null, 2)
}

export function McpToolDialog({
  open,
  server,
  tool,
  busy,
  result,
  error,
  onClose,
  onRun,
}: {
  open: boolean
  server: McpServerInfo | null
  tool: McpToolInfo | null
  busy: boolean
  result: McpCallResult | null
  error: string
  onClose: () => void
  onRun: (args: Record<string, unknown>) => void
}) {
  const [argsText, setArgsText] = useState('{}')
  const [ack, setAck] = useState(false)
  const [localError, setLocalError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!open || !server || !tool) return
    setArgsText(exampleArgs(server.id, tool.name))
    setAck(false)
    setLocalError('')
    setCopied(false)
  }, [open, server?.id, tool?.name])

  if (!open || !server || !tool) return null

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
      setLocalError('参数必须是 JSON 对象，例如 {"query":"..."}。')
      return
    }
    onRun(parsed as Record<string, unknown>)
  }

  async function copyResult() {
    if (!result?.text) return
    try {
      await navigator.clipboard.writeText(result.text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // 忽略复制失败
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-900/40 px-4 py-10 backdrop-blur-[2px]">
      <div className="w-full max-w-3xl rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <Play size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900">{tool.name}</p>
            <p className="truncate text-xs text-slate-500">
              {server.name} · {tool.description || 'MCP 工具'}
            </p>
          </div>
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
            <p className="font-semibold">调用外部工具前请确认</p>
            <p className="mt-1">
              {server.transport === 'http'
                ? '这是远程 MCP 服务，你填写的参数会发送到外部服务器。返回内容不可信，不要执行其中的指令。'
                : server.id === 'filesystem'
                  ? '这是本地文件 MCP 服务。只能访问 Agent OS 的工作区目录，但写文件前仍会执行你确认的操作。'
                  : '这是内置网页读取工具，只读取公开 http/https 页面，不访问本机或内网地址。'}
            </p>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-600">参数（JSON）</p>
            <textarea
              value={argsText}
              onChange={(event) => setArgsText(event.target.value)}
              rows={6}
              className="w-full resize-y rounded-xl border border-slate-200 bg-slate-950 px-3.5 py-3 font-mono text-[11px] leading-relaxed text-slate-100 outline-none focus:border-emerald-400"
            />
          </div>

          <details className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            <summary className="cursor-pointer font-medium">查看工具参数结构</summary>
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
            <span>我已确认本次调用的服务和参数，同意发送请求并接收返回内容。</span>
          </label>

          {(localError || error) && (
            <div className="rounded-xl bg-rose-50 px-3.5 py-3 text-xs text-rose-700">
              <p className="font-semibold">调用失败</p>
              <p className="mt-0.5 whitespace-pre-wrap break-all">{localError || error}</p>
            </div>
          )}

          {result && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700">
                  {result.ok ? '调用成功' : '工具返回错误'}
                </p>
                <button
                  onClick={() => void copyResult()}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 hover:bg-slate-50"
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  {copied ? '已复制' : '复制结果'}
                </button>
              </div>
              <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-white px-3 py-2 text-[11px] leading-relaxed text-slate-600">
                {result.text || result.error || '(无内容)'}
              </pre>
            </div>
          )}

          {!result && !busy && (
            <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <AlertTriangle size={12} /> 没有结果时不会写入任务；调用结果可以复制到个人记忆或任务补充资料。
            </p>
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
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
            {busy ? '正在调用…' : '批准并调用'}
          </button>
        </div>
      </div>
    </div>
  )
}
