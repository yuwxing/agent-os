import { AlertTriangle, Loader2, Package, ShieldAlert } from 'lucide-react'
import type { SkillPackageInfo } from '../../shared/types'

export function SkillInstallDialog({
  info,
  busy,
  onClose,
  onInstall,
}: {
  info: SkillPackageInfo | null
  busy: boolean
  onClose: () => void
  onInstall: () => void
}) {
  if (!info) return null
  const update = info.installed
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Package size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900">{info.name}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              版本 {info.version}
              {update ? ` · 已安装 ${info.installedVersion || '未知版本'}，将覆盖为新版本` : ' · 本地技能包'}
            </p>
          </div>
          <button onClick={onClose} disabled={busy} className="rounded-full px-2 py-1 text-xs text-slate-400 hover:bg-slate-100">
            关闭
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 text-xs leading-relaxed text-slate-600">
          <p className="text-slate-700">{info.description || '没有说明'}</p>

          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-amber-800">
            <p className="flex items-center gap-1.5 font-semibold"><ShieldAlert size={14} /> 安装不会自动运行脚本</p>
            <p className="mt-1">安装后，技能只会出现在本地技能列表；运行前仍会展示脚本并要求你确认。</p>
          </div>

          <div>
            <p className="font-semibold text-slate-800">可执行脚本（{info.scripts.length}）</p>
            {info.scripts.length ? (
              <ul className="mt-1 max-h-40 overflow-auto rounded-lg bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-600">
                {info.scripts.map((script) => <li key={script}>{script}</li>)}
              </ul>
            ) : (
              <p className="mt-1 text-slate-400">没有脚本，只有说明文档。</p>
            )}
          </div>

          {info.requiresBins.length > 0 && (
            <div>
              <p className="font-semibold text-slate-800">依赖命令</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {info.requiresBins.map((bin) => (
                  <span key={bin} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">{bin}</span>
                ))}
              </div>
            </div>
          )}

          {info.permissions.length > 0 && (
            <div>
              <p className="font-semibold text-slate-800">权限声明</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {info.permissions.map((permission) => (
                  <span key={permission} className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] text-violet-700">{permission}</span>
                ))}
              </div>
            </div>
          )}

          {info.warnings.length > 0 && (
            <div className="rounded-xl border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-rose-700">
              <p className="flex items-center gap-1.5 font-semibold"><AlertTriangle size={14} /> 注意事项</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {info.warnings.map((warning) => <li key={warning}>{warning}</li>)}
              </ul>
            </div>
          )}

          <p className="truncate text-[10px] text-slate-400" title={info.path}>来源：{info.path}</p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <button onClick={onClose} disabled={busy} className="rounded-full border border-slate-200 px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-40">
            取消
          </button>
          <button onClick={onInstall} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
            {busy && <Loader2 size={12} className="animate-spin" />}
            {busy ? '正在安装…' : update ? '覆盖安装' : '安装技能'}
          </button>
        </div>
      </div>
    </div>
  )
}
