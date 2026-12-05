import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AppWindow,
  Bot,
  Brain,
  ChevronDown,
  Clapperboard,
  Command,
  Cpu,
  FolderOpen,
  GitPullRequest,
  Home,
  ListChecks,
  Network,
  Puzzle,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
} from 'lucide-react'
import type { Tab } from '../lib/types'

type NavItem = { id: Tab; label: string; icon: typeof Home }

const PRIMARY: NavItem[] = [
  { id: 'shell', label: '我的桌面', icon: Home },
  { id: 'dualai', label: 'AI 助手', icon: GitPullRequest },
  { id: 'tasks', label: '任务中心', icon: ListChecks },
]

const APPS: NavItem[] = [
  { id: 'desktop', label: '经典工作台', icon: Home },
  { id: 'files', label: '文件空间', icon: FolderOpen },
  { id: 'models', label: '模型中心', icon: Cpu },
  { id: 'mesh', label: '设备网络', icon: Network },
  { id: 'team', label: '智能体团队', icon: Users },
  { id: 'workflows', label: '工作流', icon: Workflow },
  { id: 'memory', label: '个人记忆', icon: Brain },
  { id: 'workspace', label: '本地应用', icon: AppWindow },
  { id: 'comic', label: 'AI 漫剧', icon: Clapperboard },
  { id: 'agentStore', label: 'Agent 商店', icon: Bot },
  { id: 'skillStore', label: 'Skill 商店', icon: Puzzle },
]

const ADMIN: NavItem[] = [
  { id: 'security', label: '安全中心', icon: ShieldCheck },
  { id: 'settings', label: '系统设置', icon: Settings },
]

