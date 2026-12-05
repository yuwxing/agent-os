import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  ListChecks,
  Loader2,
  Music,
  Pencil,
  Play,
  RefreshCw,
  Save,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react'
import type { ArtifactInfo, MusicResult, RunPythonResult, Task } from '../lib/types'
import { STATUS_META, STEP_META, formatTime, modeClass, modeLabel, taskProgress } from '../lib/ui'
import { MarkdownText } from '../components/MarkdownText'
import { StatusPill } from '../components/StatusPill'
import { TaskCard } from '../components/TaskCard'
import { RunScriptDialog } from '../components/RunScriptDialog'

function dedent(code: string): string {
  const lines = code.replace(/\t/g, '    ').split('\n')
  const indents = lines
    .filter((line) => line.trim().length > 0)
    .map((line) => line.match(/^ */)?.[0].length ?? 0)
  const min = indents.length > 0 ? Math.min(...indents) : 0
  return lines
    .map((line) => line.slice(min))
    .join('\n')
    .trim()
}

function extractPython(text: string): string | null {
  const blocks = [...text.matchAll(/```(?:python|py)?\s*([\s\S]*?)```/gi)]
    .map((match) => dedent(match[1]))
    .filter(Boolean)
  if (blocks.length === 0) return null
  return blocks.find((block) => /from PIL|import PIL|Image\.new|\.save\s*\(/i.test(block)) ?? blocks[0]
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(1)} MB`
}

function copyText(text: string): boolean {
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    if (ok) return true
  } catch {
    // fall through
  }
  void navigator.clipboard?.writeText(text).catch(() => undefined)
  return false
}

export function TasksPage({
  tasks,
  selected,
  busy,
  onSelect,
  onApprove,
  onCompleteStep,
  onCancel,
  onReplan,
  onExecute,
  onRegenerate,
  onUpdateGoal,
  onRunPython,
  onOpenImage,
  onGenerateMusic,
  onReadAudio,
  artifacts,
  onReadMedia,
  onOpenPath,
  onRevealPath,
}: {
  tasks: Task[]
  selected: Task | null
  busy: boolean
  onSelect: (id: string) => void
  onApprove: (id: string) => void
  onCompleteStep: (taskId: string, stepId: string) => void
  onCancel: (id: string) => void
  onReplan: (id: string) => void
  onExecute: (id: string) => void
  onRegenerate: (id: string) => void
  onUpdateGoal: (id: string, goal: string) => void
  onRunPython: (taskId: string, stepId: string, script: string) => Promise<RunPythonResult>
  onOpenImage: (path: string) => Promise<void>
  onGenerateMusic: (taskId: string, mood: string) => Promise<MusicResult>
  onReadAudio: (path: string) => Promise<string>
  artifacts: ArtifactInfo[]
  onReadMedia: (path: string) => Promise<string>
  onOpenPath: (path: string) => Promise<void>
  onRevealPath: (path: string) => Promise<void>
}) {
  const [editingGoal, setEditingGoal] = useState(false)
  const [goalDraft, setGoalDraft] = useState('')
  const [copied, setCopied] = useState(false)
  const [scriptTarget, setScriptTarget] = useState<{
    taskId: string
    stepId: string
    title: string
    script: string
  } | null>(null)
  const [scriptBusy, setScriptBusy] = useState(false)
  const [scriptResult, setScriptResult] = useState<RunPythonResult | null>(null)
  const [scriptError, setScriptError] = useState('')
  const [musicBusy, setMusicBusy] = useState(false)
  const [musicError, setMusicError] = useState('')
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({})
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({})
  const [artifactError, setArtifactError] = useState('')

  const taskArtifacts = useMemo(
    () => artifacts.filter((artifact) => artifact.taskId === selected?.id),
    [artifacts, selected?.id],
  )

  useEffect(() => {
    let alive = true
    for (const artifact of taskArtifacts) {
      if (!['video', 'audio', 'image'].includes(artifact.kind)) continue
      if (mediaUrls[artifact.path]) continue
      void onReadMedia(artifact.path)
        .then((url) => {
          if (!alive) return
          setMediaUrls((prev) => (prev[artifact.path] ? prev : { ...prev, [artifact.path]: url }))
        })
        .catch((error) => {
          if (alive) setArtifactError(error instanceof Error ? error.message : '读取成果文件失败')
        })
    }
    return () => {
      alive = false
    }
  }, [taskArtifacts, mediaUrls, onReadMedia])

  const audioPaths = useMemo(
    () => [...(selected?.result ?? '').matchAll(/\[\[AUDIO:([^\]]+)\]\]/g)].map((match) => match[1]),
    [selected?.result],
  )
  const displayResult = (selected?.result ?? '').replace(/\[\[AUDIO:[^\]]+\]\]/g, '').trim()
  const isMusicTask = selected
    ? /音乐|配乐|歌曲|音频|吟唱|旋律|乐章/.test(
        `${selected.goal} ${selected.steps.map((step) => step.title).join(' ')}`,
      )
    : false

  useEffect(() => {
    setEditingGoal(false)
    setGoalDraft(selected?.goal ?? '')
    setCopied(false)
    setScriptTarget(null)
    setScriptResult(null)
    setScriptError('')
    setMusicError('')
    setArtifactError('')
  }, [selected?.id, selected?.goal])

  useEffect(() => {
    let alive = true
    for (const path of audioPaths) {
      if (audioUrls[path]) continue
      void onReadAudio(path)
        .then((url) => {
          if (!alive) return
          setAudioUrls((prev) => (prev[path] ? prev : { ...prev, [path]: url }))
        })
        .catch((error) => {
          if (alive) setMusicError(error instanceof Error ? error.message : '读取音频失败')
        })
    }
    return () => {
      alive = false
    }
  }, [audioPaths, audioUrls, onReadAudio])

  async function makeMusic() {
    if (!selected) return
    setMusicBusy(true)
    setMusicError('')
    try {
      const result = await onGenerateMusic(selected.id, selected.goal)
      setAudioUrls((prev) => ({ ...prev, [result.path]: result.dataUrl }))
    } catch (error) {
      setMusicError(error instanceof Error ? error.message : '生成配乐失败')
    } finally {
      setMusicBusy(false)
    }
  }

  function openScript(task: Task, step: Task['steps'][number]) {
    const script = extractPython(step.result)
    if (!script) return
    setScriptTarget({
      taskId: task.id,
      stepId: step.id,
      title: `${step.title} · ${step.agent}`,
      script,
    })
    setScriptResult(null)
    setScriptError('')
  }

  async function runScript() {
    if (!scriptTarget) return
    setScriptBusy(true)
    setScriptError('')
    try {
      const result = await onRunPython(scriptTarget.taskId, scriptTarget.stepId, scriptTarget.script)
      setScriptResult(result)
    } catch (error) {
      setScriptError(error instanceof Error ? error.message : '脚本执行失败')
    } finally {
      setScriptBusy(false)
    }
  }

  const canEditGoal =
    selected && selected.status !== 'planning' && selected.status !== 'running'

  return (
    <>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
      <div className="xl:col-span-2">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">任务列表</h2>
            <p className="text-xs text-slate-500">计划、结果和记录都保存在本地</p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">{tasks.length} 个</span>
        </div>

        {tasks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center">
            <ListChecks size={26} className="mx-auto text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-700">还没有任务</p>
            <p className="mt-1 text-xs text-slate-500">按 Ctrl+K，或用首页输入框创建第一个任务。</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {tasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                selected={selected?.id === task.id}
                onSelect={() => onSelect(task.id)}
              />
            ))}
          </div>
        )}
      </div>

      <div className="xl:col-span-3">
        {!selected ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <p className="text-sm font-semibold text-slate-700">选择一个任务</p>
            <p className="mt-1 text-xs text-slate-500">查看计划、生成结果、执行记录和审批操作。</p>
          </div>
        ) : (
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill label={STATUS_META[selected.status].label} className={STATUS_META[selected.status].className} />
                  <StatusPill label={modeLabel(selected.mode, selected.modelName)} className={modeClass(selected.mode)} />
                  <span className="text-[11px] text-slate-400">{formatTime(selected.createdAt)}</span>
                </div>
                <h2 className="mt-2 text-lg font-bold text-slate-900">{selected.title}</h2>

                {editingGoal ? (
                  <div className="mt-2">
                    <textarea
                      value={goalDraft}
                      onChange={(event) => setGoalDraft(event.target.value)}
                      rows={7}
                      className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm leading-relaxed outline-none focus:border-blue-400 focus:bg-white"
                      placeholder="补充培训内容、会议纪要、参考资料或修改目标……"
                    />
                    <div className="mt-2 flex gap-2">
                      <button
                        onClick={() => {
                          onUpdateGoal(selected.id, goalDraft)
                          setEditingGoal(false)
                        }}
                        disabled={busy || goalDraft.trim().length < 2}
                        className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
                      >
                        <Save size={13} /> 保存补充资料
                      </button>
                      <button
                        onClick={() => {
                          setGoalDraft(selected.goal)
                          setEditingGoal(false)
                        }}
                        className="rounded-full border border-slate-300 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                      >
                        取消
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 max-h-[560px] overflow-auto pr-1">
                    <MarkdownText content={selected.goal} />
                    {canEditGoal && (
                      <button
                        onClick={() => setEditingGoal(true)}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                      >
                        <Pencil size={12} /> 修改目标 / 补充资料
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="w-28 shrink-0">
                <p className="text-right text-xs text-slate-500">进度 {taskProgress(selected)}%</p>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-blue-500" style={{ width: `${taskProgress(selected)}%` }} />
                </div>
              </div>
            </div>

            {busy && selected.status === 'running' && (
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-blue-50 px-3.5 py-3 text-xs text-blue-700">
                <Loader2 size={15} className="animate-spin" />
                正在调用模型执行步骤，结果生成后会自动保存。请稍候……
              </div>
            )}

            {selected.mode === 'demo_fallback' && selected.error && (
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-3 text-xs leading-relaxed text-rose-700">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold">模型调用失败，当前展示的是演示计划。</p>
                  <p className="mt-0.5 break-all">{selected.error}</p>
                </div>
              </div>
            )}

            {selected.status === 'failed' && selected.error && (
              <div className="mt-4 rounded-xl bg-rose-50 px-3.5 py-3 text-xs leading-relaxed text-rose-700">
                <p className="font-semibold">任务失败</p>
                <p className="mt-0.5 break-all">{selected.error}</p>
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              {selected.status === 'awaiting_approval' && (
                <button
                  onClick={() => onApprove(selected.id)}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
                >
                  <ShieldCheck size={15} /> 批准并执行
                </button>
              )}
              {selected.status === 'running' && (
                <button
                  onClick={() => onExecute(selected.id)}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
                >
                  <Play size={15} /> 继续执行
                </button>
              )}
              {selected.status === 'failed' && (
                <button
                  onClick={() => onExecute(selected.id)}
                  disabled={busy || selected.steps.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
                >
                  <Play size={15} /> 重试执行
                </button>
              )}
              {selected.status === 'completed' && (
                <button
                  onClick={() => onRegenerate(selected.id)}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
                >
                  <RefreshCw size={15} /> 用 AI 重新生成结果
                </button>
              )}
              {(selected.status === 'awaiting_approval' || selected.status === 'failed') && (
                <button
                  onClick={() => onReplan(selected.id)}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <RefreshCw size={15} /> 重新规划
                </button>
              )}
              {isMusicTask && (
                <button
                  onClick={() => void makeMusic()}
                  disabled={busy || musicBusy}
                  className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-40"
                >
                  {musicBusy ? <Loader2 size={15} className="animate-spin" /> : <Music size={15} />}
                  {musicBusy ? '正在生成配乐…' : '生成配乐'}
                </button>
              )}
              {selected.status !== 'completed' && selected.status !== 'cancelled' && (
                <button
                  onClick={() => onCancel(selected.id)}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  <X size={15} /> 取消任务
                </button>
              )}
            </div>

            {musicError && (
              <div className="mt-4 rounded-xl bg-rose-50 px-3.5 py-3 text-xs text-rose-700">{musicError}</div>
            )}

            {displayResult ? (
              <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">交付结果</h3>
                  <button
                    onClick={() => {
                      copyText(displayResult)
                      setCopied(true)
                      window.setTimeout(() => setCopied(false), 1500)
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-white px-3 py-1.5 text-xs text-emerald-700 hover:bg-emerald-50"
                  >
                    {copied ? <Check size={13} /> : <Copy size={13} />}
                    {copied ? '已复制' : '复制结果'}
                  </button>
                </div>
                <div className="mt-3 max-h-[560px] overflow-auto rounded-xl border border-emerald-100 bg-white p-4">
                  <MarkdownText content={displayResult} />
                </div>
              </div>
            ) : selected.status === 'completed' && audioPaths.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800">
                <p className="font-semibold">这个任务还没有生成正文</p>
                <p className="mt-1">
                  之前的步骤是人工标记完成，没有调用模型生成内容。点击“用 AI 重新生成结果”，系统会按步骤调用模型并把成稿保存到这里。
                </p>
              </div>
            ) : null}

            {audioPaths.length > 0 && (
              <div className="mt-5 rounded-2xl border border-violet-200 bg-violet-50/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <Music size={15} className="text-violet-600" /> 配乐
                  </h3>
                  <span className="rounded-full bg-white px-2.5 py-1 text-[10px] text-violet-700">
                    本地合成器乐 · {audioPaths.length} 段
                  </span>
                </div>
                {audioPaths.map((path) => (
                  <div key={path} className="mt-3">
                    {audioUrls[path] ? (
                      <audio controls src={audioUrls[path]} className="w-full" />
                    ) : (
                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        <Loader2 size={14} className="animate-spin" /> 正在读取音频…
                      </div>
                    )}
                    <p className="mt-1 truncate text-[10px] text-slate-400" title={path}>
                      {path}
                    </p>
                  </div>
                ))}
                <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                  这是本地五声音阶合成的器乐，不是 AI 人声歌曲。需要真实歌曲/人声时，需要接入音乐生成模型或 API。
                </p>
              </div>
            )}

            {taskArtifacts.length > 0 && (
              <div className="mt-5 rounded-2xl border border-blue-200 bg-blue-50/40 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">成果文件</h3>
                  <span className="rounded-full bg-white px-2.5 py-1 text-[10px] text-blue-700">
                    {taskArtifacts.length} 个
                  </span>
                </div>
                {artifactError && (
                  <div className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{artifactError}</div>
                )}
                <div className="mt-3 space-y-3">
                  {taskArtifacts.map((artifact) => (
                    <div key={artifact.id} className="rounded-xl border border-slate-200 bg-white p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700">
                          {artifact.kind}
                        </span>
                        <p className="min-w-0 flex-1 truncate text-[11px] text-slate-600" title={artifact.path}>
                          {artifact.path}
                        </p>
                        <span className="text-[10px] text-slate-400">{formatBytes(artifact.size)}</span>
                        <button
                          onClick={() => {
                            setArtifactError('')
                            void onOpenPath(artifact.path).catch((error) =>
                              setArtifactError(error instanceof Error ? error.message : '打开失败'),
                            )
                          }}
                          className="rounded-full border border-slate-200 px-2.5 py-1 text-[10px] text-slate-600 hover:bg-slate-50"
                        >
                          打开
                        </button>
                        <button
                          onClick={() => {
                            setArtifactError('')
                            void onRevealPath(artifact.path).catch((error) =>
                              setArtifactError(error instanceof Error ? error.message : '定位失败'),
                            )
                          }}
                          className="rounded-full border border-slate-200 px-2.5 py-1 text-[10px] text-slate-600 hover:bg-slate-50"
                        >
                          定位
                        </button>
                      </div>
                      {artifact.kind === 'video' && mediaUrls[artifact.path] && (
                        <video
                          controls
                          src={mediaUrls[artifact.path]}
                          className="mt-2 max-h-[420px] w-full rounded-lg bg-black object-contain"
                        />
                      )}
                      {artifact.kind === 'audio' && mediaUrls[artifact.path] && (
                        <audio controls src={mediaUrls[artifact.path]} className="mt-2 w-full" />
                      )}
                      {artifact.kind === 'image' && mediaUrls[artifact.path] && (
                        <img
                          src={mediaUrls[artifact.path]}
                          alt={artifact.path}
                          className="mt-2 max-h-64 w-full rounded-lg object-contain"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">执行计划与步骤结果</h3>
                <span className="text-[11px] text-slate-400">{selected.steps.length} 个步骤</span>
              </div>

              {selected.steps.length === 0 ? (
                <p className="rounded-xl bg-slate-50 px-3 py-3 text-xs text-slate-500">
                  {selected.status === 'planning' ? '正在生成计划…' : '这个任务还没有步骤。'}
                </p>
              ) : (
                <ol className="space-y-2">
                  {selected.steps.map((step, index) => {
                    const meta = STEP_META[step.status]
                    const script = step.result ? extractPython(step.result) : null
                    return (
                      <li
                        key={step.id}
                        className={`rounded-2xl border px-3.5 py-3 ${
                          step.status === 'running' ? 'border-blue-200 bg-blue-50/40' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                              step.status === 'completed'
                                ? 'bg-emerald-500 text-white'
                                : step.status === 'running'
                                  ? 'bg-blue-600 text-white'
                                  : step.status === 'failed'
                                    ? 'bg-rose-500 text-white'
                                    : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {step.status === 'completed' ? <Check size={13} /> : index + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-sm font-medium text-slate-800">{step.title}</p>
                              {step.kind === 'tool' && (
                                <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] text-violet-700">
                                  工具
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500">{step.agent}</p>
                            {step.kind === 'tool' && (
                              <p className="truncate text-[10px] text-violet-600" title={JSON.stringify(step.toolInput)}>
                                {step.toolId} · {JSON.stringify(step.toolInput)}
                              </p>
                            )}
                          </div>
                          <StatusPill label={meta.label} className={meta.className} />
                          {script && (
                            <button
                              onClick={() => openScript(selected, step)}
                              disabled={busy || scriptBusy}
                              className="shrink-0 rounded-full border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                              title="先预览完整脚本，确认后再运行"
                            >
                              <span className="inline-flex items-center gap-1">
                                <Terminal size={12} /> 运行脚本
                              </span>
                            </button>
                          )}
                          {selected.status === 'running' && step.status === 'running' && step.kind !== 'tool' && (
                            <button
                              onClick={() => onCompleteStep(selected.id, step.id)}
                              disabled={busy}
                              className="shrink-0 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                            >
                              人工标记完成
                            </button>
                          )}
                        </div>
                        {step.error && <p className="mt-1.5 pl-9 text-xs text-rose-600">{step.error}</p>}
                        {step.result && (
                          <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-white/70 px-3 py-2 text-xs leading-relaxed text-slate-600">
                            {step.result}
                          </pre>
                        )}
                      </li>
                    )
                  })}
                </ol>
              )}

              <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                文本步骤由模型生成；计划中的工具步骤在你批准计划后自动执行，受权限检查和审计，不会执行计划外的命令。没有 API Key 时文本步骤明确标记为演示结果。
              </p>
            </div>

            <div className="mt-5 border-t border-slate-100 pt-4">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <Clock size={14} /> 执行记录
              </h3>
              {selected.logs.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">暂无记录。</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {selected.logs.map((log) => (
                    <li key={log.id} className="flex gap-2 text-xs leading-relaxed">
                      <span className="w-24 shrink-0 text-slate-400">{formatTime(log.at)}</span>
                      <span
                        className={
                          log.level === 'error'
                            ? 'text-rose-600'
                            : log.level === 'warn'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                        }
                      >
                        {log.message}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
      </div>

      <RunScriptDialog
        open={Boolean(scriptTarget)}
        title={scriptTarget?.title ?? ''}
        script={scriptTarget?.script ?? ''}
        busy={scriptBusy}
        result={scriptResult}
        error={scriptError}
        onClose={() => {
          if (scriptBusy) return
          setScriptTarget(null)
          setScriptResult(null)
          setScriptError('')
        }}
        onRun={() => void runScript()}
        onOpenImage={onOpenImage}
      />
    </>
  )
}
