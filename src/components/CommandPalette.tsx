import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Sparkles, X } from 'lucide-react'

export function CommandPalette({
  open,
  onClose,
  onSubmit,
  busy,
  modeText,
  error,
}: {
  open: boolean
  onClose: () => void
  onSubmit: (goal: string) => void
  busy: boolean
  modeText: string
  error: string
}) {
  const [text, setText] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!open) return
    setText('')
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30)
    return () => window.clearTimeout(timer)
  }, [open])

  if (!open) return null

  function submit() {
    const goal = text.trim()
    if (!goal || busy) return
    onSubmit(goal)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/30 px-4 pt-24 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-2xl rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Sparkles size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900">Agent Command</p>
            <p className="text-xs text-slate-500">说出目标，先生成计划，再由你确认。</p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
            {modeText}
          </span>
          <button onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100">
            <X size={18} />
          </button>
        </div>

        <textarea
          ref={inputRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              submit()
            }
            if (event.key === 'Escape') onClose()
          }}
          rows={4}
          placeholder="例如：帮我把桌面上的工作资料按类型整理，先给我一个方案。"
          className="w-full resize-none px-5 py-4 text-base text-slate-900 outline-none placeholder:text-slate-400"
        />

        {error && (
          <div className="mx-5 mb-3 rounded-xl bg-rose-50 px-3 py-2 text-xs leading-relaxed text-rose-700">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3">
          <p className="text-xs text-slate-400">Enter 提交 · Shift+Enter 换行</p>
          <button
            onClick={submit}
            disabled={busy || !text.trim()}
            className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? '正在规划…' : '生成任务计划'}
            <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </div>
  )
}
