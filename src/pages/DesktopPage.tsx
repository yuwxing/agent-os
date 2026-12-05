import { useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  Cpu,
  FolderOpen,
  ListChecks,
  Play,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
  Zap,
} from 'lucide-react'
import type { Bootstrap, Tab } from '../lib/types'
import { STATUS_META, formatTime, modeClass, modeLabel, taskProgress } from '../lib/ui'
import { ComicStudio } from '../components/ComicStudio'
import { DesktopOrganizer, type OrganizeRequest } from '../components/DesktopOrganizer'
import { StatCard } from '../components/StatCard'
import { StatusPill } from '../components/StatusPill'

const SUGGESTIONS = [
  '帮我把桌面上的工作资料按类型整理，先给我方案',
  '整理我的下载文件夹，按日期归档',
  '清理下载文件夹里的重复照片',
  '帮我写一份本周工作总结',
]

function parseOrganizeRequest(text: string, nonce: number): OrganizeRequest | null {
  const aboutPhotos = /重复照片/.test(text)
  const aboutFiles = /整理|归档|清理/.test(text) && (/桌面|下载/.test(text) || aboutPhotos)
  if (!aboutFiles) return null
  return {
    source: /下载/.test(text) ? 'downloads' : 'desktop',
    mode: aboutPhotos ? 'photos' : /日期|月份/.test(text) ? 'date' : 'type',
    nonce,
  }
}

