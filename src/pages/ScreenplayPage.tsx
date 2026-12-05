import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Clapperboard,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
} from 'lucide-react'
import type { ScreenplayProject } from '../lib/types'
import { errorMessage, getBridge, hasBridge } from '../lib/api'

const EMPTY_FORM = { topic: '', title: '', heroName: '', heroSetting: '' }

export function ScreenplayPage() {
  const [project, setProject] = useState<ScreenplayProject | null>(null)
  const [projects, setProjects] = useState<ScreenplayProject[]>([])
  const [form, setForm] = useState(EMPTY_FORM)
  const [script, setScript] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [creating, setCreating] = useState(false)

  const load = useCallback(async () => {
    if (!hasBridge()) {
      setError('Agent OS 桥接未连接')
      return
    }
    try {
      const [next, all] = await Promise.all([
        getBridge().screenplayStatus(),
        getBridge().listScreenplays(),
      ])
      setProject(next)
      setProjects(all)
      setScript(next?.script ?? '')
      setError('')
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const firstPending = useMemo(
    () => project?.steps.find((step) => step.status !== 'completed') ?? null,
    [project],
  )

  async function createProject(): Promise<void> {
    setCreating(true)
    setError('')
    try {
      const next = await getBridge().createScreenplay(form)
      setProject(next)
      setProjects((current) => [next, ...current.filter((item) => item.id !== next.id)])
      setScript(next.script)
      setForm(EMPTY_FORM)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setCreating(false)
    }
  }

  async function runStep(stepId: string): Promise<void> {
    if (!project) return
    setBusy(true)
    setError('')
    try {
      const next = await getBridge().runScreenplayStep(project.id, stepId)
      setProject(next)
      setScript(next.script)
      if (next.error) setError(next.error)
    } catch (cause) {
      setError(errorMessage(cause))
      await load()
    } finally {
      setBusy(false)
    }
  }

  async function runAll(): Promise<void> {
    if (!project) return
    setBusy(true)
    setError('')
    try {
      let current = project
      for (const step of project.steps) {
        const live = current.steps.find((item) => item.id === step.id)
        if (live?.status === 'completed') continue
        current = await getBridge().runScreenplayStep(project.id, step.id)
        setProject(current)
        setScript(current.script)
        if (current.error) {
          setError(current.error)
          return
        }
      }
      await load()
    } catch (cause) {
      setError(errorMessage(cause))
      await load()
    } finally {
      setBusy(false)
    }
  }

  async function saveScript(): Promise<void> {
    if (!project) return
    setBusy(true)
    setError('')
    try {
      const next = await getBridge().saveScreenplayScript(project.id, script)
      setProject(next)
      setScript(next.script)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  function chooseProject(next: ScreenplayProject): void {
    setProject(next)
    setScript(next.script)
    setError('')
  }

  const completed = project?.steps.filter((step) => step.status === 'completed').length ?? 0

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">剧本创作台</h2>
          <p className="text-sm text-slate-500">
            01 剧本 → 02 分镜 → 03 人物 → 04 场景 → 05 画面 → 06 配音 → 07 音乐 → 08 动态镜头。严格按顺序执行，失败即停。
          </p>
        </div>
        <button
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 hover:bg-slate-50"
        >
          <RefreshCw size={14} /> 刷新
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" /> {error}
        </div>
      )}

      {projects.length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-card">
          <h3 className="text-xs font-bold text-slate-700">最近项目</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {projects.slice(0, 8).map((item) => (
              <button
                key={item.id}
                onClick={() => void chooseProject(item)}
                className={`rounded-xl border px-3 py-1.5 text-left text-[11px] ${
                  project?.id === item.id
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {item.title || item.id} · {item.steps.filter((step) => step.status === 'completed').length}/8
              </button>
            ))}
          </div>
        </section>
      )}

      {!project && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center gap-2">
            <Sparkles size={17} className="text-emerald-700" />
            <h3 className="text-sm font-bold text-slate-900">新建剧本项目</h3>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <label className="text-xs text-slate-600">
              创作主题 *
              <input
                value={form.topic}
                onChange={(event) => setForm({ ...form, topic: event.target.value })}
                placeholder="例如：雪夜，一名女剑客为师父复仇"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </label>
            <label className="text-xs text-slate-600">
              片名（可留空）
              <input
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
                placeholder="例如：雪落无声"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </label>
            <label className="text-xs text-slate-600">
              主角名（可留空）
              <input
                value={form.heroName}
                onChange={(event) => setForm({ ...form, heroName: event.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </label>
            <label className="text-xs text-slate-600">
              主角设定（可留空）
              <input
                value={form.heroSetting}
                onChange={(event) => setForm({ ...form, heroSetting: event.target.value })}
                placeholder="例如：青衣、窄剑、沉默寡言"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </label>
          </div>
          <button
            disabled={creating || form.topic.trim().length < 2}
            onClick={() => void createProject()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
          >
            {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
            新建项目
          </button>
        </section>
      )}

      {project && (
        <>
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{project.title || '未命名剧本'}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {project.topic} · 已完成 {completed}/8 · {project.status}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  disabled={busy || project.status === 'running' || !firstPending}
                  onClick={() => void runAll()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                  自动执行到 08
                </button>
                <button
                  disabled={busy}
                  onClick={() => setProject(null)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-500 hover:bg-slate-50"
                >
                  新建另一个
                </button>
              </div>
            </div>
            <p className="mt-3 break-all rounded-xl bg-slate-50 px-3 py-2 text-[10px] text-slate-400">{project.path}</p>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">脚本（01 产出，可手动修改）</h3>
              <button
                disabled={busy || project.steps[0]?.status !== 'completed'}
                onClick={() => void saveScript()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <Save size={13} /> 保存并重置下游
              </button>
            </div>
            <textarea
              value={script}
              onChange={(event) => setScript(event.target.value)}
              placeholder="先执行 01 剧本，模型会写入剧本；这里可以手动修改。"
              className="mt-3 h-64 w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-700 outline-none focus:border-emerald-500"
            />
          </section>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {project.steps.map((step, index) => {
              const previous = index === 0 ? null : project.steps[index - 1]
              const enabled =
                !busy &&
                step.status !== 'completed' &&
                (index === 0 || previous?.status === 'completed')
              return (
                <section key={step.id} className="rounded-3xl border border-slate-200 bg-white p-4 shadow-card">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-semibold text-slate-400">{step.id}</p>
                      <h4 className="text-sm font-bold text-slate-900">{step.label}</h4>
                    </div>
                    <StepIcon status={step.status} />
                  </div>
                  <p className="mt-2 min-h-8 text-xs leading-relaxed text-slate-500">
                    {step.count || (step.status === 'failed' ? step.error : '等待执行')}
                  </p>
                  <button
                    disabled={!enabled}
                    onClick={() => void runStep(step.id)}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    {step.status === 'running' ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : step.status === 'completed' ? (
                      <CheckCircle2 size={13} />
                    ) : (
                      <Play size={13} />
                    )}
                    {step.status === 'completed' ? '已完成' : step.status === 'running' ? '执行中' : '执行此步'}
                  </button>
                  {step.report && (
                    <p className="mt-2 truncate text-[10px] text-slate-400" title={step.report}>
                      {step.output || step.report}
                    </p>
                  )}
                </section>
              )
            })}
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Clapperboard size={13} /> 05–08 使用真实本地漫剧引擎；08 只产出视频片段，不自动拼接成片。
          </p>
        </>
      )}
    </div>
  )
}

function StepIcon({ status }: { status: string }) {
  if (status === 'completed') return <CheckCircle2 size={17} className="text-emerald-600" />
  if (status === 'failed') return <AlertTriangle size={17} className="text-rose-600" />
  if (status === 'running') return <Loader2 size={17} className="animate-spin text-blue-600" />
  return <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
}
