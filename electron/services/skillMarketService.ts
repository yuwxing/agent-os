import { app } from 'electron'
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { basename, extname, join, resolve, sep } from 'node:path'
import type { LocalSkill, SkillOperationResult, SkillPackageInfo } from '../../shared/types'
import { addAuditLog } from '../database'
import {
  isManagedSkillPath,
  listLocalSkills,
  managedSkillRoot,
  readInstalledMeta,
} from './skillService'

const SCRIPT_EXTENSIONS = new Set(['.py', '.js', '.mjs', '.cjs', '.ps1', '.sh', '.ts'])

interface StagedPackage {
  packageDir: string
  sourcePath: string
  stagingDir: string
}

const staged = new Map<string, StagedPackage>()

function stagingRoot(): string {
  return join(app.getPath('userData'), 'skill-staging')
}

function backupsRoot(): string {
  return join(app.getPath('userData'), 'skill-backups')
}

function slug(value: string): string {
  const text = value
    .trim()
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return text.slice(0, 40) || 'skill'
}

function stableId(name: string): string {
  const digest = createHash('sha1').update(name).digest('hex').slice(0, 8)
  return `${slug(name)}-${digest}`
}

function findSkillDir(root: string, depth = 0): string {
  if (existsSync(join(root, 'SKILL.md'))) return root
  if (depth >= 2) throw new Error('没有找到 SKILL.md，技能包格式不正确')
  const children = readdirSync(root, { withFileTypes: true }).filter(
    (entry) => entry.isDirectory() && entry.name !== '__MACOSX' && !entry.name.startsWith('.'),
  )
  for (const child of children) {
    try {
      return findSkillDir(join(root, child.name), depth + 1)
    } catch {
      // try next child
    }
  }
  throw new Error('没有找到 SKILL.md，技能包格式不正确')
}

function readText(path: string): string {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

function parseFrontmatter(raw: string): Record<string, unknown> {
  if (!raw.startsWith('---')) return {}
  const end = raw.indexOf('\n---', 3)
  if (end < 0) return {}
  const block = raw.slice(3, end)
  const data: Record<string, unknown> = {}
  for (const line of block.split('\n')) {
    const match = line.match(/^([a-zA-Z_-]+):\s*(.*)$/)
    if (!match) continue
    let value = match[2].trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    data[match[1]] = value
  }
  const metadataMatch = block.match(/metadata:\s*(\{[\s\S]*?\})\s*$/m)
  if (metadataMatch) {
    try {
      data.metadata = JSON.parse(metadataMatch[1])
    } catch {
      // ignore invalid metadata
    }
  }
  return data
}

function parseBins(data: Record<string, unknown>, raw: string): string[] {
  const bins = new Set<string>()
  const metadata = data.metadata as { requires?: { bins?: unknown } } | undefined
  if (metadata?.requires?.bins && Array.isArray(metadata.requires.bins)) {
    for (const item of metadata.requires.bins) {
      if (typeof item === 'string' && item.trim()) bins.add(item.trim())
    }
  }
  const binMatch = raw.match(/"bins"\s*:\s*\[([^\]]*)\]/i)
  if (binMatch) {
    for (const item of binMatch[1].split(',')) {
      const value = item.trim().replace(/^["']|["']$/g, '')
      if (value) bins.add(value)
    }
  }
  return [...bins]
}

function collectScripts(root: string, depth = 0): string[] {
  if (depth > 5) return []
  const scripts: string[] = []
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (scripts.length >= 300) break
    if (entry.name === 'node_modules' || entry.name === '.git') continue
    const full = join(root, entry.name)
    if (entry.isDirectory()) {
      scripts.push(...collectScripts(full, depth + 1))
    } else if (SCRIPT_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
      scripts.push(full.slice(root.length + 1).replace(/\\/g, '/'))
    }
  }
  return scripts
}

function describePackage(packageDir: string, sourcePath: string, token: string): SkillPackageInfo {
  const raw = readText(join(packageDir, 'SKILL.md'))
  if (!raw) throw new Error('技能包缺少 SKILL.md')
  const data = parseFrontmatter(raw)
  const name = String(data.name ?? basename(packageDir)).trim()
  const description =
    String(data.description ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 300) ||
    raw
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line && !line.startsWith('#')) ||
    ''
  const version = String(data.version ?? data['metadata.version'] ?? '').trim()
  const requiresBins = parseBins(data, raw)
  const permissions = [
    String(data.permissions ?? ''),
    String(data['allowed-tools'] ?? ''),
  ]
    .join(',')
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean)
  const scripts = collectScripts(packageDir)
  const warnings: string[] = []
  if (scripts.length) warnings.push('技能包含可执行脚本；安装不会自动运行，运行前需要你确认。')
  for (const bin of requiresBins) warnings.push(`依赖命令：${bin}，请确认本机已安装。`)
  const id = stableId(name)
  const installedDir = join(managedSkillRoot(), id)
  const installedMeta = readInstalledMeta(installedDir)
  return {
    token,
    name,
    description,
    version: version || '未标注',
    path: packageDir,
    scripts,
    requiresBins,
    permissions,
    warnings,
    installed: existsSync(installedDir),
    installedVersion: installedMeta?.version || '',
  }
}

