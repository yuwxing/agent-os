import { app } from 'electron'
import { readFileSync, statSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'

const MEDIA_EXTENSIONS = new Set([
  '.mp4',
  '.webm',
  '.mov',
  '.mkv',
  '.mp3',
  '.wav',
  '.m4a',
  '.ogg',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
])

function mimeFor(ext: string): string {
  if (ext === '.mp4') return 'video/mp4'
  if (ext === '.webm') return 'video/webm'
  if (ext === '.mov') return 'video/quicktime'
  if (ext === '.mkv') return 'video/x-matroska'
  if (ext === '.mp3') return 'audio/mpeg'
  if (ext === '.wav') return 'audio/wav'
  if (ext === '.m4a') return 'audio/mp4'
  if (ext === '.ogg') return 'audio/ogg'
  if (ext === '.png') return 'image/png'
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg'
  if (ext === '.webp') return 'image/webp'
  if (ext === '.gif') return 'image/gif'
  return 'application/octet-stream'
}

export function readMediaFile(pathArg: string): string {
  const workspace = resolve(join(app.getPath('userData'), 'workspace'))
  const target = resolve(pathArg)
  if (!target.startsWith(workspace + sep)) throw new Error('只能读取 Agent OS 工作区内的成果文件')
  const ext = extname(target).toLowerCase()
  if (!MEDIA_EXTENSIONS.has(ext)) throw new Error('不支持的媒体格式')
  const stat = statSync(target)
  if (!stat.isFile()) throw new Error('文件不存在')
  if (stat.size > 24 * 1024 * 1024) throw new Error('媒体文件超过 24MB，请在系统播放器中打开')
  const buffer = readFileSync(target)
  return `data:${mimeFor(ext)};base64,${buffer.toString('base64')}`
}
