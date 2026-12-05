import { useEffect, useState } from 'react'
import { Download, Loader2, RefreshCw, ShieldCheck } from 'lucide-react'
import type { UpdateInfo } from '../../shared/types'
import { errorMessage, getBridge } from '../lib/api'

export function UpdatePanel() {
  const [manifestUrl, setManifestUrl] = useState('')
  const [info, setInfo] = useState<UpdateInfo | null>(null)
  const [checking, setChecking] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const saved = window.localStorage.getItem('agent-os-update-manifest-url')
    if (saved) setManifestUrl(saved)
  }, [])

  async function check() {
    const url = manifestUrl.trim()
    if (!url) {
      setError('请填写更新清单 URL')
      return
    }
    setChecking(true)
    setError('')
    setMessage('')
    try {
      const next = await getBridge().checkForUpdate(url)
      setInfo(next)
      window.localStorage.setItem('agent-os-update-manifest-url', url)
      setMessage(next.available ? `发现新版本 ${next.latestVersion}` : `当前已是最新版本 ${next.currentVersion}`)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setChecking(false)
    }
  }

  async function download() {
    const url = manifestUrl.trim()
    if (!url) return
    setDownloading(true)
    setError('')
    setMessage('')
    try {
      const result = await getBridge().downloadUpdate(url)
      if (result.ok) setMessage(result.message)
      else setMessage(result.message)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
      <div className="flex items-center gap-2">
        <RefreshCw size={16} className="text-emerald-600" />
        <h3 className="text-sm font-bold text-slate-900">版本与更新</h3>
        {info && (
          <span className={`ml-auto rounded-full px-2.5 py-1 text-[10px] font-semibold ${info.available ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>
            {info.available ? `可更新到 ${info.latestVersion}` : `已是最新 ${info.currentVersion}`}
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          value={manifestUrl}
          onChange={(event) => setManifestUrl(event.target.value)}
          placeholder="https://example.com/update.json"
          className="min-w-[260px] flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-700 outline-none focus:border-emerald-400"
        />
        <button
          onClick={() => void check()}
          disabled={checking}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"
        >
          {checking ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
          {checking ? '检查中…' : '检查更新'}
        </button>
        {info?.available && (
          <button
            onClick={() => void download()}
            disabled={downloading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {downloading ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
            {downloading ? '下载中…' : '下载并安装'}
          </button>
        )}
      </div>

      {info?.notes && (
        <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
          <p className="font-semibold text-slate-700">更新说明</p>
          <p className="mt-1 whitespace-pre-wrap">{info.notes}</p>
        </div>
      )}

      {message && <p className="mt-3 text-xs text-emerald-700">{message}</p>}
      {error && <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}

      <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-400">
        <ShieldCheck size={12} className="mt-0.5 shrink-0" />
        只允许 HTTPS（localhost 调试可用 HTTP）；安装包必须通过 SHA256 校验。下载后会打开安装程序，由你确认安装。
      </p>
    </div>
  )
}
