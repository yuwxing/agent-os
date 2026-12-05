import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Clapperboard,
  FileText,
  Film,
  FolderOpen,
  Image,
  LayoutList,
  Loader2,
  Mic,
  Mountain,
  Music,
  Play,
  Plus,
  RefreshCw,
  Scissors,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react'
import type {
  ComicProjectInfo,
  ComicProjectSummary,
  ComicShotInput,
  CreateComicProjectInput,
} from '../lib/types'
import { errorMessage, getBridge } from '../lib/api'

interface StageDefinition {
  id: string
  label: string
  icon: typeof FileText
  description: string
  input: string
  output: string
  action: string
}

const STAGES: StageDefinition[] = [
  {
    id: 'script',
    label: '剧本',
    icon: FileText,
    description: '台词、旁白和镜头文字',
    input: 'script.md',
    output: 'script.md',
    action: '检查剧本',
  },
  {
    id: 'storyboard',
    label: '分镜',
    icon: LayoutList,
    description: '镜头顺序、时长和情绪',
    input: 'project.json / shots',
    output: '5 个镜头',
    action: '检查分镜',
  },
  {
    id: 'characters',
    label: '人物',
    icon: UserRound,
    description: '男主五官、发型、服装、佩剑',
    input: 'characters.json',
    output: '人物设定',
    action: '检查人物',
  },
  {
    id: 'scenes',
    label: '场景',
    icon: Mountain,
    description: '青岚山、雪景、关隘和配色',
    input: 'project.json / style',
    output: '场景设定',
    action: '检查场景',
  },
  {
    id: 'frames',
    label: '画面',
    icon: Image,
    description: '生成 5 张分镜关键帧',
    input: '分镜 + 人物 + 场景',
    output: 'work/frame-*.png',
    action: '生成画面',
  },
  {
    id: 'voice',
    label: '配音',
    icon: Mic,
    description: '逐镜头男声旁白和时长',
    input: '镜头台词',
    output: 'work/voice-*.wav',
    action: '生成配音',
  },
  {
    id: 'music',
    label: '音乐',
    icon: Music,
    description: '国风氛围配乐和情绪铺垫',
    input: '配音时长',
    output: 'work/music.wav',
    action: '生成音乐',
  },
  {
    id: 'clips',
    label: '镜头',
    icon: Film,
    description: '推拉镜头、转场和动态化',
    input: '画面 + 配音时长',
    output: 'work/scene-*.mp4',
    action: '生成镜头',
  },
  {
    id: 'assembly',
    label: '剪辑',
    icon: Scissors,
    description: '合轨、混音、字幕和 16:9 出片',
    input: '镜头 + 配音 + 音乐',
    output: 'output/*.mp4',
    action: '剪辑合成',
  },
  {
    id: 'qc',
    label: '质检出片',
    icon: ShieldCheck,
    description: '检查分辨率、编码和时长',
    input: '成片 MP4',
    output: 'qc.json',
    action: '运行质检',
  },
]

function stageOf(info: ComicProjectInfo, id: string) {
  return info.stages.find((stage) => stage.name === id)
}

function sizeText(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

const KIND_MAP: Record<string, ComicShotInput['kind']> = {
  远景: 'wide',
  人物: 'figure',
  拔剑: 'sword',
  剑: 'sword',
  高潮: 'slash',
  片名: 'title',
}

const DEFAULT_SCRIPT = [
  '远景|北风过关隘，青岚山一夜白头。',
  '人物|少年负剑下山，只为一封没有署名的信。',
  '拔剑|他说，若这世道无路，我便自己开一条。',
  '高潮|剑光起时，山河皆静。',
  '片名|青岚 · 一剑入梦',
].join('\n')

function parseShots(text: string): ComicShotInput[] {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean)
  return lines.map((line, index) => {
    const parts = line.split('|')
    const prefix = parts[0]?.trim() ?? ''
    const kind = KIND_MAP[prefix]
    if (kind && parts.length > 1) {
      return { kind, line: parts.slice(1).join('|').trim() }
    }
    const fallback =
      index === 0 ? 'wide' : index === lines.length - 1 ? 'title' : index % 3 === 0 ? 'sword' : 'figure'
    return { kind: fallback, line }
  })
}

