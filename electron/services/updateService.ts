import { app, shell } from 'electron'
import { createHash } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { UpdateDownloadResult, UpdateInfo } from '../../shared/types'
import { addAuditLog } from '../database'

const MAX_MANIFEST_BYTES = 512 * 1024
const MAX_INSTALLER_BYTES = 200 * 1024 * 1024
const SHA256 = /^[a-f0-9]{64}$/i

function assertAllowedUrl(raw: string, base?: string): URL {
  let url: URL
  try {
    url = new URL(raw, base)
  } catch {
    throw new Error(`无效的更新地址：${raw}`)
  }
  if (url.username || url.password) throw new Error('更新地址不能包含账号密码')
  if (url.protocol === 'https:') return url
  if (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return url
  throw new Error('更新检查只允许 HTTPS；localhost 调试可用 HTTP')
}

function versionParts(value: string): number[] {
  return String(value)
    .replace(/^v/i, '')
    .split(/[.-]/)
    .slice(0, 3)
    .map((part) => {
      const match = part.match(/^\d+/)
      return match ? Number(match[0]) : 0
    })
}

export function compareVersions(left: string, right: string): number {
  const a = versionParts(left)
  const b = versionParts(right)
  for (let index = 0; index < 3; index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0)
    if (diff !== 0) return diff > 0 ? 1 : -1
  }
  return 0
}

function updatesRoot(): string {
  return join(app.getPath('userData'), 'updates')
}

export async function checkForUpdate(manifestUrl: string): Promise<UpdateInfo> {
  const manifest = assertAllowedUrl(manifestUrl)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    const response = await fetch(manifest, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) throw new Error(`更新清单请求失败：HTTP ${response.status}`)
    const length = Number(response.headers.get('content-length') || 0)
    if (length > MAX_MANIFEST_BYTES) throw new Error('更新清单文件过大')
    const text = (await response.text()).replace(/^\uFEFF/, '')
    if (text.length > MAX_MANIFEST_BYTES) throw new Error('更新清单文件过大')
    let payload: Record<string, unknown>
    try {
      payload = JSON.parse(text) as Record<string, unknown>
    } catch {
      throw new Error('更新清单不是合法 JSON')
    }
    const latestVersion = String(payload.version ?? '').trim()
    const download = String(payload.url ?? '').trim()
    const sha256 = String(payload.sha256 ?? '').trim().toLowerCase()
    const size = Number(payload.size) || 0
    if (!latestVersion || !download || !SHA256.test(sha256)) {
      throw new Error('更新清单缺少 version / url / sha256')
    }
    if (size > MAX_INSTALLER_BYTES) throw new Error('安装包超过 200MB 限制')
    const downloadUrl = assertAllowedUrl(download, response.url || manifest.toString()).toString()
    const currentVersion = app.getVersion()
    return {
      currentVersion,
      latestVersion,
      available: compareVersions(latestVersion, currentVersion) > 0,
      notes: String(payload.notes ?? ''),
      url: downloadUrl,
      sha256,
      size,
      publishedAt: String(payload.publishedAt ?? ''),
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function downloadUpdate(manifestUrl: string): Promise<UpdateDownloadResult> {
  const info = await checkForUpdate(manifestUrl)
  if (!info.available) {
    return { ok: false, message: `当前已是最新版本：${info.currentVersion}` }
  }
  const url = assertAllowedUrl(info.url)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 300000)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) throw new Error(`安装包下载失败：HTTP ${response.status}`)
    assertAllowedUrl(response.url || url.toString())
    const length = Number(response.headers.get('content-length') || 0)
    if (length > MAX_INSTALLER_BYTES) throw new Error('安装包超过 200MB 限制')
    const buffer = Buffer.from(await response.arrayBuffer())
    if (buffer.length > MAX_INSTALLER_BYTES) throw new Error('安装包超过 200MB 限制')
    const actual = createHash('sha256').update(buffer).digest('hex')
    if (actual !== info.sha256) {
      addAuditLog({
        actor: 'system',
        action: 'update.download',
        target: info.latestVersion,
        params: `expected:${info.sha256}; actual:${actual}`,
        approval: 'none',
        result: 'failed:checksum',
      })
      throw new Error('安装包 SHA256 校验失败，已拒绝打开')
    }
    mkdirSync(updatesRoot(), { recursive: true })
    const name = basename(url.pathname) || `Agent-OS-Setup-${info.latestVersion}.exe`
    const file = join(updatesRoot(), `${info.latestVersion}-${name}`)
    writeFileSync(file, buffer)
    addAuditLog({
      actor: 'user',
      action: 'update.download',
      target: info.latestVersion,
      params: `sha256:${info.sha256}; size:${buffer.length}`,
      approval: 'user',
      result: 'ok',
    })
    const error = await shell.openPath(file)
    if (error) {
      try { rmSync(file, { force: true }) } catch { /* ignore */ }
      throw new Error(`安装包已下载，但无法打开：${error}`)
    }
    return { ok: true, message: `已下载 ${info.latestVersion}，安装程序已打开`, path: file }
  } finally {
    clearTimeout(timer)
  }
}
