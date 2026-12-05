import { app, shell } from 'electron'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, extname, join, relative, resolve, sep } from 'node:path'
import type { LocalSkill, SkillDetails } from '../../shared/types'
import { addAuditLog } from '../database'

const SCRIPT_EXTENSIONS = new Set(['.py', '.js', '.mjs', '.cjs', '.ps1', '.sh', '.ts'])

export function managedSkillRoot(): string {
  return join(app.getPath('userData'), 'skills')
}

function skillRoots(): Array<{ path: string; label: string }> {
  const home = homedir()
  const roots = [
    { path: managedSkillRoot(), label: '已安装' },
    { path: join(home, '.agents', 'skills'), label: '.agents' },
    { path: join(home, '.claude', 'skills'), label: '.claude' },
    { path: join(home, '.codex', 'skills'), label: '.codex' },
    { path: 'D:\\buddy\\skills', label: 'buddy' },
  ]
  return roots.filter((root) => existsSync(root.path))
}

interface InstalledMeta {
  id?: string
  name?: string
  version?: string
  installedAt?: string
  enabled?: boolean
  source?: string
}

export function readInstalledMeta(skillDir: string): InstalledMeta | null {
  const metaFile = join(skillDir, '.installed.json')
  if (!existsSync(metaFile)) return null
  try {
    return JSON.parse(readFileSync(metaFile, 'utf8')) as InstalledMeta
  } catch {
    return null
  }
}

export function isManagedSkillPath(skillDir: string): boolean {
  const target = resolve(skillDir)
  const root = resolve(managedSkillRoot())
  return target.startsWith(root + sep)
}

function parseFrontmatter(text: string): { data: Record<string, unknown>; body: string } {
  if (!text.startsWith('---')) return { data: {}, body: text }
  const end = text.indexOf('\n---', 3)
  if (end < 0) return { data: {}, body: text }
  const block = text.slice(3, end)
  const body = text.slice(end + 4)
  const data: Record<string, unknown> = {}
  for (const line of block.split('\n')) {
    const match = line.match(/^([a-zA-Z_-]+):\s*(.*)$/)
    if (!match) continue
    let value = match[2].trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    data[match[1]] = value
  }
  const metadataMatch = block.match(/metadata:\s*(\{[\s\S]*?\})\s*$/m)
  if (metadataMatch) {
    try {
      data.metadata = JSON.parse(metadataMatch[1])
    } catch {
      // 忽略 metadata 解析失败
    }
  }
  return { data, body }
}

function parseBins(block: string, metadata: unknown): string[] {
  const bins = new Set<string>()
  const push = (value: unknown) => {
    if (Array.isArray(value)) {
      for (const item of value) if (typeof item === 'string') bins.add(item)
    }
  }
  if (metadata && typeof metadata === 'object') {
    const requires = (metadata as { requires?: { bins?: unknown } }).requires
    push(requires?.bins)
  }
  const binMatch = block.match(/"bins"\s*:\s*\[([^\]]*)\]/i)
  if (binMatch) {
    for (const item of binMatch[1].split(',')) {
      const value = item.trim().replace(/^["']|["']$/g, '')
      if (value) bins.add(value)
    }
  }
  return [...bins]
}

function countScripts(directory: string, depth = 0): number {
  if (depth > 4) return 0
  let count = 0
  let entries
  try {
    entries = readdirSync(directory, { withFileTypes: true })
  } catch {
    return 0
  }
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue
    const fullPath = join(directory, entry.name)
    if (entry.isDirectory()) {
      count += countScripts(fullPath, depth + 1)
    } else if (SCRIPT_EXTENSIONS.has(entry.name.slice(entry.name.lastIndexOf('.')).toLowerCase())) {
      count += 1
    }
  }
  return count
}

export function listLocalSkills(): LocalSkill[] {
  const skills: LocalSkill[] = []
  const seen = new Set<string>()

  for (const root of skillRoots()) {
    let entries
    try {
      entries = readdirSync(root.path, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const skillDir = join(root.path, entry.name)
      const skillFile = join(skillDir, 'SKILL.md')
      if (!existsSync(skillFile)) continue
      let raw = ''
      try {
        raw = readFileSync(skillFile, 'utf8')
      } catch {
        continue
      }
      const { data, body } = parseFrontmatter(raw)
      const name = String(data.name ?? entry.name).trim()
      const key = name.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      const description =
        String(data.description ?? '')
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, 300) ||
        (body
          .split('\n')
          .map((line) => line.trim())
          .find((line) => line && !line.startsWith('#')) ??
          '')
      const scriptCount = countScripts(skillDir)
      const installed = readInstalledMeta(skillDir)
      const managed = isManagedSkillPath(skillDir)
      skills.push({
        name,
        description,
        path: skillDir,
        source: managed ? '已安装' : root.label,
        hasScripts: scriptCount > 0,
        scriptCount,
        requiresBins: parseBins(raw, data.metadata),
        allowedTools: String(data['allowed-tools'] ?? '')
          .split(/[\s,]+/)
          .map((item) => item.trim())
          .filter(Boolean),
        id: installed?.id ?? (managed ? entry.name : undefined),
        version: installed?.version ?? String(data.version ?? '').trim(),
        managed,
        enabled: managed ? installed?.enabled !== false : true,
        installedAt: installed?.installedAt,
      })
      if (skills.length >= 300) break
    }
    if (skills.length >= 300) break
  }

  return skills.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
}

function assertSkillDirectory(pathArg: string): string {
  const target = resolve(pathArg)
  const allowed = skillRoots().some((root) => target.startsWith(resolve(root.path) + sep))
  if (!allowed) throw new Error('只能访问本地技能目录')
  if (!existsSync(target) || !statSync(target).isDirectory()) throw new Error('技能目录不存在')
  return target
}

function listSkillScripts(directory: string, depth = 0, root = directory): string[] {
  if (depth > 5) return []
  const result: string[] = []
  let entries
  try {
    entries = readdirSync(directory, { withFileTypes: true })
  } catch {
    return result
  }
  for (const entry of entries) {
    if (result.length >= 200) break
    if (entry.name === 'node_modules' || entry.name === '.git') continue
    const fullPath = join(directory, entry.name)
    if (entry.isDirectory()) {
      result.push(...listSkillScripts(fullPath, depth + 1, root))
    } else if (SCRIPT_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
      result.push(relative(root, fullPath).replace(/\\/g, '/'))
    }
  }
  return result
}

export function readSkillDetails(pathArg: string): SkillDetails {
  const target = assertSkillDirectory(pathArg)
  const skillFile = join(target, 'SKILL.md')
  if (!existsSync(skillFile)) throw new Error('技能缺少 SKILL.md')
  const raw = readFileSync(skillFile, 'utf8').slice(0, 300000)
  const { data, body } = parseFrontmatter(raw)
  const description =
    String(data.description ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 300) ||
    (body
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line && !line.startsWith('#')) ?? '')
  return {
    name: String(data.name ?? basename(target)).trim(),
    description,
    path: target,
    instructions: raw,
    scripts: listSkillScripts(target).sort((a, b) => a.localeCompare(b)),
  }
}

export function openSkillFolder(pathArg: string): boolean {
  const target = resolve(pathArg)
  const allowed = skillRoots().some((root) => target.startsWith(resolve(root.path) + sep))
  if (!allowed) throw new Error('只能打开本地技能目录')
  if (!existsSync(target) || !statSync(target).isDirectory()) throw new Error('目录不存在')
  void shell.openPath(target)
  addAuditLog({ actor: 'user', action: 'skill.open-folder', target, approval: 'user', result: 'ok' })
  return true
}