function zipEscape(value: string): string {
  return value.replace(/'/g, "''")
}

export function inspectSkillPackage(source: string): SkillPackageInfo {
  const sourcePath = resolve(String(source ?? ''))
  if (!existsSync(sourcePath)) throw new Error('技能包路径不存在')
  const token = randomUUID()
  const stagingDir = join(stagingRoot(), token)
  mkdirSync(stagingDir, { recursive: true })
  let packageSource = sourcePath
  if (statSync(sourcePath).isFile()) {
    if (extname(sourcePath).toLowerCase() !== '.zip') throw new Error('只支持文件夹或 .zip 技能包')
    try {
      execFileSync('tar.exe', ['-xf', sourcePath, '-C', stagingDir], {
        timeout: 60000,
        windowsHide: true,
      })
    } catch {
      const command = `Expand-Archive -LiteralPath '${zipEscape(sourcePath)}' -DestinationPath '${zipEscape(stagingDir)}' -Force`
      execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', command], {
        timeout: 60000,
        windowsHide: true,
      })
    }
    packageSource = stagingDir
  }
  const packageDir = findSkillDir(packageSource)
  const info = describePackage(packageDir, sourcePath, token)
  staged.set(token, { packageDir, sourcePath, stagingDir })
  return info
}

export function installSkill(token: string): SkillOperationResult {
  const stage = staged.get(token)
  if (!stage) throw new Error('安装会话已过期，请重新选择技能包')
  const info = describePackage(stage.packageDir, stage.sourcePath, token)
  const id = stableId(info.name)
  const root = managedSkillRoot()
  mkdirSync(root, { recursive: true })
  const target = join(root, id)
  if (existsSync(target) && !isManagedSkillPath(target)) {
    throw new Error('目标路径不是 Agent OS 托管技能目录')
  }
  try {
    if (existsSync(target)) {
      const backup = join(backupsRoot(), `${id}-${Date.now()}`)
      mkdirSync(backupsRoot(), { recursive: true })
      cpSync(target, backup, { recursive: true })
      rmSync(target, { recursive: true, force: true })
    }
    cpSync(stage.packageDir, target, { recursive: true })
    const now = new Date().toISOString()
    const meta = {
      id,
      name: info.name,
      version: info.version,
      source: stage.sourcePath,
      installedAt: now,
      enabled: true,
    }
    writeFileSync(join(target, '.installed.json'), JSON.stringify(meta, null, 2), 'utf8')
    addAuditLog({
      actor: 'user',
      action: 'skill.install',
      target: info.name,
      params: `version:${info.version}; source:${stage.sourcePath}`,
      approval: 'user',
      result: 'ok',
    })
    rmSync(stage.stagingDir, { recursive: true, force: true })
    staged.delete(token)
    const skill = listLocalSkills().find((item) => resolve(item.path) === resolve(target))
    return { ok: true, message: `已安装 ${info.name}`, skill }
  } catch (error) {
    addAuditLog({
      actor: 'user',
      action: 'skill.install',
      target: info.name,
      params: `source:${stage.sourcePath}`,
      approval: 'user',
      result: `failed:${error instanceof Error ? error.message : 'unknown'}`,
    })
    throw error
  }
}

export function uninstallSkill(skillPath: string): SkillOperationResult {
  const target = resolve(String(skillPath ?? ''))
  if (!isManagedSkillPath(target)) throw new Error('只能卸载 Agent OS 已安装的技能')
  if (!existsSync(target) || !statSync(target).isDirectory()) throw new Error('技能目录不存在')
  const name = basename(target)
  const meta = readInstalledMeta(target)
  const backup = join(backupsRoot(), `${name}-${Date.now()}`)
  mkdirSync(backupsRoot(), { recursive: true })
  cpSync(target, backup, { recursive: true })
  rmSync(target, { recursive: true, force: true })
  addAuditLog({
    actor: 'user',
    action: 'skill.uninstall',
    target: meta?.name || name,
    params: `backup:${backup}`,
    approval: 'user',
    result: 'ok',
  })
  return { ok: true, message: `已卸载，备份在 ${backup}` }
}

export function setSkillEnabled(skillPath: string, enabled: boolean): SkillOperationResult {
  const target = resolve(String(skillPath ?? ''))
  if (!isManagedSkillPath(target)) throw new Error('只能启停 Agent OS 已安装的技能')
  const metaFile = join(target, '.installed.json')
  if (!existsSync(metaFile)) throw new Error('技能缺少安装信息，请重新安装')
  let meta: Record<string, unknown> = {}
  try {
    meta = JSON.parse(readFileSync(metaFile, 'utf8')) as Record<string, unknown>
  } catch {
    throw new Error('安装信息损坏')
  }
  meta.enabled = Boolean(enabled)
  writeFileSync(metaFile, JSON.stringify(meta, null, 2), 'utf8')
  addAuditLog({
    actor: 'user',
    action: enabled ? 'skill.enable' : 'skill.disable',
    target: String(meta.name || basename(target)),
    params: '',
    approval: 'user',
    result: 'ok',
  })
  const skill = listLocalSkills().find((item) => resolve(item.path) === target)
  return { ok: true, message: enabled ? '已启用' : '已停用', skill }
}

export function discardSkillPackage(token: string): boolean {
  const stage = staged.get(token)
  if (!stage) return false
  try {
    rmSync(stage.stagingDir, { recursive: true, force: true })
  } catch {
    // ignore
  }
  staged.delete(token)
  return true
}

export function cleanupSkillStaging(): void {
  try {
    const root = stagingRoot()
    if (existsSync(root)) rmSync(root, { recursive: true, force: true })
  } catch {
    // ignore
  }
  staged.clear()
}

export function localSkillRoots(): string[] {
  return [managedSkillRoot()]
}
