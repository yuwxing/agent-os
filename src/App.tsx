import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Loader2, X } from 'lucide-react'
import type {
  Bootstrap,
  MusicResult,
  RunPythonResult,
  SaveSettingsInput,
  Tab,
  TestConnectionResult,
} from './lib/types'
import { errorMessage, getBridge, hasBridge } from './lib/api'
import { AppHeader } from './components/AppHeader'
import { CommandPalette } from './components/CommandPalette'
import { DesktopPage } from './pages/DesktopPage'
import { DualAiPage } from './pages/DualAiPage'
import { ShellPage } from './pages/ShellPage'
import { TasksPage } from './pages/TasksPage'
import { ComicPage } from './pages/ComicPage'
import { FileSpacePage } from './pages/FileSpacePage'
import { ModelCenterPage } from './pages/ModelCenterPage'
import { MeshPage } from './pages/MeshPage'
import { WorkflowsPage } from './pages/WorkflowsPage'
import { AgentStorePage } from './pages/AgentStorePage'
import { TeamPage } from './pages/TeamPage'
import { MemoryPage } from './pages/MemoryPage'
import { SecurityPage } from './pages/SecurityPage'
import { SettingsPage } from './pages/SettingsPage'
import { LocalAppsPage } from './pages/LocalAppsPage'
import { StorePage } from './pages/StorePage'
import { StandaloneApp } from './StandaloneApp'

export default function App() {
  const appId = new URLSearchParams(window.location.search).get('app')
  return appId ? <StandaloneApp appId={appId} /> : <MainApp />
}

