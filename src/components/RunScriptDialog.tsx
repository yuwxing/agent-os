import { useEffect, useState } from 'react'
import { AlertTriangle, Check, ExternalLink, Image as ImageIcon, Loader2, Play, X } from 'lucide-react'
import type { RunPythonResult } from '../lib/types'

export function RunScriptDialog({
  open,
  title,
  script,
  busy,
  result,
  error,
  onClose,
  onRun,
  onOpenImage,
}: {
  open: boolean
  title: string
  script: string
  busy: boolean
  result: RunPythonResult | null
  error: string
  onClose: () => void
  onRun: () => void
  onOpenImage: (path: string) => Promise<void>
}) {
  const [ack, setAck] = useState(false)

  useEffect(() => {
    if (open) setAck(false)
  }, [open, script])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-900/40 px-4 py-10 backdrop-blur-[2px]">
      <div className="w-full max-w-3xl rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <AlertTriangle size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900">运行 Python 脚本</p>
            <p className="truncate text-xs text-slate-500">{title}</p>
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
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs leading-relaxed text-rose-700">
            <p className="font-semibold">高风险操作，需要你逐次确认</p>
            <p className="mt-1">
              这段脚本会以你的 Windows 用户权限在本机运行，可以读写文件、访问网络。Agent OS 无法限制脚本内部行为。请先阅读完整代码，确认来源和用途后再运行。
            </p>
            <p className="mt-1">
              代码会保存到工作区并执行，最长 {120} 秒；PIL 脚本应保存 PNG 后自动退出。tkinter 窗口可能一直运行直到超时。
            </p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-600">完整脚本</p>
              <span className="text-[11px] text-slate-400">{script.length} 字符</span>
            </div>
            <pre className="max-h-72 overflow-auto rounded-xl border border-slate-200 bg-slate-950 px-3.5 py-3 text-[11px] leading-relaxed text-slate-100">
              {script}
            </pre>
          </div>

          <label className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-3 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={ack}
              onChange={(event) => setAck(event.target.checked)}
              className="mt-0.5"
            />
            <span>我已阅读上面的完整脚本，理解它会以我的用户权限运行，并同意本次执行。</span>
          </label>

          {error && (
            <div className="rounded-xl bg-rose-50 px-3.5 py-3 text-xs text-rose-700">
              <p className="font-semibold">执行失败</p>
              <p className="mt-0.5 whitespace-pre-wrap break-all">{error}</p>
            </div>
          )}

          {result && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${
                    result.ok ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {result.ok ? <Check size={13} /> : <AlertTriangle size={13} />}
                  {result.ok ? '执行成功' : result.timedOut ? '执行超时' : '执行失败'}
                </span>
                <span className="text-slate-500">退出码：{result.exitCode ?? '未知'}</span>
                <span className="truncate text-slate-400">脚本：{result.scriptPath}</span>
              </div>

              {result.stdout.trim() && (
                <div>
                  <p className="text-[11px] font-semibold text-slate-600">stdout</p>
                  <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-white px-3 py-2 text-[11px] text-slate-600">
                    {result.stdout}
                  </pre>
                </div>
              )}
              {result.stderr.trim() && (
                <div>
                  <p className="text-[11px] font-semibold text-rose-600">stderr</p>
                  <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-white px-3 py-2 text-[11px] text-rose-600">
                    {result.stderr}
                  </pre>
                </div>
              )}

              {result.images.length > 0 && (
                <div>
                  <p className="mb-2 text-[11px] font-semibold text-slate-600">生成图片</p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {result.images.map((image) => (
                      <div key={image.path} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
                          <span className="truncate text-[11px] text-slate-600">{image.name}</span>
                          <button
                            onClick={() => void onOpenImage(image.path)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 px-2 py-1 text-[10px] text-slate-600 hover:bg-slate-50"
                          >
                            <ExternalLink size={11} /> 在屏幕打开
                          </button>
                        </div>
                        <img src={image.dataUrl} alt={image.name} className="max-h-64 w-full object-contain" />
                        <p className="px-3 py-1.5 text-[10px] text-slate-400">
                          {image.width || '?'}×{image.height || '?'} · {Math.round(image.size / 1024)} KB · 非空白：
                          {image.nonBlank ? '是' : '否'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {result.images.length === 0 && result.ok && (
                <p className="flex items-center gap-1.5 text-[11px] text-amber-700">
                  <ImageIcon size={13} /> 脚本执行成功，但没有检测到新生成的图片。
                </p>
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
            onClick={onRun}
            disabled={busy || !ack}
            className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
            {busy ? '正在运行…' : '批准并运行'}
          </button>
        </div>
      </div>
    </div>
  )
}
