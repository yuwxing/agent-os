import type { Memory } from '../../shared/types'
import { addAuditLog, addMemory as dbAddMemory, deleteMemory as dbDeleteMemory } from '../database'

export function createMemory(title: string, content: string): Memory {
  const t = String(title ?? '').trim()
  const c = String(content ?? '').trim()
  if (t.length < 1 || t.length > 80) throw new Error('记忆标题应为 1 到 80 个字符')
  if (c.length < 1 || c.length > 2000) throw new Error('记忆内容应为 1 到 2000 个字符')

  const memory = dbAddMemory(t, c, 'user')
  addAuditLog({
    actor: 'user',
    action: 'memory.create',
    target: t,
    result: 'ok',
  })
  return memory
}

export function removeMemory(id: string): boolean {
  const ok = dbDeleteMemory(id)
  if (ok) {
    addAuditLog({
      actor: 'user',
      action: 'memory.delete',
      target: id,
      result: 'ok',
    })
  }
  return ok
}
