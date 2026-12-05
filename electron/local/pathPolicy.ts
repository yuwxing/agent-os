import { existsSync, statSync } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import type { StoredPathGrant } from './repository'

export const ALLOWED_OPEN_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.csv',
  '.json',
  '.html',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.bmp',
  '.mp3',
  '.wav',
  '.ogg',
  '.m4a',
  '.mp4',
  '.mov',
  '.mkv',
  '.avi',
])

export interface PathPolicy {
  isAllowed(target: string, mode: 'read' | 'write'): boolean
  assertAllowed(target: string, mode: 'read' | 'write'): string
  assertFolder(target: string): string
  assertOpenableFile(target: string): string
}

function norm(value: string): string {
  return resolve(value).replace(/[\\/]+$/, '') || resolve(value)
}

function isUnder(root: string, target: string): boolean {
  const a = process.platform === 'win32' ? root.toLowerCase() : root
  const b = process.platform === 'win32' ? target.toLowerCase() : target
  return b === a || b.startsWith(a + sep)
}

export function createPathPolicy(
  workspaceRoot: string,
  grants: StoredPathGrant[] | (() => StoredPathGrant[]),
): PathPolicy {
  const workspace = norm(workspaceRoot)
  const currentRoots = () => {
    const list = typeof grants === 'function' ? grants() : grants
    return [
      { path: workspace, read: true, write: true },
      ...list.map((grant) => ({
        path: norm(grant.path),
        read: grant.mode === 'read' || grant.mode === 'write',
        write: grant.mode === 'write',
      })),
    ]
  }

  function isAllowed(target: string, mode: 'read' | 'write'): boolean {
    if (!target) return false
    const value = norm(target)
    return currentRoots().some((root) =>
      isUnder(root.path, value) ? (mode === 'read' ? root.read : root.write) : false,
    )
  }

  function assertAllowed(target: string, mode: 'read' | 'write'): string {
    const value = norm(target)
    if (!isAllowed(value, mode)) {
      throw new Error(
        mode === 'read'
          ? '这个路径不在你授权的工作区内，请先在“本地应用 → 文件”里选择文件夹。'
          : '这个路径没有写入授权。',
      )
    }
    return value
  }

  function assertFolder(target: string): string {
    const value = assertAllowed(target, 'read')
    if (!existsSync(value) || !statSync(value).isDirectory()) {
      throw new Error('文件夹不存在')
    }
    return value
  }

  function assertOpenableFile(target: string): string {
    const value = assertAllowed(target, 'read')
    if (!existsSync(value) || !statSync(value).isFile()) {
      throw new Error('文件不存在')
    }
    const ext = extname(value).toLowerCase()
    if (!ALLOWED_OPEN_EXTENSIONS.has(ext)) {
      throw new Error(`出于安全原因，不能直接打开 ${ext || '未知类型'} 文件`)
    }
    return value
  }

  return { isAllowed, assertAllowed, assertFolder, assertOpenableFile }
}