export function ComicPage({
  comic,
  projects,
  onRefresh,
}: {
  comic: ComicProjectInfo
  projects: ComicProjectSummary[]
  onRefresh: () => void
}) {
  const [info, setInfo] = useState(comic)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [creating, setCreating] = useState(false)
  const [suggesting, setSuggesting] = useState(false)
  const lastSuggestedTitle = useRef('')
  const [projectId, setProjectId] = useState('')
  const [root, setRoot] = useState('')
  const [form, setForm] = useState({
    title: '雨夜 · 孤城',
    heroName: '谢无咎',
    heroSetting: '二十五岁，沉默寡言，黑衣，旧刀，左眉有一道浅疤',
    style: '国风武侠，冷雨，青灰，电影光影',
    scene: '雨夜孤城，城门、长街、灯笼、积水',
    script: [
      '远景|雨落孤城，长街无人。',
      '人物|谢无咎提刀而来，黑衣被雨浸透。',
      '拔剑|刀未出鞘，杀气已至。',
      '高潮|一刀横过，雨幕断裂。',
      '片名|雨夜 · 孤城',
    ].join('\n'),
  })

  useEffect(() => {
    setInfo(comic)
    setProjectId(projects.find((project) => project.projectDir === comic.projectDir)?.id ?? '')
  }, [comic, projects])

  useEffect(() => {
    void getBridge()
      .comicRoot()
      .then(setRoot)
      .catch(() => undefined)
  }, [])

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

  const completed = STAGES.filter((stage) => stageOf(info, stage.id)?.status === 'completed').length
  const progress = Math.round((completed / STAGES.length) * 100)

  async function finish(task: Promise<ComicProjectInfo>) {
    setError('')
    try {
      const next = await task
      setInfo(next)
      onRefresh()
    } catch (cause) {
      setError(errorMessage(cause))
      try {
        setInfo(await getBridge().comicStatus())
      } catch {
        // 保留原状态
      }
    } finally {
      setBusy(null)
    }
  }

  function runStage(stage: string) {
    if (busy) return
    setBusy(stage)
    void finish(getBridge().runComicStage(stage))
  }

  function runAll() {
    if (busy) return
    if (!window.confirm('会从画面阶段重新生成一遍成片，继续吗？')) return
    setBusy('all')
    void finish(getBridge().runComic())
  }

  async function openProject() {
    try {
      await getBridge().openComicProject()
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  async function changeRoot() {
    try {
      const folder = await getBridge().pickFolder()
      if (!folder) return
      setRoot(await getBridge().setComicRoot(folder))
      onRefresh()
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

  async function activate(id: string) {
    setProjectId(id)
    setError('')
    try {
      setInfo(await getBridge().activateComicProject(id))
      onRefresh()
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  async function suggestForm(force = false): Promise<void> {
    const title = form.title.trim()
    if (title.length < 2 || suggesting) return
    if (!force && lastSuggestedTitle.current === title) return
    setSuggesting(true)
    setError('')
    try {
      const suggestion = await getBridge().suggestComic(title)
      setForm((current) => ({ ...current, ...suggestion }))
      lastSuggestedTitle.current = title
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setSuggesting(false)
    }
  }

  function openCreate(): void {
    lastSuggestedTitle.current = ''
    setShowCreate(true)
  }

  async function create() {
    const shots = parseShots(form.script)
    if (!form.title.trim()) {
      setError('请填写片名')
      return
    }
    if (shots.length < 2) {
      setError('至少写 2 行分镜，格式：远景|台词')
      return
    }
    setCreating(true)
    setError('')
    try {
      const input: CreateComicProjectInput = {
        title: form.title.trim(),
        titleMain: '',
        titleSub: '',
        heroName: form.heroName.trim(),
        heroSetting: form.heroSetting.trim(),
        style: form.style.trim(),
        scene: form.scene.trim(),
        shots,
      }
      const next = await getBridge().createComicProject(input)
      setInfo(next)
      setShowCreate(false)
      onRefresh()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-emerald-700">AI COMIC PIPELINE</p>
          <h2 className="mt-1 text-2xl font-bold text-slate-900">{info.title}</h2>
          <p className="mt-1.5 text-sm text-slate-500">
            剧本 → 分镜 → 人物 → 场景 → 画面 → 配音 → 音乐 → 镜头 → 剪辑 → 质检出片
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={projectId}
            onChange={(event) => void activate(event.target.value)}
            disabled={Boolean(busy)}
            className="max-w-[220px] rounded-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-emerald-400"
          >
            {!projectId && <option value="">{info.title}</option>}
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.title}
              </option>
            ))}
          </select>
          <button
            onClick={openCreate}
            disabled={Boolean(busy)}
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 hover:border-emerald-300 disabled:opacity-40"
          >
            <Plus size={14} /> 新建漫剧
          </button>
          {info.outputExists && (
            <button
              onClick={() => void play()}
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:border-emerald-300 hover:text-emerald-800 disabled:opacity-40"
            >
              <Play size={14} /> 播放成片
            </button>
          )}
          <button
            onClick={() => void changeRoot()}
            disabled={Boolean(busy)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:border-emerald-300 hover:text-emerald-800 disabled:opacity-40"
            title={root || '选择漫剧项目根目录'}
          >
            <FolderOpen size={14} /> 项目位置
          </button>
          <button
            onClick={() => void openProject()}
            disabled={Boolean(busy)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:border-slate-300 hover:text-slate-800 disabled:opacity-40"
          >
            <FolderOpen size={14} /> 打开项目
          </button>
          <button
            onClick={runAll}
            disabled={Boolean(busy)}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
          >
            {busy === 'all' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            全部重新生成
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <Clapperboard size={15} className="text-emerald-700" />
            {info.ratio} · {info.durationSeconds ? `${info.durationSeconds.toFixed(1)} 秒` : '未生成'}
            {info.outputSize ? ` · ${sizeText(info.outputSize)}` : ''}
          </span>
          <span className="inline-flex items-center gap-1.5">
            {info.qcOk ? (
              <span className="text-emerald-700">
                <CheckCircle2 size={14} className="inline" /> QC 通过
              </span>
            ) : (
              '等待质检'
            )}
            <span className="text-slate-400">· {progress}%</span>
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-relaxed text-rose-700">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1 break-all">{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {STAGES.map((stage, index) => {
          const state = stageOf(info, stage.id)
          const status = state?.status ?? 'pending'
          const Icon = stage.icon
          const active = busy === stage.id
          return (
            <div
              key={stage.id}
              className={`rounded-2xl border bg-white p-4 shadow-card ${
                status === 'completed'
                  ? 'border-emerald-200'
                  : status === 'failed'
                    ? 'border-rose-200'
                    : 'border-slate-200'
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    status === 'completed'
                      ? 'bg-emerald-50 text-emerald-700'
                      : status === 'failed'
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <Icon size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">
                      <span className="mr-1 text-[10px] text-slate-400">{String(index + 1).padStart(2, '0')}</span>
                      {stage.label}
                    </p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        status === 'completed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : status === 'failed'
                            ? 'bg-rose-50 text-rose-700'
                            : status === 'running'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {status === 'completed' ? '完成' : status === 'failed' ? '失败' : status === 'running' ? '执行中' : '未执行'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{stage.description}</p>
                  <div className="mt-2 space-y-0.5 text-[10px] text-slate-400">
                    <p>输入：{stage.input}</p>
                    <p>输出：{stage.output}</p>
                    {state?.detail && <p className="truncate text-slate-500">记录：{state.detail}</p>}
                  </div>
                </div>
              </div>
              <button
                onClick={() => runStage(stage.id)}
                disabled={Boolean(busy)}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-[11px] font-medium text-slate-600 hover:border-emerald-300 hover:text-emerald-800 disabled:opacity-40"
              >
                {active ? <Loader2 size={13} className="animate-spin" /> : null}
                {active ? '执行中…' : stage.action}
              </button>
            </div>
          )
        })}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 text-[11px] leading-relaxed text-slate-500 shadow-card">
        <p className="font-semibold text-slate-700">阶段依赖</p>
        <p className="mt-1">
          画面和配音可以单独执行；音乐依赖配音时长；镜头依赖画面和配音；剪辑依赖镜头、配音和音乐；质检依赖成片。
          失败时只会重跑当前阶段，不会全部重来。
        </p>
        <p className="mt-1">项目根目录：{root || '未获取'}</p>
        <p className="mt-1">当前项目：{info.projectDir}</p>
      </section>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Clapperboard size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold text-slate-900">新建漫剧</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  写自己的片名、人物和分镜；每一行是一个镜头，格式：远景|人物|拔剑|高潮|片名。
                </p>
              </div>
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3 px-5 py-4">
              <label className="block">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600">片名</span>
                  <button
                    type="button"
                    disabled={suggesting || form.title.trim().length < 2}
                    onClick={() => void suggestForm(true)}
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-medium text-emerald-800 hover:border-emerald-300 disabled:opacity-40"
                  >
                    {suggesting ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
                    {suggesting ? '生成设定中…' : '根据片名生成设定'}
                  </button>
                </div>
                <input
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  onBlur={() => void suggestForm()}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      void suggestForm(true)
                    }
                  }}
                  placeholder="例如：雪夜 · 初城"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-400"
                />
              </label>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600">主角名</span>
                  <input
                    value={form.heroName}
                    onChange={(event) => setForm({ ...form, heroName: event.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-400"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600">风格</span>
                  <input
                    value={form.style}
                    onChange={(event) => setForm({ ...form, style: event.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-400"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">主角设定</span>
                <input
                  value={form.heroSetting}
                  onChange={(event) => setForm({ ...form, heroSetting: event.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-400"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">场景</span>
                <input
                  value={form.scene}
                  onChange={(event) => setForm({ ...form, scene: event.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-400"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">分镜脚本</span>
                <textarea
                  value={form.script}
                  onChange={(event) => setForm({ ...form, script: event.target.value })}
                  rows={9}
                  placeholder={DEFAULT_SCRIPT}
                  className="mt-1 w-full resize-y rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 font-mono text-xs leading-relaxed outline-none focus:border-emerald-400 focus:bg-white"
                />
                <span className="mt-1 block text-[10px] text-slate-400">
                  每行一个镜头；不写前缀时自动排成远景/人物/剑/高潮/片名。
                </span>
              </label>
              {error && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3">
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-full px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-white"
              >
                取消
              </button>
              <button
                onClick={() => void create()}
                disabled={creating}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
              >
                {creating ? <Loader2 size={13} className="animate-spin" /> : null}
                创建项目
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
