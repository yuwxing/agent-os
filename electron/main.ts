import { app, BrowserWindow, Tray, Menu, globalShortcut, ipcMain, nativeImage, dialog, screen, shell } from 'electron'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { closeDatabase, markInterruptedTasks, openDatabase } from './database'
import { registerIpcHandlers } from './ipc/registerIpc'
import { applyAutostartSetting } from './services/settingsService'
import { closeMcpServers } from './services/mcpService'
import { disposeLocalRuntime, initLocalRuntime } from './local/localRuntime'
import { WindowManager } from './windows/windowManager'
import { dualAiStatus, ensureDualAi, stopDualAi } from './services/dualAiService'

const APP_ID = 'cn.weaigo.agentos'

// 仅用于本地开发/自动化测试时隔离数据目录，不设置时使用正常的 userData。
if (process.env.AGENT_OS_USER_DATA) {
  app.setPath('userData', process.env.AGENT_OS_USER_DATA)
}

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false
let windowManager: WindowManager | null = null

const WINDOW_APPS = new Set(['comic', 'screenplay', 'files', 'models', 'mesh', 'workflows', 'settings'])

function assertTrustedWindowRequest(event: Electron.IpcMainInvokeEvent): void {
  const url = event.senderFrame?.url ?? ''
  const trusted = url.startsWith('file://') || /^http:\/\/(127\.0\.0\.1|localhost):\d+\//.test(url)
  if (!trusted) throw new Error('拒绝来自未知页面的窗口请求')
}

function createWindow(): void {
  if (mainWindow) {
    mainWindow.show()
    mainWindow.focus()
    return
  }

  const workArea = screen.getPrimaryDisplay().workAreaSize
  const width = Math.max(900, Math.min(1320, workArea.width - 48))
  const height = Math.max(640, Math.min(860, workArea.height - 48))

  mainWindow = new BrowserWindow({
    width,
    height,
    minWidth: Math.min(1000, width),
    minHeight: Math.min(640, height),
    center: true,
    title: 'Agent OS',
    backgroundColor: '#f8fafc',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      preload: join(__dirname, 'preload.js'),
    },
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    void mainWindow.loadFile(join(__dirname, '../dist/index.html'))
  }

  mainWindow.on('close', (event) => {
    if (!isQuitting && tray) {
      event.preventDefault()
      mainWindow?.hide()
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function createTray(): void {
  const iconPath = join(__dirname, '../assets/icon.png')
  if (!existsSync(iconPath)) {
    console.warn('[Agent OS] 托盘图标不存在，关闭窗口将直接退出。')
    return
  }
  const icon = nativeImage.createFromPath(iconPath)
  if (icon.isEmpty()) {
    console.warn('[Agent OS] 托盘图标无法读取，关闭窗口将直接退出。')
    return
  }
  tray = new Tray(icon)
  tray.setToolTip('Agent OS')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: '打开 Agent OS',
        click: () => {
          createWindow()
        },
      },
      {
        label: '指挥台（Ctrl+K）',
        click: () => {
          createWindow()
          mainWindow?.webContents.send('agent-os:open-command')
        },
      },
      { type: 'separator' },
      {
        label: '退出',
        click: () => {
          isQuitting = true
          app.quit()
        },
      },
    ]),
  )
  tray.on('click', () => createWindow())
}

function registerShortcuts(): void {
  const ok = globalShortcut.register('CommandOrControl+K', () => {
    createWindow()
    mainWindow?.show()
    mainWindow?.focus()
    mainWindow?.webContents.send('agent-os:open-command')
  })
  if (!ok) {
    void dialog.showMessageBox({
      type: 'warning',
      title: '快捷键被占用',
      message: 'Ctrl+K 已被其他软件占用，指令中心仍可从窗口内点击打开。',
    })
  }
  globalShortcut.register('CommandOrControl+Shift+K', () => {
    createWindow()
    mainWindow?.show()
    mainWindow?.focus()
    mainWindow?.webContents.send('agent-os:open-tasks')
  })
}

function registerIpc(): void {
  registerIpcHandlers()
  ipcMain.handle('agent-os:show-window', () => {
    createWindow()
    return true
  })
  ipcMain.handle('window:open', (event, appId, title) => {
    assertTrustedWindowRequest(event)
    const manager = windowManager
    if (!manager) throw new Error('窗口管理器未初始化')
    return manager.open(String(appId ?? ''), title ? String(title) : undefined)
  })
  ipcMain.handle('window:list', (event) => {
    assertTrustedWindowRequest(event)
    return windowManager?.list() ?? []
  })
  ipcMain.handle('window:close', (event, id) => {
    assertTrustedWindowRequest(event)
    return windowManager?.close(String(id ?? '')) ?? false
  })
  ipcMain.handle('window:minimize', (event, id) => {
    assertTrustedWindowRequest(event)
    return windowManager?.minimize(String(id ?? '')) ?? false
  })
  ipcMain.handle('window:maximize', (event, id) => {
    assertTrustedWindowRequest(event)
    return windowManager?.maximize(String(id ?? '')) ?? false
  })
  ipcMain.handle('window:focus', (event, id) => {
    assertTrustedWindowRequest(event)
    return windowManager?.focus(String(id ?? '')) ?? false
  })
  ipcMain.handle('dual-ai:ensure', (event) => {
    assertTrustedWindowRequest(event)
    return ensureDualAi()
  })
  ipcMain.handle('dual-ai:status', (event) => {
    assertTrustedWindowRequest(event)
    return dualAiStatus()
  })
  ipcMain.handle('dual-ai:stop', (event) => {
    assertTrustedWindowRequest(event)
    return stopDualAi()
  })
  ipcMain.handle('dual-ai:open-external', (event, url) => {
    assertTrustedWindowRequest(event)
    const target = String(url ?? '')
    if (!/^https?:\/\/(127\.0\.0\.1|localhost):\d+\//.test(target)) return false
    void shell.openExternal(target)
    return true
  })
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    createWindow()
    mainWindow?.show()
    mainWindow?.focus()
  })

  app.whenReady().then(() => {
    app.setAppUserModelId(APP_ID)
    openDatabase()
    markInterruptedTasks()
    initLocalRuntime()
    windowManager = new WindowManager(
      join(__dirname, 'preload.js'),
      join(__dirname, '../dist/index.html'),
      WINDOW_APPS,
      process.env.VITE_DEV_SERVER_URL,
    )
    registerIpc()
    createWindow()
    createTray()
    registerShortcuts()
    applyAutostartSetting()

    app.on('activate', () => {
      createWindow()
    })
  })
}

app.on('before-quit', () => {
  isQuitting = true
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !tray) {
    app.quit()
  }
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
  void stopDualAi()
  void closeMcpServers()
  void disposeLocalRuntime()
  closeDatabase()
})
