import {
  AppWindow,
  Bot,
  Brain,
  Clapperboard,
  Cpu,
  FolderOpen,
  GitPullRequest,
  Home,
  ListChecks,
  Network,
  Puzzle,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Workflow,
} from 'lucide-react'
import type { Tab } from '../lib/types'

const NAV: Array<{ id: Tab; label: string; icon: typeof Home }> = [
  { id: 'shell', label: '我的桌面', icon: Home },
  { id: 'desktop', label: '经典工作台', icon: Home },
  { id: 'dualai', label: 'AI 助手', icon: GitPullRequest },
  { id: 'life', label: '生活助手', icon: Sun },
  { id: 'tasks', label: '任务中心', icon: ListChecks },
  { id: 'files', label: '文件空间', icon: FolderOpen },
  { id: 'models', label: '模型中心', icon: Cpu },
  { id: 'mesh', label: '设备网络', icon: Network },
  { id: 'team', label: '智能体团队', icon: Users },
  { id: 'workflows', label: '工作流', icon: Workflow },
  { id: 'memory', label: '个人记忆', icon: Brain },
  { id: 'agentStore', label: 'Agent 商店', icon: Bot },
  { id: 'skillStore', label: 'Skill 商店', icon: Puzzle },
  { id: 'workspace', label: '本地应用', icon: AppWindow },
  { id: 'comic', label: 'AI 漫剧', icon: Clapperboard },
  { id: 'security', label: '安全中心', icon: ShieldCheck },
  { id: 'settings', label: '系统设置', icon: Settings },
]

export function Sidebar({
  tab,
  onTab,
  pendingCount,
  version,
}: {
  tab: Tab
  onTab: (tab: Tab) => void
  pendingCount: number
  version: string
}) {
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="px-5 pb-5 pt-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-emerald-500 text-white shadow-lg shadow-blue-500/20">
            <Sparkles size={19} />
          </span>
          <div>
            <p className="text-base font-bold leading-tight text-slate-900">Agent OS</p>
            <p className="text-xs text-slate-500">智能体桌面环境</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3">
        {NAV.map((item) => {
          const Icon = item.icon
          const active = tab === item.id
          return (
            <button
              key={item.id}
              onClick={() => onTab(item.id)}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
                active
                  ? 'bg-blue-50 font-semibold text-blue-700'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon size={17} />
              <span className="flex-1">{item.label}</span>
              {item.id === 'tasks' && pendingCount > 0 && (
                <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-semibold text-white">
                  {pendingCount}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      <div className="space-y-3 border-t border-slate-100 p-4">
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-emerald-800">本地运行中</p>
            <p className="truncate text-[11px] text-emerald-700/70">数据只存在这台电脑</p>
          </div>
        </div>
        <p className="px-1 text-[11px] text-slate-400">
          Agent OS {version} · 不依赖 SI 互联网
        </p>
      </div>
    </aside>
  )
}
