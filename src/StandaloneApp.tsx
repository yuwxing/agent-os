import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import type { Bootstrap, SaveSettingsInput, TestConnectionResult } from './lib/types'
import { errorMessage, getBridge, hasBridge } from './lib/api'
import { ComicPage } from './pages/ComicPage'
import { FileSpacePage } from './pages/FileSpacePage'
import { ModelCenterPage } from './pages/ModelCenterPage'
import { MeshPage } from './pages/MeshPage'
import { ScreenplayPage } from './pages/ScreenplayPage'
import { WorkflowsPage } from './pages/WorkflowsPage'
import { SettingsPage } from './pages/SettingsPage'

const TITLES: Record<string, string> = {
  comic: 'AI 漫剧',
  screenplay: '剧本创作台',
  files: '文件空间',
  models: '模型中心',
  mesh: '设备网络',
  workflows: '工作流',
  settings: '系统设置',
}

export function StandaloneApp({ appId }: { appId: string }) {
  const [data, setData] = useState<Bootstrap | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const theme = window.localStorage.getItem('agent-os-theme') === 'clean' ? 'clean' : 'guofeng'

  useEffect(() => {
    document.title = TITLES[appId] || 'Agent OS'
  }, [appId])

  const refresh = useCallback(async () => {
    const next = await getBridge().bootstrap()
    setData(next)
  }, [])

  useEffect(() => {
    if (!hasBridge()) {
      setError('Agent OS 桥接未加载')
      return
    }
    void refresh().catch((cause) => setError(errorMessage(cause)))
  }, [refresh])

  async function saveSettings(input: SaveSettingsInput): Promise<void> {
    setBusy(true)
    try {
      await getBridge().saveSettings(input)
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  async function testConnection(): Promise<TestConnectionResult> {
    return getBridge().testConnection()
  }

  if (error) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 p-6 text-sm text-rose-700">
        <AlertTriangle size={18} className="mr-2" /> {error}
      </div>
    )
  }

  if (!data) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        <Loader2 size={18} className="mr-2 animate-spin" /> 正在加载…
      </div>
    )
  }

  const content =
    appId === 'comic' ? (
      <ComicPage
        comic={data.comic}
        projects={data.comicProjects}
        onRefresh={() => void refresh()}
      />
    ) : appId === 'screenplay' ? (
      <ScreenplayPage />
    ) : appId === 'files' ? (
      <FileSpacePage artifacts={data.artifacts} />
    ) : appId === 'models' ? (
      <ModelCenterPage
        settings={data.settings}
        onSettings={() => void getBridge().openAppWindow('settings')}
        onRefresh={() => void refresh()}
      />
    ) : appId === 'mesh' ? (
      <MeshPage />
    ) : appId === 'workflows' ? (
      <WorkflowsPage
        comicProjects={data.comicProjects}
        onOpenComic={() => void getBridge().openAppWindow('comic')}
        onOpenScreenplay={() => void getBridge().openAppWindow('screenplay')}
      />
    ) : appId === 'settings' ? (
      <SettingsPage
        settings={data.settings}
        busy={busy}
        onSave={saveSettings}
        onTest={testConnection}
      />
    ) : (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        暂不支持的应用窗口：{appId}
      </div>
    )

  return (
    <div className={`h-screen overflow-hidden text-slate-900 ${theme === 'guofeng' ? 'theme-guofeng' : 'bg-slate-50'}`}>
      <header className="flex items-center justify-between border-b border-slate-200 bg-white/80 px-5 py-3 backdrop-blur">
        <div>
          <p className="text-[11px] text-slate-400">Agent OS / 应用窗口</p>
          <h1 className="text-base font-bold text-slate-900">{TITLES[appId] || appId}</h1>
        </div>
        <button
          onClick={() => window.close()}
          className="rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-50"
        >
          关闭窗口
        </button>
      </header>
      <main className="h-[calc(100vh-61px)] overflow-y-auto p-5">{content}</main>
    </div>
  )
}
