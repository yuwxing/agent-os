import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  AppWindow,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderOpen,
  Loader2,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Wrench,
} from 'lucide-react'
import type {
  AppInfo,
  ArtifactInfo,
  FolderEntry,
  FolderListing,
  JobInfo,
  ToolManifest,
  ToolRunResponse,
} from '../lib/types'
import { getBridge } from '../lib/api'
import { formatTime } from '../lib/ui'
import { ConfirmActionDialog } from '../components/ConfirmActionDialog'
import { LocalToolDialog } from '../components/LocalToolDialog'

type Tab = 'apps' | 'files' | 'tools' | 'artifacts' | 'jobs'

function errText(error: unknown): string {
  return error instanceof Error ? error.message : String(error ?? '未知错误')
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(1)} MB`
}

function statusStyle(status: JobInfo['status']): string {
  if (status === 'succeeded') return 'bg-emerald-50 text-emerald-700'
  if (status === 'failed') return 'bg-rose-50 text-rose-700'
  if (status === 'running' || status === 'queued') return 'bg-blue-50 text-blue-700'
  if (status === 'cancelled') return 'bg-slate-100 text-slate-600'
  return 'bg-amber-50 text-amber-700'
}

export function LocalAppsPage() {
  const [tab, setTab] = useState<Tab>('apps')
  const [apps, setApps] = useState<AppInfo[]>([])
  const [appsLoading, setAppsLoading] = useState(true)
  const [appsError, setAppsError] = useState('')
  const [query, setQuery] = useState('')
  const [pendingApp, setPendingApp] = useState<AppInfo | null>(null)
  const [appBusy, setAppBusy] = useState(false)

  const [filesPath, setFilesPath] = useState('')
  const [listing, setListing] = useState<FolderListing | null>(null)
  const [filesLoading, setFilesLoading] = useState(false)
  const [filesError, setFilesError] = useState('')
  const [pendingFile, setPendingFile] = useState<FolderEntry | null>(null)
  const [fileBusy, setFileBusy] = useState(false)
  const [message, setMessage] = useState('')

  const [jobs, setJobs] = useState<JobInfo[]>([])
  const [jobsLoading, setJobsLoading] = useState(true)
  const [jobsError, setJobsError] = useState('')

  const [tools, setTools] = useState<ToolManifest[]>([])
  const [toolsLoading, setToolsLoading] = useState(true)
  const [toolsError, setToolsError] = useState('')
  const [artifacts, setArtifacts] = useState<ArtifactInfo[]>([])
  const [artifactsLoading, setArtifactsLoading] = useState(true)
  const [artifactsError, setArtifactsError] = useState('')
  const [dialogTool, setDialogTool] = useState<ToolManifest | null>(null)
  const [toolBusy, setToolBusy] = useState(false)
  const [toolResponse, setToolResponse] = useState<ToolRunResponse | null>(null)
  const [toolError, setToolError] = useState('')

  const loadApps = useCallback(async (refresh = false) => {
    setAppsLoading(true)
    setAppsError('')
    try {
      setApps(await getBridge().listApps(refresh))
    } catch (error) {
      setAppsError(errText(error))
    } finally {
      setAppsLoading(false)
    }
  }, [])

  const loadJobs = useCallback(async () => {
    setJobsLoading(true)
    setJobsError('')
    try {
      setJobs(await getBridge().listJobs(50))
    } catch (error) {
      setJobsError(errText(error))
    } finally {
      setJobsLoading(false)
    }
  }, [])

  const loadTools = useCallback(async () => {
    setToolsLoading(true)
    setToolsError('')
    try {
      setTools(await getBridge().listLocalTools())
    } catch (error) {
      setToolsError(errText(error))
    } finally {
      setToolsLoading(false)
    }
  }, [])

  const loadArtifacts = useCallback(async () => {
    setArtifactsLoading(true)
    setArtifactsError('')
    try {
      setArtifacts(await getBridge().listArtifacts(50))
    } catch (error) {
      setArtifactsError(errText(error))
    } finally {
      setArtifactsLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadApps()
    void loadJobs()
    void loadTools()
    void loadArtifacts()
  }, [loadApps, loadJobs, loadTools, loadArtifacts])

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return apps
    return apps.filter(
      (app) =>
        app.name.toLowerCase().includes(q) ||
        app.publisher.toLowerCase().includes(q) ||
        app.executable.toLowerCase().includes(q),
    )
  }, [apps, query])

  async function pickFolder() {
    setFilesError('')
    try {
      const path = await getBridge().pickFolder()
      if (!path) return
      setFilesPath(path)
      await loadFolder(path)
    } catch (error) {
      setFilesError(errText(error))
    }
  }

  async function loadFolder(path: string) {
    setFilesLoading(true)
    setFilesError('')
    try {
      const next = await getBridge().listFolder(path)
      setListing(next)
      setFilesPath(next.path)
    } catch (error) {
      setFilesError(errText(error))
    } finally {
      setFilesLoading(false)
    }
  }

  async function openWorkspace() {
    setFilesError('')
    try {
      const path = await getBridge().workspacePath()
      setFilesPath(path)
      await loadFolder(path)
    } catch (error) {
      setFilesError(errText(error))
    }
  }

  async function openFolder(path: string) {
    setMessage('')
    try {
      const result = await getBridge().openFolder(path)
      if (!result.result.ok) throw new Error(result.result.error?.message ?? result.result.summary)
      setMessage(result.result.summary)
      void loadJobs()
    } catch (error) {
      setFilesError(errText(error))
    }
  }

  async function reveal(path: string) {
    setMessage('')
    try {
      const result = await getBridge().revealPath(path)
      if (!result.result.ok) throw new Error(result.result.error?.message ?? result.result.summary)
      setMessage(result.result.summary)
      void loadJobs()
    } catch (error) {
      setFilesError(errText(error))
    }
  }

  async function launchApp() {
    if (!pendingApp) return
    setAppBusy(true)
    setAppsError('')
    try {
      const result = await getBridge().launchApp(pendingApp.id, true)
      if (!result.result.ok) throw new Error(result.result.error?.message ?? result.result.summary)
      setMessage(result.result.summary)
      setPendingApp(null)
      void loadJobs()
    } catch (error) {
      setAppsError(errText(error))
    } finally {
      setAppBusy(false)
    }
  }

  async function openFile() {
    if (!pendingFile) return
    setFileBusy(true)
    setFilesError('')
    try {
      const result = await getBridge().openFile(pendingFile.path, true)
      if (!result.result.ok) throw new Error(result.result.error?.message ?? result.result.summary)
      setMessage(result.result.summary)
      setPendingFile(null)
      void loadJobs()
    } catch (error) {
      setFilesError(errText(error))
    } finally {
      setFileBusy(false)
    }
  }

  function openTool(tool: ToolManifest) {
    setDialogTool(tool)
    setToolResponse(null)
    setToolError('')
  }

  async function runTool(args: Record<string, unknown>) {
    if (!dialogTool) return
    setToolBusy(true)
    setToolError('')
    try {
      const response = await getBridge().runLocalTool(dialogTool.toolId, args, true)
      setToolResponse(response)
      if (!response.result.ok) {
        setToolError(response.result.error?.message ?? response.result.summary)
      }
      void loadJobs()
      void loadArtifacts()
    } catch (error) {
      setToolError(errText(error))
    } finally {
      setToolBusy(false)
    }
  }

  async function openArtifact(path: string) {
    setToolError('')
    try {
      const result = await getBridge().openFile(path, true)
      if (!result.result.ok) throw new Error(result.result.error?.message ?? result.result.summary)
      setMessage(result.result.summary)
      void loadJobs()
    } catch (error) {
      setToolError(errText(error))
    }
  }

  async function revealArtifact(path: string) {
    setToolError('')
    try {
      const result = await getBridge().revealPath(path)
      if (!result.result.ok) throw new Error(result.result.error?.message ?? result.result.summary)
      setMessage(result.result.summary)
      void loadJobs()
    } catch (error) {
      setToolError(errText(error))
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">本地应用</h2>
          <p className="text-sm text-slate-500">扫描本机应用、启动软件、访问你授权的文件夹。</p>
        </div>
        <div className="flex flex-wrap rounded-full border border-slate-200 bg-white p-1">
          {([
            ['apps', `应用 ${apps.length}`],
            ['files', '文件'],
            ['tools', `工具 ${tools.length}`],
            ['artifacts', `成果 ${artifacts.length}`],
            ['jobs', `运行 ${jobs.length}`],
          ] as Array<[Tab, string]>).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
                tab === id ? 'bg-blue-50 text-blue-700' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700">
          {message}
        </div>
      )}

      {tab === 'apps' && (
        <>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[220px] flex-1">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索应用名称、发行商或路径…"
                  className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-400"
                />
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs text-slate-600">
                检测到 {apps.length} 个应用
              </span>
              <button
                onClick={() => void loadApps(true)}
                disabled={appsLoading}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <RefreshCw size={12} className={appsLoading ? 'animate-spin' : ''} /> 重新扫描
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              扫描开始菜单和卸载注册表；启动应用需要你确认，执行记录会写入审计。
            </p>
          </div>

          {appsError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {appsError}
            </div>
          )}

          {appsLoading ? (
            <div className="flex items-center justify-center py-16 text-sm text-slate-500">
              <Loader2 size={18} className="animate-spin" />
              <span className="ml-2">正在扫描本地应用…</span>
            </div>
          ) : (
            <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
              {filteredApps.map((app) => (
                <div
                  key={app.id}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-card"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <AppWindow size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">{app.name}</p>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">
                        {app.source === 'start-menu' ? '开始菜单' : '注册表'}
                      </span>
                      {!app.detected && (
                        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] text-rose-600">
                          路径缺失
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[11px] text-slate-500">
                      {[app.publisher, app.version].filter(Boolean).join(' · ') || '本地应用'}
                    </p>
                    <p className="truncate text-[10px] text-slate-400" title={app.launchTarget}>
                      {app.launchTarget}
                    </p>
                  </div>
                  <button
                    onClick={() => setPendingApp(app)}
                    disabled={!app.detected}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Play size={12} /> 启动
                  </button>
                </div>
              ))}
              {filteredApps.length === 0 && (
                <p className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">
                  没有找到匹配的应用。
                </p>
              )}
            </div>
          )}
        </>
      )}

      {tab === 'files' && (
        <>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => void pickFolder()}
                className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <FolderOpen size={13} /> 选择文件夹
              </button>
              <button
                onClick={() => void openWorkspace()}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50"
              >
                <AppWindow size={12} /> Agent OS 工作区
              </button>
              <button
                onClick={() => void loadFolder(filesPath)}
                disabled={!filesPath || filesLoading}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <RefreshCw size={12} className={filesLoading ? 'animate-spin' : ''} /> 刷新
              </button>
              <button
                onClick={() => void openFolder(filesPath)}
                disabled={!filesPath}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <ExternalLink size={12} /> 在资源管理器打开
              </button>
            </div>
            <p className="mt-2 break-all text-[11px] text-slate-500">
              {filesPath || '还没有选择文件夹。选择后，Agent OS 只能访问这个目录及其子目录。'}
            </p>
            {listing && listing.parent && listing.parent !== listing.path && (
              <button
                onClick={() => void loadFolder(listing.parent)}
                className="mt-2 inline-flex items-center gap-1 text-[11px] text-blue-600 hover:text-blue-700"
              >
                <ChevronRight size={12} className="rotate-180" /> 上一级
              </button>
            )}
          </div>

          {filesError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {filesError}
            </div>
          )}

          {filesLoading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 size={18} className="animate-spin" />
              <span className="ml-2">正在读取文件夹…</span>
            </div>
          ) : listing ? (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
              <div className="grid grid-cols-[1fr_90px_130px_120px] gap-2 border-b border-slate-100 px-4 py-2 text-[10px] font-medium text-slate-400">
                <span>名称</span>
                <span>大小</span>
                <span>修改时间</span>
                <span className="text-right">操作</span>
              </div>
              <div className="max-h-[520px] overflow-y-auto">
                {listing.entries.map((entry) => (
                  <div
                    key={entry.path}
                    className="grid grid-cols-[1fr_90px_130px_120px] items-center gap-2 border-b border-slate-50 px-4 py-2.5 last:border-0 hover:bg-slate-50/60"
                  >
                    <button
                      onClick={() => (entry.type === 'folder' ? void loadFolder(entry.path) : undefined)}
                      className="flex min-w-0 items-center gap-2 text-left"
                    >
                      {entry.type === 'folder' ? (
                        <FolderOpen size={15} className="shrink-0 text-amber-500" />
                      ) : (
                        <FileText size={15} className="shrink-0 text-slate-400" />
                      )}
                      <span className="truncate text-xs text-slate-700">{entry.name}</span>
                    </button>
                    <span className="text-[11px] text-slate-400">
                      {entry.type === 'folder' ? '文件夹' : formatBytes(entry.size)}
                    </span>
                    <span className="text-[11px] text-slate-400">{formatTime(entry.modifiedAt)}</span>
                    <div className="flex justify-end gap-1">
                      {entry.type === 'folder' ? (
                        <button
                          onClick={() => void loadFolder(entry.path)}
                          className="rounded-full px-2 py-1 text-[10px] text-blue-600 hover:bg-blue-50"
                        >
                          打开
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={() => setPendingFile(entry)}
                            className="rounded-full px-2 py-1 text-[10px] text-blue-600 hover:bg-blue-50"
                          >
                            打开
                          </button>
                          <button
                            onClick={() => void reveal(entry.path)}
                            className="rounded-full px-2 py-1 text-[10px] text-slate-500 hover:bg-slate-100"
                          >
                            定位
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
                {listing.entries.length === 0 && (
                  <p className="py-10 text-center text-sm text-slate-500">这个文件夹是空的。</p>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <FolderOpen size={26} className="mx-auto text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-700">选择一个文件夹开始</p>
              <p className="mt-1 text-xs text-slate-500">Agent OS 不会扫描整个硬盘。</p>
            </div>
          )}
        </>
      )}

      {tab === 'tools' && (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              本地工具来自已注册适配器；调用前会展示参数、权限和风险。
            </p>
            <button
              onClick={() => void loadTools()}
              disabled={toolsLoading}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              <RefreshCw size={12} className={toolsLoading ? 'animate-spin' : ''} /> 刷新
            </button>
          </div>
          {toolsError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {toolsError}
            </div>
          )}
          {toolsLoading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 size={18} className="animate-spin" />
              <span className="ml-2">正在读取本地工具…</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {tools.map((tool) => (
                <article key={tool.toolId} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Wrench size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-slate-900">{tool.name}</p>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">
                          {tool.appId}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">
                          Level {tool.permissionLevel}
                        </span>
                        {tool.requiresApproval && (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] text-amber-700">
                            需确认
                          </span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">{tool.description}</p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        副作用：{tool.sideEffects.join('、') || '无'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <button
                      onClick={() => openTool(tool)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Play size={12} /> 运行
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'artifacts' && (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500">工具生成的成果文件，保存在 Agent OS 工作区。</p>
            <button
              onClick={() => void loadArtifacts()}
              disabled={artifactsLoading}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              <RefreshCw size={12} className={artifactsLoading ? 'animate-spin' : ''} /> 刷新
            </button>
          </div>
          {artifactsError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {artifactsError}
            </div>
          )}
          {artifactsLoading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 size={18} className="animate-spin" />
              <span className="ml-2">正在读取成果文件…</span>
            </div>
          ) : artifacts.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">
              还没有成果文件。运行 LibreOffice 或 FFmpeg 工具后会显示在这里。
            </p>
          ) : (
            <div className="space-y-2">
              {artifacts.map((artifact) => (
                <div
                  key={artifact.id}
                  className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-card"
                >
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                    {artifact.kind}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs text-slate-700" title={artifact.path}>
                      {artifact.path}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {formatBytes(artifact.size)} · {formatTime(artifact.createdAt)}
                    </p>
                  </div>
                  <button
                    onClick={() => void openArtifact(artifact.path)}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[10px] text-slate-600 hover:bg-slate-50"
                  >
                    <ExternalLink size={11} /> 打开
                  </button>
                  <button
                    onClick={() => void revealArtifact(artifact.path)}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[10px] text-slate-600 hover:bg-slate-50"
                  >
                    <FolderOpen size={11} /> 定位
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'jobs' && (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500">最近 50 次工具执行记录。</p>
            <button
              onClick={() => void loadJobs()}
              disabled={jobsLoading}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              <RefreshCw size={12} className={jobsLoading ? 'animate-spin' : ''} /> 刷新
            </button>
          </div>
          {jobsError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {jobsError}
            </div>
          )}
          {jobsLoading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 size={18} className="animate-spin" />
              <span className="ml-2">正在读取运行记录…</span>
            </div>
          ) : jobs.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">
              还没有运行记录。
            </p>
          ) : (
            <div className="space-y-2">
              {jobs.map((job) => (
                <div key={job.id} className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-card">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${statusStyle(job.status)}`}>
                      {job.status}
                    </span>
                    <span className="text-xs font-medium text-slate-800">{job.toolId}</span>
                    <span className="ml-auto text-[10px] text-slate-400">{formatTime(job.startedAt)}</span>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-slate-500">
                    {job.message || job.error || '无消息'}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    耗时 {job.durationMs} ms · {job.progress}%
                  </p>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600 shadow-card">
        <div className="flex items-center gap-1.5 font-semibold text-slate-800">
          <ShieldCheck size={14} className="text-emerald-600" /> 文件与应用权限
        </div>
        <p className="mt-1">
          只访问你主动选择的文件夹；启动应用和打开文件需要确认；可执行文件、脚本、快捷方式不会通过“打开文件”直接运行。所有操作写入审计。
        </p>
        <div className="mt-2 flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
          <AlertTriangle size={13} className="mt-0.5 shrink-0" />
          应用启动、Office/浏览器自动化仍会在后续阶段逐步接入；当前第一阶段只做应用扫描、启动和文件资源管理器。
        </div>
      </div>

      <ConfirmActionDialog
        open={Boolean(pendingApp)}
        title="启动本地应用"
        description="确认要启动这个应用吗？"
        details={pendingApp ? `${pendingApp.name}\n${pendingApp.launchTarget}` : ''}
        warning="应用会在你的 Windows 账户下运行，可能弹出登录或更新窗口。"
        confirmLabel="确认启动"
        busy={appBusy}
        onConfirm={() => void launchApp()}
        onClose={() => {
          if (!appBusy) setPendingApp(null)
        }}
      />

      <ConfirmActionDialog
        open={Boolean(pendingFile)}
        title="打开文件"
        description="会用系统默认应用打开这个文件。"
        details={pendingFile?.path ?? ''}
        warning="可执行文件、脚本、快捷方式已被拦截。请确认文件来源可信。"
        confirmLabel="确认打开"
        busy={fileBusy}
        onConfirm={() => void openFile()}
        onClose={() => {
          if (!fileBusy) setPendingFile(null)
        }}
      />

      <LocalToolDialog
        open={Boolean(dialogTool)}
        tool={dialogTool}
        busy={toolBusy}
        response={toolResponse}
        error={toolError}
        onClose={() => {
          if (toolBusy) return
          setDialogTool(null)
          setToolResponse(null)
          setToolError('')
        }}
        onRun={(args) => void runTool(args)}
        onOpenArtifact={(path) => void openArtifact(path)}
        onRevealArtifact={(path) => void revealArtifact(path)}
      />
    </div>
  )
}
