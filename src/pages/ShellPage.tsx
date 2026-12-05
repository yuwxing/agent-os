import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  ImagePlus,
  LayoutGrid,
  Sparkles,
  X,
} from 'lucide-react'
import type { AppWindowInfo, Bootstrap, Tab } from '../lib/types'
import { errorMessage, getBridge } from '../lib/api'

export function ShellPage({
  data,
  onCreate,
  onTab,
  onOpenTask,
}: {
  data: Bootstrap
  onCreate: (goal: string) => void
  onTab: (tab: Tab) => void
  onOpenTask: (id: string) => void
}) {
  const [goal, setGoal] = useState('')
  const [windows, setWindows] = useState<AppWindowInfo[]>([])
  const [now, setNow] = useState(new Date())
  const [error, setError] = useState('')
  const [images, setImages] = useState<string[]>([])
  const [previews, setPreviews] = useState<Record<string, string>>({})

  const taskCount = data.tasks.length
  const running = data.tasks.filter((task) => task.status === 'running').length
  const recentTasks = useMemo(() => data.tasks.slice(0, 4), [data.tasks])

  useEffect(() => {
    const load = () => {
      void getBridge()
        .listAppWindows()
        .then(setWindows)
        .catch(() => undefined)
    }
    load()
    const timer = window.setInterval(load, 3000)
    const clock = window.setInterval(() => setNow(new Date()), 30000)
    return () => {
      window.clearInterval(timer)
      window.clearInterval(clock)
    }
  }, [])

  function submit() {
    const text = goal.trim()
    if (!text) return
    const attachmentText =
      images.length > 0
        ? `\n\n附件图片（已保存到 Agent OS 工作区）：\n${images.join('\n')}`
        : ''
    onCreate(`${text}${attachmentText}`)
    setGoal('')
    setImages([])
    setPreviews({})
  }

  async function pickImages() {
    try {
      const paths = await getBridge().pickImages()
      if (paths.length === 0) return
      setImages((current) => [...current, ...paths])
      for (const path of paths) {
        if (previews[path]) continue
        try {
          const dataUrl = await getBridge().readMedia(path)
          setPreviews((current) => ({ ...current, [path]: dataUrl }))
        } catch {
          // 图片预览失败不影响附件路径
        }
      }
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  function removeImage(path: string) {
    setImages((current) => current.filter((item) => item !== path))
    setPreviews((current) => {
      const next = { ...current }
      delete next[path]
      return next
    })
  }

  async function focus(id: string) {
    try {
      await getBridge().focusAppWindow(id)
      setWindows(await getBridge().listAppWindows())
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  async function close(id: string) {
    try {
      await getBridge().closeAppWindow(id)
      setWindows(await getBridge().listAppWindows())
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto px-6 pb-6 pt-4">
        <div className="mx-auto max-w-6xl">
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900">今天想做什么？</h1>
              <p className="mt-1 text-[11px] text-slate-500">一句话交给 Agent OS，它会先给计划，再执行。</p>
            </div>
            <div className="text-right text-xs text-slate-500">
              <p className="text-sm font-semibold text-slate-700">
                {now.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })}
              </p>
              <p className="mt-0.5 tabular-nums">{now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</p>
            </div>
          </header>

          <section className="mt-6 rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-card">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Sparkles size={16} />
              </span>
              <div>
                <p className="text-sm font-bold text-slate-900">告诉 Agent OS 你要做什么</p>
                <p className="text-[11px] text-slate-500">不用找软件，不用记步骤；它会先给你计划，再执行。</p>
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <input
                value={goal}
                onChange={(event) => setGoal(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') submit()
                }}
                placeholder="例如：打开 Excel 分析这个文件、制作一份八年级英语 PPT、整理下载文件夹……"
                className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm outline-none focus:border-emerald-400 focus:bg-white"
              />
              <button
                onClick={submit}
                disabled={!goal.trim()}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
              >
                开始 <ArrowRight size={15} />
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                onClick={() => void pickImages()}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:border-emerald-300 hover:text-emerald-800"
              >
                <ImagePlus size={14} /> 上传图片
              </button>
              {images.map((path) => (
                <span key={path} className="inline-flex max-w-[220px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1 pr-2">
                  {previews[path] ? (
                    <img src={previews[path]} alt="" className="h-8 w-8 rounded-lg object-cover" />
                  ) : (
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                      <ImagePlus size={14} />
                    </span>
                  )}
                  <span className="truncate text-[10px] text-slate-500">{path.split(/[\\/]/).pop()}</span>
                  <button onClick={() => removeImage(path)} className="rounded-full p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                    <X size={11} />
                  </button>
                </span>
              ))}
              <span className="text-[10px] text-slate-400">图片会保存到工作区并附加到任务；是否理解图片取决于当前模型能力。</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {['帮我制作一个英语单词学习软件', '制作一份八年级英语 PPT', '整理下载文件夹', '打开 Excel 分析这个文件'].map((item) => (
                <button
                  key={item}
                  onClick={() => setGoal(item)}
                  className="rounded-full border border-slate-200 px-3 py-1.5 text-[11px] text-slate-600 hover:border-emerald-300 hover:text-emerald-800"
                >
                  {item}
                </button>
              ))}
            </div>
          </section>

          {error && <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}


          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-card">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">最近任务</h2>
                <button onClick={() => onTab('tasks')} className="text-[11px] text-emerald-700 hover:text-emerald-900">
                  全部任务 <ArrowRight size={12} className="inline" />
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {recentTasks.map((task) => (
                  <button key={task.id} onClick={() => onOpenTask(task.id)} className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left hover:bg-slate-50">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${task.status === 'completed' ? 'bg-emerald-500' : task.status === 'running' ? 'bg-amber-500' : task.status === 'failed' ? 'bg-rose-500' : 'bg-slate-300'}`} />
                    <span className="min-w-0 flex-1 truncate text-xs text-slate-700">{task.title}</span>
                    <span className="text-[10px] text-slate-400">{task.steps.filter((step) => step.status === 'completed').length}/{task.steps.length}</span>
                  </button>
                ))}
                {recentTasks.length === 0 && <p className="py-6 text-center text-xs text-slate-400">还没有任务。</p>}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-card">
              <h2 className="text-sm font-bold text-slate-900">运行状态</h2>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 px-2 py-3"><p className="text-lg font-bold text-slate-800">{windows.length}</p><p className="text-[10px] text-slate-500">应用窗口</p></div>
                <div className="rounded-xl bg-slate-50 px-2 py-3"><p className="text-lg font-bold text-slate-800">{running}</p><p className="text-[10px] text-slate-500">运行任务</p></div>
                <div className="rounded-xl bg-slate-50 px-2 py-3"><p className="text-lg font-bold text-slate-800">{taskCount}</p><p className="text-[10px] text-slate-500">全部任务</p></div>
              </div>
              <p className="mt-3 text-[11px] text-slate-500">
                {data.settings.modelPreference === 'local' ? `本地模型：${data.settings.localModel || '未选择'}` : `云端模型：${data.settings.provider}`}
              </p>
            </section>
          </div>
        </div>
      </div>

      <footer className="shrink-0 border-t border-slate-200 bg-white/90 px-4 py-2 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-3 py-1.5 font-semibold text-white">
            <LayoutGrid size={14} /> Agent OS
          </span>
          {windows.map((window) => (
            <span key={window.id} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] text-slate-600">
              <button onClick={() => void focus(window.id)} className="max-w-[120px] truncate">{window.title}</button>
              <button onClick={() => void close(window.id)} className="text-slate-400 hover:text-rose-600"><X size={11} /></button>
            </span>
          ))}
          {windows.length === 0 && <span className="text-[11px] text-slate-400">没有运行中的应用窗口</span>}
          <span className="ml-auto tabular-nums text-[11px] text-slate-400">{now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
      </footer>
    </div>
  )
}
