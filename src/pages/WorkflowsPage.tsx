import { ArrowRight, CheckCircle2, Clapperboard, FolderOpen, Sparkles, Workflow } from 'lucide-react'
import type { ComicProjectSummary } from '../lib/types'

export function WorkflowsPage({
  comicProjects,
  onOpenComic,
  onOpenScreenplay,
}: {
  comicProjects: ComicProjectSummary[]
  onOpenComic: () => void
  onOpenScreenplay: () => void
}) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">工作流</h2>
        <p className="text-sm text-slate-500">已经真实跑通的工作流；未接通的会明确标注，不把配置页伪装成可用能力。</p>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <section className="rounded-3xl border border-emerald-200 bg-white p-5 shadow-card">
          <div className="flex items-start justify-between gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              <Sparkles size={19} />
            </span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">已接通</span>
          </div>
          <h3 className="mt-3 text-sm font-bold text-slate-900">剧本创作台</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">主题 → 剧本 → 分镜 → 人物 → 场景 → 画面 → 配音 → 音乐 → 动态镜头。严格 8 步，失败即停。</p>
          <button onClick={onOpenScreenplay} className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800">
            打开剧本创作台 <ArrowRight size={13} />
          </button>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-start justify-between gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              <Clapperboard size={19} />
            </span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">已接通</span>
          </div>
          <h3 className="mt-3 text-sm font-bold text-slate-900">AI 漫剧</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">剧本、分镜、关键帧、对齐、动态镜头、配音、字幕、音乐、合成与 QC 的本地流水线。</p>
          <button onClick={onOpenComic} className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800">
            打开漫剧工作流 <ArrowRight size={13} />
          </button>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-start justify-between gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <FolderOpen size={19} />
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-500">未接通</span>
          </div>
          <h3 className="mt-3 text-sm font-bold text-slate-900">自定义工作流编辑器</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">拖拽节点、条件分支、人工审核。当前没有可视化编辑器，不伪装。</p>
        </section>
      </div>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">漫剧项目</h3>
            <p className="mt-0.5 text-xs text-slate-500">真实项目列表，保存在漫剧根目录。</p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-500">{comicProjects.length} 个</span>
        </div>
        <div className="mt-3 divide-y divide-slate-100">
          {comicProjects.map((project) => (
            <button
              key={project.id}
              onClick={onOpenComic}
              className="flex w-full items-center gap-3 py-3 text-left hover:bg-slate-50"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Clapperboard size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-800">{project.title}</p>
                <p className="truncate text-[10px] text-slate-400">{project.projectDir}</p>
              </div>
              {project.qcOk && <CheckCircle2 size={14} className="text-emerald-600" />}
              <span className="text-[10px] text-slate-400">{project.outputExists ? '有成片' : '未出片'}</span>
            </button>
          ))}
          {comicProjects.length === 0 && <p className="py-8 text-center text-xs text-slate-400">还没有漫剧项目。</p>}
        </div>
      </section>

      <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
        <Workflow size={13} /> 剧本创作台的 05–08 复用本地漫剧引擎；尚未接入 Seedance/Seedream。
      </p>
    </div>
  )
}
