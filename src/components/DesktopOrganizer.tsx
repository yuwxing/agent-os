import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Archive,
  CalendarDays,
  CheckCircle2,
  FolderOpen,
  FolderTree,
  Images,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import type {
  OrganizationMode,
  OrganizationPreview,
  OrganizationResult,
  OrganizationSource,
} from '../lib/types'
import { errorMessage, getBridge } from '../lib/api'

export interface OrganizeRequest {
  source: OrganizationSource
  mode: OrganizationMode
  nonce: number
}

function sizeText(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`
}

const MODE_META: Record<OrganizationMode, { label: string; title: string; action: string }> = {
  type: { label: '按类型', title: '整理方案', action: '开始整理' },
  date: { label: '按日期', title: '按日期归档方案', action: '开始归档' },
  photos: { label: '重复照片', title: '重复照片检查', action: '清理重复照片' },
}

export function DesktopOrganizer({
  onRefresh,
  request,
}: {
  onRefresh?: () => void
  request?: OrganizeRequest
}) {
  const [source, setSource] = useState<OrganizationSource>('desktop')
  const [mode, setMode] = useState<OrganizationMode>('type')
  const [preview, setPreview] = useState<OrganizationPreview | null>(null)
  const [result, setResult] = useState<OrganizationResult | null>(null)
  const [lastAction, setLastAction] = useState<'apply' | 'undo' | null>(null)
  const [busy, setBusy] = useState<'preview' | 'apply' | 'undo' | null>(null)
  const [error, setError] = useState('')

  async function loadPreview(nextSource = source, nextMode = mode) {
    setSource(nextSource)
    setMode(nextMode)
    setBusy('preview')
    setError('')
    setResult(null)
    setLastAction(null)
    try {
      setPreview(await getBridge().previewOrganization(nextSource, nextMode))
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(null)
    }
  }

  useEffect(() => {
    if (request && request.nonce > 0) {
      setPreview(null)
      setResult(null)
      setLastAction(null)
      void loadPreview(request.source, request.mode)
    }
  }, [request?.nonce])

  async function apply() {
    if (!preview) return
    setBusy('apply')
    setError('')
    try {
      const next = await getBridge().applyOrganization(source, mode)
      setPreview(null)
      setResult(next)
      setLastAction('apply')
      onRefresh?.()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(null)
    }
  }

  async function undo() {
    setBusy('undo')
    setError('')
    try {
      const next = await getBridge().undoOrganization()
      setPreview(null)
      setResult(next)
      setLastAction('undo')
      onRefresh?.()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(null)
    }
  }

  async function openTarget() {
    if (!result?.targetRoot) return
    try {
      const response = await getBridge().openFolder(result.targetRoot)
      if (!response.result.ok) throw new Error(response.result.error?.message ?? response.result.summary)
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  function chooseSource(next: OrganizationSource) {
    setSource(next)
    setPreview(null)
    setResult(null)
    setError('')
  }

  function chooseMode(next: OrganizationMode) {
    setMode(next)
    setPreview(null)
    setResult(null)
    setError('')
  }

  const modeMeta = MODE_META[mode]
  const sourceLabel = source === 'downloads' ? '下载文件夹' : '桌面'
  const actionLabel = mode === 'photos' ? '查找重复照片' : mode === 'date' ? '查看归档方案' : '查看整理方案'

  return (
    <>
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
            <FolderTree size={21} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">整理文件</h3>
              <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
                一键完成
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              桌面或下载文件夹：按类型、按日期，或只清理重复照片；先看方案，确认后才移动。
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void undo()}
              disabled={busy !== null}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-800 disabled:opacity-40"
            >
              {busy === 'undo' ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
              撤销上次
            </button>
            <button
              onClick={() => void loadPreview()}
              disabled={busy !== null}
              className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:opacity-40"
            >
              {busy === 'preview' ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              {actionLabel}
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-slate-500">整理哪里</span>
          <div className="inline-flex rounded-full bg-slate-100 p-0.5">
            {(['desktop', 'downloads'] as const).map((item) => (
              <button
                key={item}
                onClick={() => chooseSource(item)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  source === item ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {item === 'desktop' ? '桌面' : '下载'}
              </button>
            ))}
          </div>
          <span className="ml-2 text-[11px] font-medium text-slate-500">怎么整理</span>
          <div className="inline-flex rounded-full bg-slate-100 p-0.5">
            {(Object.keys(MODE_META) as OrganizationMode[]).map((item) => (
              <button
                key={item}
                onClick={() => chooseMode(item)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  mode === item ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {item === 'date' ? <CalendarDays size={12} /> : item === 'photos' ? <Images size={12} /> : <Archive size={12} />}
                {MODE_META[item].label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck size={13} className="text-emerald-600" />
            只移动，不删除
          </span>
          <span className="inline-flex items-center gap-1">
            <Archive size={13} />
            放进「整理归档」
          </span>
          <span>快捷方式、系统文件保持不动</span>
          <span>也可以直接说“整理下载”或“清理重复照片”</span>
        </div>

        {error && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-relaxed text-rose-700">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            <span className="min-w-0 flex-1">{error}</span>
            <button onClick={() => setError('')} className="rounded-full p-0.5 hover:bg-rose-100">
              <X size={13} />
            </button>
          </div>
        )}

        {result && (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-start gap-2.5">
              {result.failed === 0 ? (
                <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-800">{result.message}</p>
                <p className="mt-1 break-all text-[11px] text-slate-500">{result.targetRoot}</p>
                {result.errors.length > 0 && (
                  <ul className="mt-2 space-y-1 text-[11px] text-amber-700">
                    {result.errors.slice(0, 3).map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {lastAction === 'apply' && result.moved > 0 && (
                <>
                  <button
                    onClick={() => void openTarget()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:ring-slate-300"
                  >
                    <FolderOpen size={14} />
                    打开整理文件夹
                  </button>
                  <button
                    onClick={() => void undo()}
                    disabled={busy !== null}
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 disabled:opacity-40"
                  >
                    <RotateCcw size={13} />
                    撤销这次整理
                  </button>
                </>
              )}
              <button
                onClick={() => setResult(null)}
                className="ml-auto rounded-full px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-700"
              >
                关闭
              </button>
            </div>
          </div>
        )}
      </section>

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4">
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                {mode === 'photos' ? <Images size={18} /> : mode === 'date' ? <CalendarDays size={18} /> : <FolderTree size={18} />}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold text-slate-900">{modeMeta.title}</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {mode === 'photos'
                    ? `扫描 ${preview.scannedFiles} 个文件，发现 ${preview.totalFiles} 个多余照片。`
                    : mode === 'date'
                      ? `扫描 ${preview.scannedFiles} 个文件，将按月份归档到「整理归档/按日期」。`
                      : `扫描 ${preview.scannedFiles} 个文件，将按类型归档到「整理归档」。`}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {sourceLabel} · {modeMeta.label}
                </p>
              </div>
              <button
                onClick={() => setPreview(null)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            <div className="max-h-[55vh] space-y-2 overflow-y-auto px-5 py-4">
              {preview.groups.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
                  {mode === 'photos' ? '没有发现重复照片。' : '没有需要整理的文件。'}
                </div>
              ) : (
                preview.groups.map((group) => (
                  <div
                    key={group.key}
                    className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 px-3 py-2.5"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-xs font-bold text-violet-600 ring-1 ring-slate-100">
                      {group.label.slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-800">{group.label}</p>
                        <span className="shrink-0 text-[11px] text-slate-500">
                          {group.count} 个 · {sizeText(group.size)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-400">
                        {group.examples.join('、')}
                        {group.count > group.examples.length ? '…' : ''}
                      </p>
                    </div>
                  </div>
                ))
              )}
              {preview.skipped > 0 && (
                <p className="px-1 pt-1 text-[11px] text-slate-400">
                  另有 {preview.skipped} 个非目标文件、快捷方式或系统文件保持不动。
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3">
              <p className="text-[11px] text-slate-400">
                {mode === 'photos' ? '只移动多余照片，保留一份原图。' : '不会删除文件；同名自动加编号。'}
              </p>
              <div className="flex shrink-0 gap-2">
                <button
                  onClick={() => setPreview(null)}
                  className="rounded-full px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-white"
                >
                  取消
                </button>
                <button
                  onClick={() => void apply()}
                  disabled={busy !== null || preview.totalFiles === 0}
                  className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-40"
                >
                  {busy === 'apply' ? <Loader2 size={13} className="animate-spin" /> : null}
                  {modeMeta.action}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