function MainApp() {
  const [data, setData] = useState<Bootstrap | null>(null)
  const [tab, setTab] = useState<Tab>('shell')
  const [commandOpen, setCommandOpen] = useState(false)
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [theme, setTheme] = useState<'guofeng' | 'clean'>(() =>
    window.localStorage.getItem('agent-os-theme') === 'clean' ? 'clean' : 'guofeng',
  )

  useEffect(() => {
    window.localStorage.setItem('agent-os-theme', theme)
  }, [theme])

  const refresh = useCallback(async () => {
    const next = await getBridge().bootstrap()
    setData(next)
    setSelectedTaskId((current) => {
      if (current && next.tasks.some((task) => task.id === current)) return current
      return next.tasks[0]?.id ?? null
    })
  }, [])

  useEffect(() => {
    if (!hasBridge()) {
      setLoadError('这是 Agent OS 桌面应用，不是网页。请使用 npm run dev 或安装后的 Agent OS 启动。')
      return
    }
    void refresh().catch((cause) => setLoadError(errorMessage(cause)))
  }, [refresh])

  useEffect(() => {
    const off = window.agentOS?.onOpenCommand(() => setCommandOpen(true))
    const offTasks = window.agentOS?.onOpenTasks(() => {
      setCommandOpen(false)
      setTab('tasks')
    })
    return () => {
      off?.()
      offTasks?.()
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen(true)
      }
      if (event.key === 'Escape') setCommandOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const selectedTask = useMemo(
    () => data?.tasks.find((task) => task.id === selectedTaskId) ?? data?.tasks[0] ?? null,
    [data, selectedTaskId],
  )
  const pendingCount = data?.tasks.filter((task) => task.status === 'awaiting_approval').length ?? 0

  async function run<T>(fn: () => Promise<T>): Promise<T> {
    setBusy(true)
    setError('')
    try {
      return await fn()
    } catch (cause) {
      const message = errorMessage(cause)
      setError(message)
      throw new Error(message)
    } finally {
      setBusy(false)
    }
  }

  async function handleCreate(goal: string) {
    try {
      const result = await run(async () => {
        const created = await getBridge().createTask(goal)
        await refresh()
        return created
      })
      setSelectedTaskId(result.task.id)
      setTab('tasks')
      setCommandOpen(false)
      if (result.warning) setError(result.warning)
    } catch {
      // 错误已经显示在顶部
    }
  }

  async function handleApprove(id: string) {
    const task = data?.tasks.find((item) => item.id === id)
    if (task) {
      try {
        const tools = await getBridge().listLocalTools()
        const risks = task.steps
          .map((step) => {
            const tool = tools.find((item) => item.toolId === step.toolId)
            if (!tool) return null
            const highRisk =
              tool.permissionLevel >= 3 ||
              tool.sideEffects.includes('delete') ||
              tool.sideEffects.includes('external-send')
            return highRisk ? tool : null
          })
          .filter((tool): tool is NonNullable<typeof tool> => Boolean(tool))
        if (risks.length > 0) {
          const names = risks.map((tool) => `${tool.name}（${tool.toolId}）`).join('\n')
          if (!window.confirm(`计划包含高风险操作：\n\n${names}\n\n批准后会执行这些操作，是否继续？`)) {
            return
          }
        }
      } catch (cause) {
        setError(errorMessage(cause))
        return
      }
    }
    await handleAction(async () => {
      await getBridge().approveTask(id)
      await getBridge().executeTask(id)
    })
  }

  async function handleAction(fn: () => Promise<unknown>) {
    try {
      await run(async () => {
        await fn()
        await refresh()
      })
    } catch {
      // 错误已经显示在顶部
    }
  }

  async function handleSaveSettings(input: SaveSettingsInput) {
    await run(async () => {
      await getBridge().saveSettings(input)
      await refresh()
    })
  }

  async function handleTestConnection(): Promise<TestConnectionResult> {
    return getBridge().testConnection()
  }

  async function handleRunPython(
    taskId: string,
    stepId: string,
    script: string,
  ): Promise<RunPythonResult> {
    setBusy(true)
    setError('')
    try {
      const result = await getBridge().runPython(taskId, stepId, script, true)
      await refresh()
      return result
    } catch (cause) {
      const message = errorMessage(cause)
      setError(message)
      throw new Error(message)
    } finally {
      setBusy(false)
    }
  }

  async function handleOpenImage(path: string): Promise<void> {
    await getBridge().openImage(path)
  }

  async function handleGenerateMusic(taskId: string, mood: string): Promise<MusicResult> {
    setBusy(true)
    setError('')
    try {
      const result = await getBridge().generateMusic(taskId, { mood })
      await refresh()
      return result
    } catch (cause) {
      const message = errorMessage(cause)
      setError(message)
      throw new Error(message)
    } finally {
      setBusy(false)
    }
  }

  async function handleReadAudio(path: string): Promise<string> {
    return getBridge().readAudio(path)
  }

  async function handleReadMedia(path: string): Promise<string> {
    return getBridge().readMedia(path)
  }

  async function handleOpenPath(path: string): Promise<void> {
    const result = await getBridge().openFile(path, true)
    if (!result.result.ok) throw new Error(result.result.error?.message ?? result.result.summary)
  }

  async function handleRevealPath(path: string): Promise<void> {
    const result = await getBridge().revealPath(path)
    if (!result.result.ok) throw new Error(result.result.error?.message ?? result.result.summary)
  }

  async function handleAddMemory(title: string, content: string) {
    await run(async () => {
      await getBridge().addMemory(title, content)
      await refresh()
    })
  }

  async function handleDeleteMemory(id: string) {
    await run(async () => {
      await getBridge().deleteMemory(id)
      await refresh()
    })
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-card">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <AlertTriangle size={22} />
          </span>
          <h1 className="mt-4 text-lg font-bold text-slate-900">无法启动 Agent OS 界面</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{loadError}</p>
          <p className="mt-3 text-xs text-slate-400">
            正确方式：在项目目录运行 <code className="rounded bg-slate-100 px-1">npm run dev</code>，或启动安装后的 Agent OS。
          </p>
          {hasBridge() && (
            <button
              onClick={() => {
                setLoadError('')
                void refresh().catch((cause) => setLoadError(errorMessage(cause)))
              }}
              className="mt-5 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              重试
            </button>
          )}
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-500">
        <Loader2 size={22} className="animate-spin" />
        <span className="ml-2 text-sm">正在加载本地数据…</span>
      </div>
    )
  }

  return (
    <div
      className={`flex h-screen flex-col overflow-hidden text-slate-900 ${
        theme === 'guofeng' ? 'theme-guofeng' : 'bg-slate-50'
      }`}
    >
      <AppHeader
        tab={tab}
        onTab={setTab}
        onCommand={() => setCommandOpen(true)}
        onTheme={() => setTheme(theme === 'guofeng' ? 'clean' : 'guofeng')}
        theme={theme}
        pendingCount={pendingCount}
        version={data.appVersion}
      />

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {error && (
          <div className="mx-6 mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-relaxed text-rose-700">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <span className="min-w-0 flex-1 break-all">{error}</span>
            <button onClick={() => setError('')} className="rounded-full p-0.5 hover:bg-rose-100">
              <X size={14} />
            </button>
          </div>
        )}

        <div className={tab === 'shell' ? 'flex-1 overflow-hidden' : 'flex-1 overflow-y-auto p-6'}>
          {tab === 'shell' && (
            <ShellPage
              data={data}
              onCreate={handleCreate}
              onTab={setTab}
              onOpenTask={(id) => {
                setSelectedTaskId(id)
                setTab('tasks')
              }}
            />
          )}
          {tab === 'desktop' && (
            <DesktopPage
              data={data}
              busy={busy}
              onCreate={handleCreate}
              onOpenTask={(id) => {
                setSelectedTaskId(id)
                setTab('tasks')
              }}
              onTab={setTab}
              onRefresh={() => void refresh()}
              onOpenWindow={(appId, title) => void getBridge().openAppWindow(appId, title)}
            />
          )}
          {tab === 'dualai' && <DualAiPage initialPage="chat" />}
          {tab === 'life' && <DualAiPage initialPage="life" />}
          {tab === 'tasks' && (
            <TasksPage
              tasks={data.tasks}
              selected={selectedTask}
              busy={busy}
              onSelect={setSelectedTaskId}
              onApprove={(id) => void handleApprove(id)}
              onCompleteStep={(taskId, stepId) =>
                void handleAction(() => getBridge().completeStep(taskId, stepId))
              }
              onCancel={(id) => void handleAction(() => getBridge().cancelTask(id))}
              onReplan={(id) => void handleAction(() => getBridge().replanTask(id))}
              onExecute={(id) => void handleAction(() => getBridge().executeTask(id))}
              onRegenerate={(id) => void handleAction(() => getBridge().regenerateTask(id))}
              onUpdateGoal={(id, goal) => void handleAction(() => getBridge().updateGoal(id, goal))}
              onRunPython={handleRunPython}
              onOpenImage={handleOpenImage}
              onGenerateMusic={handleGenerateMusic}
              onReadAudio={handleReadAudio}
              artifacts={data.artifacts}
              onReadMedia={handleReadMedia}
              onOpenPath={handleOpenPath}
              onRevealPath={handleRevealPath}
            />
          )}
          {tab === 'comic' && (
            <ComicPage comic={data.comic} projects={data.comicProjects} onRefresh={() => void refresh()} />
          )}
          {tab === 'files' && <FileSpacePage artifacts={data.artifacts} />}
          {tab === 'models' && (
            <ModelCenterPage
              settings={data.settings}
              onSettings={() => setTab('settings')}
              onRefresh={() => void refresh()}
            />
          )}
          {tab === 'mesh' && <MeshPage />}
          {tab === 'workflows' && (
            <WorkflowsPage
              comicProjects={data.comicProjects}
              onOpenComic={() => setTab('comic')}
              onOpenScreenplay={() => void getBridge().openAppWindow('screenplay')}
            />
          )}
          {tab === 'team' && <TeamPage agents={data.agents} />}
          {tab === 'agentStore' && (
            <AgentStorePage agents={data.agents} onTeam={() => setTab('team')} />
          )}
          {tab === 'skillStore' && <StorePage agents={data.agents} />}
          {tab === 'workspace' && <LocalAppsPage />}
          {tab === 'memory' && (
            <MemoryPage
              memories={data.memories}
              busy={busy}
              onAdd={handleAddMemory}
              onDelete={handleDeleteMemory}
            />
          )}
          {tab === 'store' && <StorePage agents={data.agents} />}
          {tab === 'security' && (
            <SecurityPage permissions={data.permissions} auditLogs={data.auditLogs} />
          )}
          {tab === 'settings' && (
            <SettingsPage
              settings={data.settings}
              busy={busy}
              onSave={handleSaveSettings}
              onTest={handleTestConnection}
            />
          )}
        </div>


      </main>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onSubmit={handleCreate}
        busy={busy}
        modeText={data.settings.hasApiKey ? `AI · ${data.settings.model}` : '演示模式'}
        error={error}
      />
    </div>
  )
}