export function DesktopPage({
  data,
  busy,
  onCreate,
  onOpenTask,
  onTab,
  onRefresh,
  onOpenWindow,
}: {
  data: Bootstrap
  busy: boolean
  onCreate: (goal: string) => void
  onOpenTask: (id: string) => void
  onTab: (tab: Tab) => void
  onRefresh: () => void
  onOpenWindow: (appId: string, title?: string) => void
}) {
  const [goal, setGoal] = useState('')
  const [organizeRequest, setOrganizeRequest] = useState<OrganizeRequest>()
  const tasks = data.tasks
  const wantsOrganize = /整理|归档|清理|重复照片/.test(goal) && (/桌面|下载/.test(goal) || /重复照片/.test(goal))
  const wantsPhotos = /重复照片/.test(goal)
  const running = tasks.filter((task) => task.status === 'running').length
  const pending = tasks.filter((task) => task.status === 'awaiting_approval').length
  const completed = tasks.filter((task) => task.status === 'completed').length
  const hour = new Date().getHours()
  const greeting = hour < 11 ? '早上好' : hour < 18 ? '下午好' : '晚上好'

  function submit() {
    const text = goal.trim()
    if (!text || busy) return
    const request = parseOrganizeRequest(text, Date.now())
    if (request) {
      setOrganizeRequest(request)
      setGoal('')
      return
    }
    onCreate(text)
    setGoal('')
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-blue-600">YOUR AI WORKSPACE</p>
          <h2 className="mt-1 text-2xl font-bold text-slate-900">{greeting}，今天想完成什么？</h2>
          <p className="mt-1.5 text-sm text-slate-500">说出目标，Agent OS 会拆成步骤，重要操作先征求你的同意。</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs text-slate-600">
          <ShieldCheck size={14} className="text-emerald-600" />
          本地优先 · 由你掌控
        </span>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
            <Sparkles size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900">告诉我你想做的事</p>
            <p className="text-xs text-slate-500">描述目标即可，不必知道应该打开哪个软件。</p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
            {data.settings.hasApiKey ? `AI · ${data.settings.model}` : '演示模式'}
          </span>
        </div>

        <textarea
          value={goal}
          onChange={(event) => setGoal(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
              event.preventDefault()
              submit()
            }
          }}
          rows={3}
          placeholder="例如：帮我制定一周的英语教学计划，并准备配套课件和练习……"
          className="mt-4 w-full resize-none rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm leading-relaxed text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-blue-400 focus:bg-white"
        />

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {SUGGESTIONS.slice(0, 3).map((suggestion) => (
            <button
              key={suggestion}
              onClick={() => setGoal(suggestion)}
              className="rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-600 transition-colors hover:border-blue-300 hover:text-blue-700"
            >
              {suggestion}
            </button>
          ))}
          <button
            onClick={submit}
            disabled={busy || !goal.trim()}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? '正在规划…' : wantsOrganize ? (wantsPhotos ? '查找重复照片' : '查看整理方案') : '生成计划'}
            <ArrowRight size={15} />
          </button>
        </div>
        <p className="mt-2 text-[11px] text-slate-400">Ctrl+Enter 提交 · 计划批准后才执行，工具步骤受权限检查与审计。</p>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">桌面应用</h3>
            <p className="mt-0.5 text-xs text-slate-500">用独立 Windows 窗口打开真实应用；后续会加入更多应用和窗口布局。</p>
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">新窗口</span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { id: 'comic', label: 'AI 漫剧', desc: '剧本到出片', icon: Clapperboard },
            { id: 'files', label: '文件空间', desc: '浏览与成果', icon: FolderOpen },
            { id: 'models', label: '模型中心', desc: '本地与云端', icon: Cpu },
            { id: 'workflows', label: '工作流', desc: '已接入流程', icon: Workflow },
          ].map((app) => {
            const Icon = app.icon
            return (
              <button
                key={app.id}
                onClick={() => onOpenWindow(app.id, app.label)}
                className="group rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-left transition hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-white"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-emerald-700 ring-1 ring-slate-200 group-hover:bg-emerald-50">
                  <Icon size={19} />
                </span>
                <p className="mt-3 text-sm font-semibold text-slate-800">{app.label}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">{app.desc}</p>
              </button>
            )
          })}
        </div>
      </section>

      <ComicStudio comic={data.comic} onRefresh={onRefresh} onOpen={() => onTab('comic')} />

      <DesktopOrganizer onRefresh={onRefresh} request={organizeRequest} />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={<ListChecks size={18} />} label="全部任务" value={String(tasks.length)} note="保存在本地 SQLite" tone="blue" />
        <StatCard icon={<ShieldCheck size={18} />} label="等你确认" value={String(pending)} note="计划需要你批准" tone="amber" />
        <StatCard icon={<Play size={18} />} label="进行中" value={String(running)} note="按步骤推进" tone="blue" />
        <StatCard icon={<CheckCircle2 size={18} />} label="已完成" value={String(completed)} note="累计完成" tone="emerald" />
      </section>

      <section className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">最近任务</h3>
              <p className="text-xs text-slate-500">每一步都会留下记录</p>
            </div>
            <button onClick={() => onTab('tasks')} className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700">
              查看全部 <ArrowRight size={13} />
            </button>
          </div>

          {tasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center">
              <p className="text-sm font-semibold text-slate-700">工作空间已经准备好了</p>
              <p className="mt-1 text-xs text-slate-500">在上面输入一个目标，创建你的第一个智能体任务。</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {tasks.slice(0, 5).map((task) => {
                const status = STATUS_META[task.status]
                return (
                  <button
                    key={task.id}
                    onClick={() => onOpenTask(task.id)}
                    className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-card transition-colors hover:border-blue-200"
                  >
                    <StatusPill label={status.label} className={status.className} />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">{task.title}</span>
                    <StatusPill label={modeLabel(task.mode, task.modelName)} className={modeClass(task.mode)} />
                    <span className="w-12 text-right text-xs text-slate-400">{taskProgress(task)}%</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="space-y-5 xl:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">正在待命的团队</h3>
              <button onClick={() => onTab('team')} className="text-xs font-medium text-blue-600 hover:text-blue-700">
                管理
              </button>
            </div>
            <div className="space-y-2">
              {data.agents.slice(0, 4).map((agent) => (
                <div key={agent.id} className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-700">
                    {agent.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{agent.name}</p>
                    <p className="truncate text-[11px] text-slate-500">{agent.role}</p>
                  </div>
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
              <Users size={13} />
              共 {data.agents.length} 个角色，总指挥负责调度
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <h3 className="text-sm font-bold text-slate-900">系统状态</h3>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">任务数据</span>
                <span className="font-medium text-emerald-700">本地 SQLite</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">模型模式</span>
                <span className="font-medium text-slate-700">
                  {data.settings.hasApiKey ? data.settings.model : '演示模式'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">SI 互联网</span>
                <span className="font-medium text-slate-500">未接入（可选）</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">版本</span>
                <span className="font-medium text-slate-700">{data.appVersion}</span>
              </div>
            </div>
            <div className="mt-3 flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
              <Zap size={13} className="mt-0.5 shrink-0" />
              计划批准后，计划中的本地工具会自动执行，并受权限检查和审计；计划外操作不会执行。
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">最近活动</h3>
          <button onClick={() => onTab('security')} className="text-xs font-medium text-blue-600 hover:text-blue-700">
            审计记录
          </button>
        </div>
        {data.auditLogs.length === 0 ? (
          <p className="text-xs text-slate-500">还没有记录。创建任务或修改设置后会出现在这里。</p>
        ) : (
          <ul className="space-y-1.5">
            {data.auditLogs.slice(0, 5).map((log) => (
              <li key={log.id} className="flex items-center gap-2 text-xs text-slate-600">
                <span className="w-24 shrink-0 text-slate-400">{formatTime(log.at)}</span>
                <span className="font-medium text-slate-700">{log.action}</span>
                <span className="truncate text-slate-500">{log.target}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
