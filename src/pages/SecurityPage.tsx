import { ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AuditLog, PermissionAction, SecurityProfile } from '../lib/types'
import { formatTime } from '../lib/ui'
import { errorMessage, getBridge } from '../lib/api'

export function SecurityPage({
  permissions,
  auditLogs,
}: {
  permissions: PermissionAction[]
  auditLogs: AuditLog[]
}) {
  const [profile, setProfile] = useState<SecurityProfile>('standard')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    void getBridge()
      .getSecurityProfile()
      .then(setProfile)
      .catch((error) => setMessage(errorMessage(error)))
  }, [])

  async function saveProfile() {
    setSaving(true)
    setMessage('')
    try {
      const next = await getBridge().setSecurityProfile(profile)
      setProfile(next)
      setMessage('安全模式已保存，新操作立即生效。')
    } catch (error) {
      setMessage(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const PROFILE_OPTIONS: Array<{ value: SecurityProfile; label: string; description: string }> = [
    { value: 'readonly', label: '只读', description: '禁止写入、删除、执行进程、联网和外部发送；只能查看。' },
    { value: 'standard', label: '标准（推荐）', description: '允许工作区内读写与启动应用，高风险操作仍需确认；禁止外部发送。' },
    { value: 'developer', label: '开发者', description: '允许技能脚本和网络访问；高风险脚本会记录，但仍建议确认。' },
    { value: 'full', label: '完全', description: '不额外拦截，仅保留各工具自身的确认和审计。' },
  ]

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">安全中心</h2>
        <p className="text-sm text-slate-500">模型只能提出计划，不能自己动手。所有真实操作都必须经过权限检查和审计。</p>
      </div>

      <section className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">当前安全模式</h3>
            <p className="mt-1 text-xs text-slate-600">{PROFILE_OPTIONS.find((item) => item.value === profile)?.description}</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={profile}
              onChange={(event) => setProfile(event.target.value as SecurityProfile)}
              className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-emerald-500"
            >
              {PROFILE_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
            <button
              onClick={() => void saveProfile()}
              disabled={saving}
              className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? '保存中…' : '保存'}
            </button>
          </div>
        </div>
        {message && <p className="mt-3 text-xs text-slate-600">{message}</p>}
        <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-4">
          {PROFILE_OPTIONS.map((item) => (
            <div key={item.value} className={`rounded-xl border px-3 py-2 text-[10px] leading-relaxed ${item.value === profile ? 'border-emerald-300 bg-white text-slate-700' : 'border-slate-200 bg-white/60 text-slate-500'}`}>
              <p className="font-semibold">{item.label}</p>
              <p className="mt-0.5">{item.description}</p>
            </div>
          ))}
        </div>
      </section>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {permissions.map((permission) => (
          <article key={permission.level} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-sm font-bold text-blue-700">
                L{permission.level}
              </span>
              <p className="text-sm font-bold text-slate-900">{permission.label}</p>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">{permission.description}</p>
            <p className={`mt-2 text-[11px] font-semibold ${permission.needsApproval ? 'text-amber-700' : 'text-emerald-700'}`}>
              {permission.needsApproval ? '每次执行都需要你确认' : '不需要审批'}
            </p>
          </article>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
        <div className="mb-3 flex items-center gap-2">
          <ShieldCheck size={16} className="text-emerald-600" />
          <h3 className="text-sm font-bold text-slate-900">操作审计</h3>
          <span className="ml-auto text-xs text-slate-400">最近 {auditLogs.length} 条</span>
        </div>

        {auditLogs.length === 0 ? (
          <p className="text-xs text-slate-500">还没有审计记录。</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400">
                  <th className="px-2 py-2 font-medium">时间</th>
                  <th className="px-2 py-2 font-medium">动作</th>
                  <th className="px-2 py-2 font-medium">对象</th>
                  <th className="px-2 py-2 font-medium">授权</th>
                  <th className="px-2 py-2 font-medium">结果</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id} className="border-b border-slate-50 text-slate-600 last:border-0">
                    <td className="whitespace-nowrap px-2 py-2 text-slate-400">{formatTime(log.at)}</td>
                    <td className="whitespace-nowrap px-2 py-2 font-medium text-slate-700">{log.action}</td>
                    <td className="max-w-[280px] truncate px-2 py-2">{log.target || '-'}</td>
                    <td className="whitespace-nowrap px-2 py-2">{log.approval || '-'}</td>
                    <td className="whitespace-nowrap px-2 py-2">{log.result || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800">
        <p className="font-semibold">撤销边界</p>
        <p className="mt-1">
          只有工具明确支持回滚时，才会提供真正的撤销。第一阶段没有真实文件操作，因此这里展示的是审批与审计能力，不会假装可以撤销所有操作。
        </p>
      </div>
    </div>
  )
}
