import { useCallback, useEffect, useState } from 'react'
import {
  ArrowLeft,
  ExternalLink,
  FileText,
  Folder,
  FolderOpen,
  HardDrive,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import type { ArtifactInfo, FolderListing } from '../lib/types'
import { errorMessage, getBridge } from '../lib/api'

function sizeText(bytes: number): string {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`
}

function timeText(iso: string): string {
  if (!iso) return ''
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString('zh-CN')
}

export function FileSpacePage({ artifacts }: { artifacts: ArtifactInfo[] }) {
  const [workspace, setWorkspace] = useState('')
  const [listing, setListing] = useState<FolderListing | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async (path: string) => {
    setBusy(true)
    setError('')
    try {
      setListing(await getBridge().listFolder(path))
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void getBridge()
      .workspacePath()
      .then((path) => {
        setWorkspace(path)
        return load(path)
      })
      .catch((cause) => setError(errorMessage(cause)))
  }, [load])

  async function openFolder(path: string) {
    try {
      const result = await getBridge().openFolder(path)
      if (!result.result.ok) throw new Error(result.result.summary)
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  async function openFile(path: string) {
    try {
      const result = await getBridge().openFile(path, true)
      if (!result.result.ok) throw new Error(result.result.summary)
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  async function reveal(path: string) {
    try {
      await getBridge().revealPath(path)
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">文件空间</h2>
          <p className="text-sm text-slate-500">只浏览工作区和已经授权的目录；不会读取整块硬盘。</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => workspace && void openFolder(workspace)}
            disabled={!workspace}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:border-blue-300 disabled:opacity-40"
          >
            <FolderOpen size={14} /> 打开工作区
          </button>
          <button
            onClick={() => listing && void load(listing.path)}
            disabled={!listing || busy}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:border-blue-300 disabled:opacity-40"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} 刷新
          </button>
        </div>
      </div>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <HardDrive size={15} className="text-blue-600" />
          <span>工作区：{workspace || '未获取'}</span>
        </div>
        {listing && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              onClick={() => void load(listing.parent)}
              disabled={!listing.parent || busy}
              className="rounded-full border border-slate-200 p-1.5 text-slate-500 hover:text-blue-700 disabled:opacity-30"
              title="返回上一级"
            >
              <ArrowLeft size={14} />
            </button>
            <span className="min-w-0 flex-1 truncate text-xs text-slate-600">{listing.path}</span>
          </div>
        )}
        {error && <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
        <div className="mt-3 divide-y divide-slate-100">
          {busy && !listing ? (
            <div className="py-10 text-center text-xs text-slate-400">
              <Loader2 size={18} className="mx-auto animate-spin" />
            </div>
          ) : listing && listing.entries.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">工作区还是空的。任务生成的文件会出现在这里。</p>
          ) : (
            listing?.entries.map((entry) => (
              <div key={entry.path} className="flex items-center gap-3 py-2.5">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${entry.type === 'folder' ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500'}`}>
                  {entry.type === 'folder' ? <Folder size={15} /> : <FileText size={15} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-slate-800">{entry.name}</p>
                  <p className="text-[10px] text-slate-400">
                    {entry.type === 'folder' ? '文件夹' : sizeText(entry.size)} · {timeText(entry.modifiedAt)}
                  </p>
                </div>
                {entry.type === 'folder' ? (
                  <div className="flex gap-1">
                    <button onClick={() => void load(entry.path)} className="rounded-full px-2 py-1 text-[11px] text-blue-600 hover:bg-blue-50">打开</button>
                    <button onClick={() => void openFolder(entry.path)} className="rounded-full px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-50">资源管理器</button>
                  </div>
                ) : (
                  <div className="flex gap-1">
                    <button onClick={() => void openFile(entry.path)} className="rounded-full px-2 py-1 text-[11px] text-blue-600 hover:bg-blue-50">打开</button>
                    <button onClick={() => void reveal(entry.path)} className="rounded-full px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-50">定位</button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">最近成果</h3>
            <p className="mt-0.5 text-xs text-slate-500">工具和任务真实生成的文件，按时间倒序。</p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-500">{artifacts.length} 个</span>
        </div>
        <div className="mt-3 divide-y divide-slate-100">
          {artifacts.slice(0, 12).map((artifact) => (
            <div key={artifact.id} className="flex items-center gap-3 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <FileText size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-slate-800">{artifact.path.split(/[\\/]/).pop()}</p>
                <p className="truncate text-[10px] text-slate-400">{artifact.kind} · {sizeText(artifact.size)} · {timeText(artifact.createdAt)}</p>
              </div>
              <button onClick={() => void openFile(artifact.path)} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] text-blue-600 hover:bg-blue-50">
                <ExternalLink size={12} /> 打开
              </button>
            </div>
          ))}
          {artifacts.length === 0 && <p className="py-8 text-center text-xs text-slate-400">还没有成果文件。</p>}
        </div>
      </section>
    </div>
  )
}
