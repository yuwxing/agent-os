import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import type { DualAiStatus } from '../../shared/types'
import { errorMessage, getBridge } from '../lib/api'

type DualAiTab = 'chat' | 'life'

export function DualAiPage({ initialPage = 'chat' }: { initialPage?: DualAiTab }) {
  const [status, setStatus] = useState<DualAiStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [frameKey, setFrameKey] = useState(0)

  const start = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await getBridge().ensureDualAi()
      setStatus(result)
      setFrameKey((key) => key + 1)
      if (!result.running) setError(result.error || '助手后端没有启动。')
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void start()
  }, [start])

  const url = status?.running ? `${status.url}/?embed=app&page=${initialPage}&v=6` : ''

  if (loading && !status?.running) {
    return (
      <div className="flex h-full items-center justify-center text-slate-500">
        <Loader2 size={20} className="animate-spin" />
        <span className="ml-2 text-sm">正在启动助手…</span>
      </div>
    )
  }

  if (status?.running && url) {
    return (
      <iframe
        key={frameKey}
        title="Agent OS 助手"
        src={url}
        className="h-full w-full border-0 bg-white"
      />
    )
  }

  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
        <AlertTriangle size={22} />
      </span>
      <p className="text-sm font-semibold text-slate-900">助手没有启动</p>
      <p className="max-w-xl text-xs leading-relaxed text-slate-500">
        {error || '请确认 D:\\AI-OS\\agent-os-dual 存在，并已安装 fastapi、uvicorn。'}
      </p>
      <button
        onClick={() => void start()}
        className="rounded-full bg-[var(--aos-accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--aos-accent-dark)]"
      >
        重试启动
      </button>
    </div>
  )
}
