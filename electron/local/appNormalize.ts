import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { dirname } from 'node:path'
import type { AppInfo } from '../../shared/types'

export interface RawShortcut {
  name?: string
  target?: string
  args?: string
  lnk?: string
  icon?: string
}

export interface RawRegistryApp {
  name?: string
  version?: string
  publisher?: string
  installLocation?: string
  displayIcon?: string
  systemComponent?: number | string
}

export interface RawAppScan {
  shortcuts?: RawShortcut[]
  registry?: RawRegistryApp[]
}

const EXCLUDED_NAME =
  /uninstall|卸载|update|更新|updater|repair|修复|readme|help|帮助|documentation|manual|官网|website|support|redistributable|runtime|sdk|driver|visual c\+\+|windows software development|application compatibility|hotfix|update for|reset|preferences|cache|skinned|safe mode|安全模式|license|激活/i

function clean(value: unknown): string {
  return String(value ?? '').trim()
}

function stableId(name: string, target: string): string {
  return `app-${createHash('sha1').update(`${name.toLowerCase()}|${target.toLowerCase()}`).digest('hex').slice(0, 16)}`
}

function exeFromDisplayIcon(value: string): string {
  if (!value) return ''
  const withoutArgs = value.replace(/,\d+$/, '').trim()
  const unquoted = withoutArgs.replace(/^"|"$/g, '')
  return unquoted.toLowerCase().endsWith('.exe') ? unquoted : ''
}

function exeFromTarget(value: string): string {
  return value.toLowerCase().endsWith('.exe') ? value : ''
}

function normalizeRegistry(raw: RawRegistryApp[]): Map<string, RawRegistryApp> {
  const map = new Map<string, RawRegistryApp>()
  for (const item of raw) {
    const name = clean(item.name)
    if (!name || EXCLUDED_NAME.test(name)) continue
    if (Number(item.systemComponent) === 1) continue
    const key = name.toLowerCase()
    if (!map.has(key)) map.set(key, item)
  }
  return map
}

export function normalizeApps(raw: RawAppScan): AppInfo[] {
  const shortcuts = (Array.isArray(raw.shortcuts) ? raw.shortcuts : []).filter(Boolean)
  const registry = normalizeRegistry(Array.isArray(raw.registry) ? raw.registry : [])
  const map = new Map<string, AppInfo>()

  for (const shortcut of shortcuts) {
    const name = clean(shortcut.name)
    const target = clean(shortcut.target)
    const lnk = clean(shortcut.lnk)
    if (!name || !lnk || EXCLUDED_NAME.test(name)) continue
    if (!target && !lnk) continue
    const executable = exeFromTarget(target)
    const key = name.toLowerCase()
    if (map.has(key)) continue
    const meta = registry.get(key)
    map.set(key, {
      id: stableId(name, lnk),
      name,
      publisher: clean(meta?.publisher),
      version: clean(meta?.version),
      installPath: clean(meta?.installLocation) || (executable ? dirname(executable) : ''),
      executable,
      launchTarget: lnk,
      source: 'start-menu',
      detected: existsSync(lnk),
    })
  }

  for (const [key, item] of registry) {
    if (map.has(key)) continue
    const name = clean(item.name)
    const iconExe = exeFromDisplayIcon(clean(item.displayIcon))
    const executable = iconExe || exeFromTarget(clean(item.installLocation))
    if (!executable) continue
    map.set(key, {
      id: stableId(name, executable),
      name,
      publisher: clean(item.publisher),
      version: clean(item.version),
      installPath: clean(item.installLocation) || dirname(executable),
      executable,
      launchTarget: executable,
      source: 'registry',
      detected: existsSync(executable),
    })
  }

  const byExecutable = new Map<string, AppInfo>()
  for (const app of map.values()) {
    if (!app.launchTarget || app.name === 'Agent OS') continue
    const key = (app.executable || app.launchTarget).toLowerCase()
    const existing = byExecutable.get(key)
    if (!existing) {
      byExecutable.set(key, app)
      continue
    }
    if (existing.source === 'registry' && app.source === 'start-menu') {
      byExecutable.set(key, app)
    }
  }

  return [...byExecutable.values()]
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    .slice(0, 500)
}
