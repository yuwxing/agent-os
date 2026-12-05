import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, BookOpen, Loader2, Play, X } from 'lucide-react'
import type { LocalSkill, SkillDetails, SkillRunResult } from '../lib/types'
import { errorMessage, getBridge } from '../lib/api'

export function SkillRunnerDialog({
  skill,
  onClose,
}: {
  skill: LocalSkill | null
  onClose: () => void
}) {
  const [details, setDetails] = useState<SkillDetails | null>(null)
  const [script, setScript] = useState('')
  const [args, setArgs] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<SkillRunResult | null>(null)

  useEffect(() => {
    if (!skill) return
    let alive = true
    setLoading(true)
    setError('')
    setResult(null)
    setDetails(null)
    setScript('')
    setArgs('')
    void getBridge()
      .readSkill(skill.path)
      .then((next) => {
        if (!alive) return
        setDetails(next)
        setScript(next.scripts[0] ?? '')
      })
      .catch((cause) => {
        if (alive) setError(errorMessage(cause))
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [skill])

  const argList = useMemo(
    () =>
      args
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    [args],
  )

  async function run(): Promise<void> {
    if (!skill || !script) {
      setError('没有可运行的脚本')
      return
    }
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const next = await getBridge().runSkillScript(skill.path, script, argList)
      setResult(next)
      if (!next.ok) setError(`脚本退出码 ${next.exitCode ?? '未知'}`)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  if (!skill) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] text-slate-400">Skill / {skill.source}</p>
            <h3 className="truncate text-base font-bold text-slate-900">{skill.name}</h3>
            <p className="mt-1 line-clamp-2 text-xs text-slate-500">{skill.description}</p>
          </div>
          <button
            onClick={onClose}
            disabled={busy}
            className="rounded-full border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 disabled:opacity-40"
          >
            <X size={15} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 size={18} className="mr-2 animate-spin" /> 读取技能说明…
            </div>
          ) : (
            <>
              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {error}
                </div>
              )}

              <section className="rounded-2xl border border-slate-200 p-4">
                <div className="flex items-center gap-2">
                  <Play size={15} className="text-emerald-700" />
                  <h4 className="text-sm font-bold text-slate-900">运行脚本</h4>
                </div>
                {details?.scripts.length ? (
                  <>
                    <label className="mt-3 block text-xs text-slate-600">
                      脚本
                      <select
                        value={script}
                        onChange={(event) => setScript(event.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                      >
                        {details.scripts.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="mt-3 block text-xs text-slate-600">
                      参数（每行一个，不会经过 shell）
                      <textarea
                        value={args}
                        onChange={(event) => setArgs(event.target.value)}
                        rows={3}
                        className="mt-1 w-full rounded-xl border border-slate-200 p-3 font-mono text-xs outline-none focus:border-emerald-500"
                        placeholder="例如：&#10;--help"
                      />
                    </label>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => void run()}
                        disabled={busy || !script}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
                      >
                        {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                        {busy ? '执行中…' : '运行'}
                      </button>
                      <span className="text-[10px] text-slate-400">
                        仅执行技能目录内的脚本；路径和参数不经 shell。
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="mt-3 text-xs text-slate-500">
                    这个 Skill 只有说明，没有可执行脚本。可以在下方阅读说明，或把任务交给 Agent。
                  </p>
                )}
              </section>

              {result && (
                <section className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-slate-900">执行结果</h4>
                    <span className={`rounded-full px-2.5 py-1 text-[10px] ${result.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                      {result.ok ? '成功' : '失败'} · {result.durationMs}ms
                    </span>
                  </div>
                  <p className="mt-2 break-all font-mono text-[10px] text-slate-400">{result.command}</p>
                  <pre className="mt-2 max-h-64 overflow-auto rounded-xl bg-slate-950 p-3 text-[11px] leading-relaxed text-slate-100">{result.stdout || result.stderr || '（无输出）'}</pre>
                </section>
              )}

              <details className="rounded-2xl border border-slate-200 p-4">
                <summary className="flex cursor-pointer items-center gap-2 text-sm font-bold text-slate-900">
                  <BookOpen size={15} className="text-blue-600" /> 读取 SKILL.md
                </summary>
                <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-700">
                  {details?.instructions || '（没有说明）'}
                </pre>
              </details>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
