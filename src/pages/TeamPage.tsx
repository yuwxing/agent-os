import { Bot, ShieldCheck, Wrench } from 'lucide-react'
import type { Agent } from '../lib/types'

export function TeamPage({ agents }: { agents: Agent[] }) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">智能体团队</h2>
        <p className="text-sm text-slate-500">总指挥负责理解目标、拆解任务；专业角色负责各自领域。当前阶段只做规划与分工。</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {agents.map((agent) => (
          <article key={agent.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
                <Bot size={20} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">{agent.name}</p>
                <p className="truncate text-xs text-slate-500">{agent.role}</p>
              </div>
              <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> 待命
              </span>
            </div>

            <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-slate-600">{agent.systemPrompt}</p>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1">
                <Wrench size={11} /> {agent.tools.length > 0 ? `${agent.tools.length} 个工具` : '工具将在后续阶段接入'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1">
                <ShieldCheck size={11} /> 受权限中心约束
              </span>
            </div>
          </article>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600 shadow-card">
        <p className="font-semibold text-slate-800">关于“真实执行”</p>
        <p className="mt-1">
          模型生成计划和工具选择，并等待你批准；计划中的本地工具（文件、应用、Office、浏览器、视频等）会在批准后自动执行，并经过权限检查和审计。计划外操作不会执行。
        </p>
      </div>
    </div>
  )
}
