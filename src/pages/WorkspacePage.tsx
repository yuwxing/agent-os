import { FolderOpen, Lock, ShieldCheck } from 'lucide-react'

const ROADMAP = [
  { title: '选择工作目录', desc: '由你主动指定一个文件夹，Agent OS 不扫描整个硬盘。' },
  { title: '读取与搜索', desc: '只读取你授权的文件，并在界面上展示读取范围。' },
  { title: '生成新文件', desc: '执行前显示目标路径和文件名，新建文件需要你确认。' },
  { title: '整理与覆盖', desc: '覆盖或删除已有文件必须再次确认，并写入审计记录。' },
]

export function WorkspacePage() {
  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">本地工作区</h2>
        <p className="text-sm text-slate-500">让智能体在你的授权范围内处理文件，而不是默认扫描整台电脑。</p>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
            <FolderOpen size={20} />
          </span>
          <div>
            <p className="text-sm font-bold text-slate-900">本地工作区将在工具阶段接入</p>
            <p className="text-xs text-slate-500">第一阶段不提供真实的文件扫描或移动，避免把演示包装成执行。</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
          {ROADMAP.map((item) => (
            <div key={item.title} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
              <p className="text-sm font-semibold text-slate-800">{item.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs leading-relaxed text-emerald-800">
          <div className="flex items-center gap-1.5 font-semibold">
            <ShieldCheck size={14} /> 最小权限
          </div>
          <p className="mt-1">只访问你选择的目录；不读取浏览器密码、Cookie 或其他应用隐私数据。</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800">
          <div className="flex items-center gap-1.5 font-semibold">
            <Lock size={14} /> 高风险操作
          </div>
          <p className="mt-1">删除、覆盖、执行命令、修改系统设置必须逐次确认，并留下审计记录。</p>
        </div>
      </div>
    </div>
  )
}
