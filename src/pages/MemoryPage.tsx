import { useState } from 'react'
import { Brain, Plus, Trash2 } from 'lucide-react'
import type { Memory } from '../lib/types'
import { formatTime } from '../lib/ui'

export function MemoryPage({
  memories,
  busy,
  onAdd,
  onDelete,
}: {
  memories: Memory[]
  busy: boolean
  onAdd: (title: string, content: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [message, setMessage] = useState('')

  async function submit() {
    if (!title.trim() || !content.trim()) {
      setMessage('请填写标题和内容。')
      return
    }
    setMessage('')
    try {
      await onAdd(title.trim(), content.trim())
      setTitle('')
      setContent('')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '保存失败')
    }
  }

  async function remove(id: string) {
    if (!window.confirm('确定删除这条记忆吗？删除后无法恢复。')) return
    try {
      await onDelete(id)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '删除失败')
    }
  }

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">个人记忆</h2>
        <p className="text-sm text-slate-500">只保存你主动记录的内容，不会把聊天记录自动当成长期记忆。</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
          <Brain size={16} className="text-blue-600" /> 新增记忆
        </div>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="起个名字，比如：我喜欢的写作风格"
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
        />
        <textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          rows={3}
          placeholder="写下来，比如：文章先讲故事再讲道理，句子短一点。"
          className="mt-2 w-full resize-none rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
        />
        <div className="mt-3 flex items-center gap-3">
          <button
            onClick={submit}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
          >
            <Plus size={15} /> 保存记忆
          </button>
          {message && <span className="text-xs text-rose-600">{message}</span>}
        </div>
      </div>

      <div className="space-y-2.5">
        {memories.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center text-sm text-slate-500">
            还没有记忆。
          </p>
        ) : (
          memories.map((memory) => (
            <article key={memory.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900">{memory.title}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{memory.content}</p>
                  <p className="mt-2 text-[11px] text-slate-400">
                    {memory.source === 'system' ? '系统' : '你保存的'} · {formatTime(memory.createdAt)}
                  </p>
                </div>
                <button
                  onClick={() => remove(memory.id)}
                  className="rounded-full p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  title="删除记忆"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  )
}
