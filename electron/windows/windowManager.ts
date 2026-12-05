import { BrowserWindow } from 'electron'
import type { AppWindowInfo } from '../../shared/types'

interface Entry {
  window: BrowserWindow
  appId: string
  title: string
}

export class WindowManager {
  private windows = new Map<string, Entry>()

  constructor(
    private preloadPath: string,
    private indexPath: string,
    private allowedApps: Set<string>,
    private devUrl?: string,
  ) {}

  open(appId: string, title?: string): AppWindowInfo {
    if (!this.allowedApps.has(appId)) throw new Error(`不支持的应用窗口：${appId}`)
    const existing = this.windows.get(appId)
    if (existing && !existing.window.isDestroyed()) {
      if (existing.window.isMinimized()) existing.window.restore()
      existing.window.show()
      existing.window.focus()
      return this.info(existing)
    }

    const window = new BrowserWindow({
      width: 1180,
      height: 780,
      minWidth: 860,
      minHeight: 560,
      show: false,
      title: title || appId,
      backgroundColor: '#f4faf3',
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        preload: this.preloadPath,
      },
    })
    window.setMenuBarVisibility(false)
    const entry: Entry = { window, appId, title: title || appId }
    this.windows.set(appId, entry)
    window.on('closed', () => {
      this.windows.delete(appId)
    })
    window.once('ready-to-show', () => {
      window.show()
      window.focus()
    })

    if (this.devUrl) {
      const separator = this.devUrl.includes('?') ? '&' : '?'
      void window.loadURL(`${this.devUrl}${separator}app=${encodeURIComponent(appId)}`)
    } else {
      void window.loadFile(this.indexPath, { query: { app: appId } })
    }
    return this.info(entry)
  }

  list(): AppWindowInfo[] {
    return [...this.windows.values()]
      .filter((entry) => !entry.window.isDestroyed())
      .map((entry) => this.info(entry))
  }

  close(id: string): boolean {
    const entry = this.find(id)
    if (!entry) return false
    entry.window.close()
    return true
  }

  minimize(id: string): boolean {
    const entry = this.find(id)
    if (!entry) return false
    entry.window.minimize()
    return true
  }

  maximize(id: string): boolean {
    const entry = this.find(id)
    if (!entry) return false
    if (entry.window.isMaximized()) entry.window.unmaximize()
    else entry.window.maximize()
    return true
  }

  focus(id: string): boolean {
    const entry = this.find(id)
    if (!entry) return false
    if (entry.window.isMinimized()) entry.window.restore()
    entry.window.show()
    entry.window.focus()
    return true
  }

  private find(id: string): Entry | undefined {
    return [...this.windows.values()].find((entry) => String(entry.window.id) === id)
  }

  private info(entry: Entry): AppWindowInfo {
    const bounds = entry.window.getBounds()
    return {
      id: String(entry.window.id),
      appId: entry.appId,
      title: entry.window.getTitle() || entry.title,
      bounds,
      minimized: entry.window.isMinimized(),
      maximized: entry.window.isMaximized(),
    }
  }
}
