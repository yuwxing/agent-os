import { app } from 'electron'
import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { RemoteSkillEntry, RemoteSkillIndex, SkillPackageInfo } from '../../shared/types'
import { addAuditLog } from '../database'
import { inspectSkillPackage } from './skillMarketService'

const MAX_INDEX_BYTES = 2 * 1024 * 1024
const MAX_PACKAGE_BYTES = 30 * 1024 * 1024
const SHA256 = /^[a-f0-9]{64}$/i

function downloadsRoot(): string {
  return join(app.getPath('userData'), 'skill-downloads')
}

function assertAllowedUrl(raw: string, base?: string): URL {
  let url: URL
  try {
    url = new URL(raw, base)
  } catch {
    throw new Error(`无效的地址：${raw}`)
  }
  if (url.username || url.password) throw new Error('地址不能包含账号密码')
  if (url.protocol === 'https:') return url
  if (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return url
  throw new Error('远程技能只允许 HTTPS；localhost 调试可用 HTTP')
}

function textValue(value: unknown, fallback = ''): string {
  return String(value ?? fallback).trim()
}

function listValue(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .map((item) => textValue(item))
    .filter(Boolean)
    .slice(0, 50)
}

export async function fetchRemoteSkills(indexUrl: string): Promise<RemoteSkillIndex> {
  const url = assertAllowedUrl(indexUrl)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } })
    if (!response.ok) throw new Error(`技能索引请求失败：HTTP ${response.status}`)
    const contentLength = Number(response.headers.get('content-length') || 0)
    if (contentLength > MAX_INDEX_BYTES) throw new Error('技能索引文件过大')
    const text = (await response.text()).replace(/^\uFEFF/, '')
    if (text.length > MAX_INDEX_BYTES) throw new Error('技能索引文件过大')
    let payload: Record<string, unknown>
    try {
      payload = JSON.parse(text) as Record<string, unknown>
    } catch {
      throw new Error('技能索引不是合法 JSON')
    }
    const rawSkills = Array.isArray(payload.skills) ? payload.skills : []
    if (rawSkills.length > 500) throw new Error('技能索引条目过多')
    const base = response.url || url.toString()
    const skills: RemoteSkillEntry[] = []
    for (const raw of rawSkills) {
      if (!raw || typeof raw !== 'object') continue
      const item = raw as Record<string, unknown>
      const name = textValue(item.name)
      const version = textValue(item.version, '未标注')
      const download = textValue(item.url)
      const sha256 = textValue(item.sha256).toLowerCase()
      if (!name || !download || !SHA256.test(sha256)) continue
      const downloadUrl = assertAllowedUrl(download, base).toString()
      skills.push({
        id: textValue(item.id) || sha256.slice(0, 12),
        name,
        version,
        description: textValue(item.description).slice(0, 400),
        url: downloadUrl,
        sha256,
        size: Number(item.size) || 0,
        permissions: listValue(item.permissions),
        requiresBins: listValue(item.requiresBins),
        author: textValue(item.author),
        homepage: textValue(item.homepage),
      })
    }
    return {
      name: textValue(payload.name, 'Agent OS 远程技能市场'),
      version: Number(payload.version) || 1,
      skills,
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function prepareRemoteSkill(
  downloadUrl: string,
  sha256: string,
  size: number,
): Promise<SkillPackageInfo> {
  const url = assertAllowedUrl(downloadUrl)
  const expected = textValue(sha256).toLowerCase()
  if (!SHA256.test(expected)) throw new Error('技能条目缺少合法的 SHA256 校验值')
  if (size > MAX_PACKAGE_BYTES) throw new Error('技能包超过 30MB 限制')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 60000)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) throw new Error(`技能包下载失败：HTTP ${response.status}`)
    assertAllowedUrl(response.url || url.toString())
    const length = Number(response.headers.get('content-length') || 0)
    if (length > MAX_PACKAGE_BYTES) throw new Error('技能包超过 30MB 限制')
    const buffer = Buffer.from(await response.arrayBuffer())
    if (buffer.length > MAX_PACKAGE_BYTES) throw new Error('技能包超过 30MB 限制')
    const actual = createHash('sha256').update(buffer).digest('hex')
    if (actual !== expected) {
      addAuditLog({
        actor: 'system',
        action: 'skill.remote.download',
        target: url.toString(),
        params: `expected:${expected}; actual:${actual}`,
        approval: 'none',
        result: 'failed:checksum',
      })
      throw new Error('技能包 SHA256 校验失败，已拒绝安装')
    }
    mkdirSync(downloadsRoot(), { recursive: true })
    const file = join(downloadsRoot(), `${randomUUID()}.zip`)
    writeFileSync(file, buffer)
    try {
      const info = inspectSkillPackage(file)
      addAuditLog({
        actor: 'system',
        action: 'skill.remote.download',
        target: url.toString(),
        params: `sha256:${expected}; size:${buffer.length}`,
        approval: 'none',
        result: 'ok',
      })
      return info
    } finally {
      try {
        rmSync(file, { force: true })
      } catch {
        // ignore
      }
    }
  } finally {
    clearTimeout(timer)
  }
}
