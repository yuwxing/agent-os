import type { StepStatus, Task, TaskMode, TaskStatus } from '../../shared/types'

export const STATUS_META: Record<TaskStatus, { label: string; className: string }> = {
  pending: { label: '待开始', className: 'bg-slate-100 text-slate-700' },
  planning: { label: '规划中', className: 'bg-sky-100 text-sky-700' },
  awaiting_approval: { label: '等你确认', className: 'bg-amber-100 text-amber-800' },
  running: { label: '进行中', className: 'bg-blue-100 text-blue-700' },
  completed: { label: '已完成', className: 'bg-emerald-100 text-emerald-800' },
  failed: { label: '失败', className: 'bg-rose-100 text-rose-800' },
  cancelled: { label: '已取消', className: 'bg-slate-100 text-slate-500' },
}

export const STEP_META: Record<StepStatus, { label: string; className: string }> = {
  pending: { label: '待开始', className: 'bg-slate-100 text-slate-600' },
  running: { label: '进行中', className: 'bg-blue-100 text-blue-700' },
  completed: { label: '已完成', className: 'bg-emerald-100 text-emerald-800' },
  failed: { label: '失败', className: 'bg-rose-100 text-rose-800' },
  skipped: { label: '已跳过', className: 'bg-slate-100 text-slate-500' },
}

export function modeLabel(mode: TaskMode, modelName: string): string {
  if (mode === 'ai') return modelName ? `AI · ${modelName}` : 'AI 模型'
  if (mode === 'demo_fallback') return '演示（模型失败）'
  return '演示模式'
}

export function modeClass(mode: TaskMode): string {
  if (mode === 'ai') return 'bg-emerald-100 text-emerald-800'
  if (mode === 'demo_fallback') return 'bg-rose-100 text-rose-800'
  return 'bg-sky-100 text-sky-800'
}

export function formatTime(iso: string): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function taskProgress(task: Task): number {
  if (task.steps.length === 0) return 0
  const done = task.steps.filter((step) => step.status === 'completed').length
  return Math.round((done / task.steps.length) * 100)
}

export const TAB_TITLES: Record<string, string> = {
  shell: '我的桌面',
  desktop: '经典工作台',
  dualai: 'AI 助手',
  life: '生活助手',
  tasks: '任务中心',
  files: '文件空间',
  models: '模型中心',
  mesh: '设备网络',
  comic: 'AI 漫剧工作流',
  team: '智能体团队',
  workflows: '工作流',
  workspace: '本地应用',
  memory: '个人记忆',
  agentStore: 'Agent 商店',
  skillStore: 'Skill 商店',
  store: 'Agent / Skill',
  security: '安全中心',
  settings: '系统设置',
}
