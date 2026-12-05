import { Command, Palette, Search, Settings } from 'lucide-react'
import type { PublicSettings } from '../lib/types'

export function Topbar({
  title,
  settings,
  theme,
  onTheme,
  onCommand,
  onSettings,
}: {
  title: string
  settings: PublicSettings
  theme: 'guofeng' | 'clean'
  onTheme: () => void
  onCommand: () => void
  onSettings: () => void
}) {
  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-6 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-slate-400">Agent OS / {title}</p>
        <h1 className="truncate text-lg font-bold text-slate-900">{title}</h1>
      </div>

      <button
        onClick={onCommand}
        className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-500 transition-colors hover:border-blue-300 hover:text-slate-800 sm:flex"
      >
        <Search size={15} />
        <span>说一句话，开始工作</span>
        <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] text-slate-500">
          Ctrl+K
        </kbd>
      </button>

      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
          settings.hasApiKey ? 'bg-emerald-50 text-emerald-700' : 'bg-sky-50 text-sky-700'
        }`}
      >
        <Command size={13} />
        {settings.hasApiKey ? `AI 已接入 · ${settings.model}` : '演示模式'}
      </span>

      <button
        onClick={onTheme}
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/60 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-amber-400 hover:text-amber-800"
        title={theme === 'guofeng' ? '切换为简洁皮肤' : '切换为青岚国风皮肤'}
      >
        <Palette size={14} />
        <span>{theme === 'guofeng' ? '青岚' : '简洁'}</span>
      </button>

      <button
        onClick={onSettings}
        className="rounded-full p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
        title="系统设置"
      >
        <Settings size={18} />
      </button>
    </header>
  )
}
