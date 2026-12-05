import { FileText } from 'lucide-react'
import type { Task } from '../lib/types'
import { STATUS_META, formatTime, modeClass, modeLabel, taskProgress } from '../lib/ui'
import { StatusPill } from './StatusPill'

export function TaskCard({
  task,
  selected,
  onSelect,
}: {
  task: Task
  selected: boolean
  onSelect: () => void
}) {
  const status = STATUS_META[task.status]
  const progress = taskProgress(task)
  const goalPreview = task.goal.replace(/[*#_>]/g, '').replace(/\s+/g, ' ').trim()

  return (
    <button
      onClick={onSelect}
      className={`w-full rounded-2xl border bg-white p-4 text-left shadow-card transition-all ${
        selected ? 'border-blue-400 ring-2 ring-blue-100' : 'border-slate-200 hover:border-blue-200'
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
          <FileText size={15} />
        </span>
        <StatusPill label={status.label} className={status.className} />
        <StatusPill label={modeLabel(task.mode, task.modelName)} className={modeClass(task.mode)} />
        <span className="ml-auto text-[11px] text-slate-400">{formatTime(task.createdAt)}</span>
      </div>
      <p className="mt-2 truncate text-sm font-semibold text-slate-900">{task.title}</p>
      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-500">{goalPreview}</p>
      <div className="mt-3 flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-blue-500" style={{ width: `${progress}%` }} />
        </div>
        <span className="text-[11px] text-slate-400">
          {task.steps.filter((step) => step.status === 'completed').length}/{task.steps.length} 步
        </span>
      </div>
    </button>
  )
}
