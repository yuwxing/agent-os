import { ArrowRight, Bot, CheckCircle2, ShieldCheck } from 'lucide-react'
import type { Agent } from '../lib/types'

export function AgentStorePage({ agents, onTeam }: { agents: Agent[]; onTeam: () => void }) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Agent 商店</h2>
          <p className="text-sm text-slate-500">当前展示本地已安装 Agent；在线市场和安装器尚未接入，不会显示假商品。</p>
        </div>
        <button onClick={onTeam} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:border-blue-300">
          查看团队 <ArrowRight size={13} />
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {agents.map((agent) => (
          <section key={agent.id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex items-start justify-between gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <Bot size={19} />
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">
                <CheckCircle2 size={11} /> 已安装
              </span>
            </div>
            <h3 className="mt-3 text-sm font-bold text-slate-900">{agent.name}</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">{agent.role}</p>
            <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-slate-400">{agent.systemPrompt}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {agent.tools.slice(0, 4).map((tool) => (
                <span key={tool} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">{tool}</span>
              ))}
              {agent.tools.length === 0 && <span className="text-[10px] text-slate-400">暂无专用工具</span>}
            </div>
          </section>
        ))}
      </div>

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800">
        <div className="flex items-center gap-1.5 font-semibold"><ShieldCheck size={14} /> 在线商店尚未接入</div>
        <p className="mt-1">后续将加入 Agent manifest、版本、权限声明、签名校验和本地安装/卸载；当前不会下载或安装任何第三方 Agent。</p>
      </section>
    </div>
  )
}
