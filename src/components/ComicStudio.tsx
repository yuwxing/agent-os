import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Clapperboard,
  FolderOpen,
  Loader2,
  Play,
  RefreshCw,
} from 'lucide-react'
import type { ComicProjectInfo } from '../lib/types'
import { errorMessage, getBridge } from '../lib/api'

const STAGE_LABELS: Record<string, string> = {
  script: '剧本',
  storyboard: '分镜',
  characters: '人物',
  scenes: '场景',
  prepare: '准备',
  frames: '画面',
  voice: '配音',
  music: '配乐',
  clips: '镜头',
  assembly: '剪辑',
  qc: '质检',
  done: '完成',
}

function sizeText(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function ComicStudio({
  comic,
  onRefresh,
  onOpen,
}: {
  comic: ComicProjectInfo
  onRefresh: () => void
  onOpen?: () => void
}) {
  const [info, setInfo] = useState(comic)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setInfo(comic)
  }, [comic])

  useEffect(() => {
    if (!busy) return
    const timer = window.setInterval(() => {
      void getBridge()
        .comicStatus()
        .then((next) => setInfo(next))
        .catch(() => undefined)
    }, 2000)
    return () => window.clearInterval(timer)
  }, [busy])

  const stages = info.stages.filter((stage) => STAGE_LABELS[stage.name])
  const doneStages = stages.filter((stage) => stage.status === 'completed').length
  const progress = stages.length > 0 ? Math.round((doneStages / stages.length) * 100) : 0
  const active = stages.find((stage) => stage.status === 'running')
  const failed = stages.find((stage) => stage.status === 'failed')
  const statusText = busy || info.running
    ? active
      ? `正在${STAGE_LABELS[active.name] ?? active.name}`
      : '生成中'
    : failed
      ? '需要重试'
      : info.qcOk
        ? 'QC 通过'
        : '就绪'

  async function run() {
    if (busy) return
    if (info.outputExists && !window.confirm('重新生成会覆盖当前成片，继续吗？')) return
    setBusy(true)
    setError('')
    try {
      const next = await getBridge().runComic()
      setInfo(next)
      onRefresh()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  async function openProject() {
    try {
      await getBridge().openComicProject()
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  async function play() {
    try {
      await getBridge().openComicOutput()
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
          <Clapperboard size={21} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">AI 漫剧 · {info.title}</h3>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                info.qcOk && !busy
                  ? 'bg-emerald-50 text-emerald-700'
                  : busy || info.running
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-slate-100 text-slate-600'
              }`}
            >
              {statusText}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            零成本本地动态漫 · {info.ratio} · 5 镜头 · 剧本到 QC 全流程
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {info.outputExists && (
            <button
              onClick={() => void play()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:border-emerald-300 hover:text-emerald-800 disabled:opacity-40"
            >
              <Play size={14} />
              播放成片
            </button>
          )}
          {onOpen && (
            <button
              onClick={onOpen}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 transition hover:border-emerald-300 disabled:opacity-40"
            >
              <Clapperboard size={14} />
              进入工作流
            </button>
          )}
          <button
            onClick={() => void openProject()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-800 disabled:opacity-40"
          >
            <FolderOpen size={14} />
            打开项目
          </button>
          <button
            onClick={() => void run()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-40"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            {busy ? '生成中…' : '重新生成'}
          </button>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50/60 p-3">
        <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500">
          <span>
            {info.outputExists
              ? `成片 ${info.durationSeconds ? `${info.durationSeconds.toFixed(1)} 秒` : ''} ${info.outputSize ? `· ${sizeText(info.outputSize)}` : ''}`
              : '还没有生成成片'}
          </span>
          <span>{progress}%</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {stages.map((stage) => (
            <span
              key={stage.name}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] ${
                stage.status === 'completed'
                  ? 'bg-emerald-50 text-emerald-700'
                  : stage.status === 'failed'
                    ? 'bg-rose-50 text-rose-700'
                    : stage.status === 'running'
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-white text-slate-400 ring-1 ring-slate-200'
              }`}
            >
              {stage.status === 'completed' ? <CheckCircle2 size={10} /> : null}
              {STAGE_LABELS[stage.name]}
            </span>
          ))}
        </div>
        {active && <p className="mt-2 text-[11px] text-amber-700">{active.detail || `正在${STAGE_LABELS[active.name]}`}</p>}
      </div>

      {error && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-relaxed text-rose-700">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1">{error}</span>
        </div>
      )}

      {info.error && !error && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1">{info.error}</span>
        </div>
      )}
    </section>
  )
}
