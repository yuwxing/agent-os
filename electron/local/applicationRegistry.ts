import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { AppInfo } from '../../shared/types'
import { normalizeApps, type RawAppScan } from './appNormalize'
import { listStoredApps, upsertApps } from './repository'

const execFileAsync = promisify(execFile)
const CACHE_TTL_MS = 10 * 60 * 1000

const POWERSHELL_SCAN = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = 'SilentlyContinue'
$ws = New-Object -ComObject WScript.Shell
$dirs = @("$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs", "$env:ProgramData\\Microsoft\\Windows\\Start Menu\\Programs")
$shortcuts = @()
foreach ($dir in $dirs) {
  if (Test-Path -LiteralPath $dir) {
    Get-ChildItem -LiteralPath $dir -Recurse -Filter *.lnk -ErrorAction SilentlyContinue | ForEach-Object {
      $s = $ws.CreateShortcut($_.FullName)
      $shortcuts += [pscustomobject]@{
        name = $_.BaseName
        target = [string]$s.TargetPath
        args = [string]$s.Arguments
        lnk = $_.FullName
        icon = [string]$s.IconLocation
      }
    }
  }
}
$registryPaths = @(
  'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
)
$registry = @()
foreach ($path in $registryPaths) {
  Get-ItemProperty -Path $path -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName } | ForEach-Object {
    $registry += [pscustomobject]@{
      name = [string]$_.DisplayName
      version = [string]$_.DisplayVersion
      publisher = [string]$_.Publisher
      installLocation = [string]$_.InstallLocation
      displayIcon = [string]$_.DisplayIcon
      systemComponent = [int]$_.SystemComponent
    }
  }
}
@{ shortcuts = $shortcuts; registry = $registry } | ConvertTo-Json -Depth 6 -Compress
`

async function scanRawApps(): Promise<RawAppScan> {
  const encoded = Buffer.from(POWERSHELL_SCAN, 'utf16le').toString('base64')
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
    { windowsHide: true, timeout: 30000, maxBuffer: 20 * 1024 * 1024, encoding: 'utf8' },
  )
  const text = String(stdout ?? '').replace(/^\uFEFF/, '').trim()
  if (!text) throw new Error('应用扫描没有返回数据')
  return JSON.parse(text) as RawAppScan
}

export class ApplicationRegistry {
  private cache: AppInfo[] = []
  private scannedAt = 0
  private loading: Promise<AppInfo[]> | null = null

  async list(force = false): Promise<AppInfo[]> {
    if (!force && this.cache.length > 0 && Date.now() - this.scannedAt < CACHE_TTL_MS) {
      return this.cache
    }
    if (this.loading) return this.loading
    this.loading = this.scan()
    try {
      return await this.loading
    } finally {
      this.loading = null
    }
  }

  private async scan(): Promise<AppInfo[]> {
    try {
      const raw = await scanRawApps()
      const apps = normalizeApps(raw)
      upsertApps(apps)
      this.cache = apps
      this.scannedAt = Date.now()
      return apps
    } catch (error) {
      const stored = listStoredApps()
      if (stored.length > 0) {
        this.cache = stored
        this.scannedAt = Date.now()
        return stored
      }
      throw error
    }
  }

  async get(id: string): Promise<AppInfo | null> {
    const apps = await this.list()
    return apps.find((app) => app.id === id) ?? null
  }
}