export function AppHeader({
  tab,
  onTab,
  onCommand,
  onTheme,
  theme,
  pendingCount,
  version,
}: {
  tab: Tab
  onTab: (tab: Tab) => void
  onCommand: () => void
  onTheme: () => void
  theme: 'guofeng' | 'clean'
  pendingCount: number
  version: string
}) {
  const [menu, setMenu] = useState<'apps' | 'admin' | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setMenu(null)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(null)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  function pick(next: Tab) {
    setMenu(null)
    onTab(next)
  }

  const isAppActive = APPS.some((item) => item.id === tab)
  const isAdminActive = ADMIN.some((item) => item.id === tab)

  return (
    <header className="relative z-40 flex h-14 shrink-0 items-center gap-3 border-b border-[color:var(--aos-line)] bg-[rgba(244,250,242,0.92)] px-4 backdrop-blur">
      <button onClick={() => pick('shell')} className="flex shrink-0 items-center gap-2.5 rounded-lg px-1 py-1 text-left">
        <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#3f7455] to-[#b4a878] text-white shadow-[0_8px_20px_-10px_rgba(45,105,75,0.8)]">
          <Sparkles size={15} />
        </span>
        <span className="hidden sm:block">
          <span className="block text-[13px] font-bold leading-tight text-[var(--aos-ink)]">Agent OS</span>
          <span className="block text-[9px] tracking-[0.12em] text-[var(--aos-ink-faint)]">INTELLIGENT DESKTOP</span>
        </span>
      </button>

      <div ref={wrapRef} className="flex min-w-0 items-center gap-0.5">
        {PRIMARY.map((item) => {
          const Icon = item.icon
          const active = tab === item.id
          return (
            <button
              key={item.id}
              onClick={() => pick(item.id)}
              className={`relative flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-[12.5px] font-medium transition-colors ${
                active
                  ? 'bg-[var(--aos-accent-soft)] text-[var(--aos-accent-dark)]'
                  : 'text-[var(--aos-ink-soft)] hover:bg-white/70 hover:text-[var(--aos-ink)]'
              }`}
            >
              <Icon size={15} />
              <span className="hidden xl:inline">{item.label}</span>
              {item.id === 'tasks' && pendingCount > 0 && (
                <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[9px] font-bold text-white">{pendingCount}</span>
              )}
            </button>
          )
        })}

        <div className="relative">
          <MenuButton
            label="应用"
            active={isAppActive}
            open={menu === 'apps'}
            onClick={() => setMenu(menu === 'apps' ? null : 'apps')}
          />
          {menu === 'apps' && (
            <Dropdown>
              <div className="grid grid-cols-2 gap-0.5">
                {APPS.map((item) => {
                  const Icon = item.icon
                  return (
                    <button
                      key={item.id}
                      onClick={() => pick(item.id)}
                      className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors ${
                        tab === item.id ? 'bg-[var(--aos-accent-soft)] text-[var(--aos-accent-dark)]' : 'text-[var(--aos-ink-soft)] hover:bg-[var(--aos-surface-alt)] hover:text-[var(--aos-ink)]'
                      }`}
                    >
                      <Icon size={14} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  )
                })}
              </div>
            </Dropdown>
          )}
        </div>

        <div className="relative">
          <MenuButton
            label="管理"
            active={isAdminActive}
            open={menu === 'admin'}
            onClick={() => setMenu(menu === 'admin' ? null : 'admin')}
          />
          {menu === 'admin' && (
            <Dropdown>
              {ADMIN.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.id}
                    onClick={() => pick(item.id)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors ${
                      tab === item.id ? 'bg-[var(--aos-accent-soft)] text-[var(--aos-accent-dark)]' : 'text-[var(--aos-ink-soft)] hover:bg-[var(--aos-surface-alt)] hover:text-[var(--aos-ink)]'
                    }`}
                  >
                    <Icon size={14} />
                    {item.label}
                  </button>
                )
              })}
              <div className="mt-1 border-t border-[color:var(--aos-line-soft)] px-2.5 pt-2 text-[10px] text-[var(--aos-ink-faint)]">Agent OS {version}</div>
            </Dropdown>
          )}
        </div>
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <button
          onClick={onCommand}
          className="hidden items-center gap-2 rounded-lg border border-[color:var(--aos-line)] bg-white/70 px-2.5 py-1.5 text-[11.5px] text-[var(--aos-ink-soft)] hover:border-[var(--aos-accent)] hover:text-[var(--aos-ink)] md:flex"
        >
          <Search size={13} />
          <span>搜索 / 命令</span>
          <span className="rounded border border-[color:var(--aos-line)] px-1 py-0.5 text-[9px]">Ctrl+K</span>
        </button>
        <button onClick={onCommand} className="rounded-lg p-2 text-[var(--aos-ink-soft)] hover:bg-white/70 md:hidden" title="搜索 / 命令">
          <Command size={16} />
        </button>
        <button
          onClick={onTheme}
          title={theme === 'guofeng' ? '切换到简洁主题' : '切换到国风主题'}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11.5px] text-[var(--aos-ink-soft)] hover:bg-white/70 hover:text-[var(--aos-ink)]"
        >
          <Sparkles size={14} />
          <span className="hidden lg:inline">{theme === 'guofeng' ? '国风' : '简洁'}</span>
        </button>
        <button onClick={() => pick('settings')} className="rounded-lg p-2 text-[var(--aos-ink-soft)] hover:bg-white/70 hover:text-[var(--aos-ink)]" title="系统设置">
          <Settings size={16} />
        </button>
      </div>
    </header>
  )
}

function MenuButton({ label, active, open, onClick }: { label: string; active: boolean; open: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1 whitespace-nowrap rounded-lg px-3 py-2 text-[12.5px] font-medium transition-colors ${
        active ? 'bg-[var(--aos-accent-soft)] text-[var(--aos-accent-dark)]' : 'text-[var(--aos-ink-soft)] hover:bg-white/70 hover:text-[var(--aos-ink)]'
      }`}
    >
      {label}
      <ChevronDown size={12} className={open ? 'rotate-180 transition-transform' : 'transition-transform'} />
    </button>
  )
}

function Dropdown({ children }: { children: ReactNode }) {
  return (
    <div className="absolute left-0 top-full mt-1 w-[300px] rounded-xl border border-[color:var(--aos-line)] bg-[var(--aos-surface-strong)] p-2 shadow-[var(--aos-shadow-pop)]">
      {children}
    </div>
  )
}
