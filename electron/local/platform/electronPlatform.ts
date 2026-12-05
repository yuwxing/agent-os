import { BrowserWindow, dialog, shell } from 'electron'
import { readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { FolderEntry, FolderListing } from '../../../shared/types'
import type { ExplorerPlatform } from '../adapters/explorerAdapter'

export class ElectronPlatform implements ExplorerPlatform {
  async pickFolder(): Promise<string | null> {
    const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const result = await dialog.showOpenDialog(window, {
      title: '选择 Agent OS 可以访问的文件夹',
      properties: ['openDirectory', 'createDirectory'],
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  }

  async pickImages(): Promise<string[]> {
    const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const result = await dialog.showOpenDialog(window, {
      title: '选择要附加到任务的图片',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }],
    })
    return result.canceled ? [] : result.filePaths
  }

  async listFolder(path: string): Promise<FolderListing> {
    const entries: FolderEntry[] = []
    let dirs
    try {
      dirs = readdirSync(path, { withFileTypes: true })
    } catch {
      throw new Error('无法读取这个文件夹，请检查权限')
    }
    for (const entry of dirs) {
      if (entries.length >= 500) break
      const fullPath = join(path, entry.name)
      try {
        const stat = statSync(fullPath)
        entries.push({
          name: entry.name,
          path: fullPath,
          type: entry.isDirectory() ? 'folder' : 'file',
          size: stat.size,
          modifiedAt: stat.mtime.toISOString(),
        })
      } catch {
        // 跳过无法读取的条目
      }
    }
    entries.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1
      return a.name.localeCompare(b.name, 'zh-CN')
    })
    return {
      path,
      parent: dirname(path),
      entries,
    }
  }

  async openPath(path: string): Promise<string> {
    return shell.openPath(path)
  }

  async showItemInFolder(path: string): Promise<void> {
    shell.showItemInFolder(path)
  }
}
