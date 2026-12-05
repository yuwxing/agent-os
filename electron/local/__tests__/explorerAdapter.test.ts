import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { FolderListing } from '../../../shared/types'
import { ExplorerAdapter, type ExplorerPlatform } from '../adapters/explorerAdapter'
import { createPathPolicy } from '../pathPolicy'
import type { AdapterContext } from '../types'

let root = ''
let outside = ''

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'agent-os-explorer-'))
  outside = mkdtempSync(join(tmpdir(), 'agent-os-explorer-outside-'))
  mkdirSync(join(root, 'docs'))
  writeFileSync(join(root, 'docs', 'a.txt'), 'hello')
  writeFileSync(join(root, 'run.exe'), 'not really')
  writeFileSync(join(outside, 'secret.txt'), 'secret')
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
  rmSync(outside, { recursive: true, force: true })
})

function context(): AdapterContext {
  return {
    jobId: 'job-test',
    workspace: root,
    signal: new AbortController().signal,
    progress: vi.fn(),
    log: vi.fn(),
  }
}

function createPlatform(listing: FolderListing) {
  const opened: string[] = []
  const revealed: string[] = []
  const platform: ExplorerPlatform = {
    pickFolder: async () => root,
    listFolder: async () => listing,
    openPath: async (path) => {
      opened.push(path)
      return ''
    },
    showItemInFolder: async (path) => {
      revealed.push(path)
    },
  }
  return { platform, opened, revealed }
}

describe('ExplorerAdapter', () => {
  it('declares its tools', () => {
    const { platform } = createPlatform({ path: root, parent: '', entries: [] })
    const adapter = new ExplorerAdapter(platform, () => createPathPolicy(root, []))
    expect(adapter.tools().map((tool) => tool.toolId)).toEqual([
      'explorer.list-folder',
      'explorer.open-folder',
      'explorer.reveal',
      'explorer.open-file',
    ])
  })

  it('lists a granted folder and opens it', async () => {
    const listing: FolderListing = {
      path: root,
      parent: '',
      entries: [{ name: 'docs', path: join(root, 'docs'), type: 'folder', size: 0, modifiedAt: '' }],
    }
    const { platform, opened } = createPlatform(listing)
    const adapter = new ExplorerAdapter(platform, () => createPathPolicy(root, []))
    const listResult = await adapter.execute('explorer.list-folder', { path: root }, context())
    expect(listResult.ok).toBe(true)
    expect((listResult.data as FolderListing).entries).toHaveLength(1)

    const openResult = await adapter.execute('explorer.open-folder', { path: root }, context())
    expect(openResult.ok).toBe(true)
    expect(opened).toContain(root)
  })

  it('blocks executables and paths outside the grant', async () => {
    const { platform } = createPlatform({ path: root, parent: '', entries: [] })
    const adapter = new ExplorerAdapter(platform, () => createPathPolicy(root, []))
    await expect(
      adapter.execute('explorer.open-file', { path: join(root, 'run.exe') }, context()),
    ).rejects.toThrow('不能直接打开')
    await expect(
      adapter.execute('explorer.list-folder', { path: outside }, context()),
    ).rejects.toThrow('不在你授权')
  })

  it('opens an allowed text file and reveals a path', async () => {
    const { platform, opened, revealed } = createPlatform({ path: root, parent: '', entries: [] })
    const adapter = new ExplorerAdapter(platform, () => createPathPolicy(root, []))
    const openResult = await adapter.execute(
      'explorer.open-file',
      { path: join(root, 'docs', 'a.txt') },
      context(),
    )
    expect(openResult.ok).toBe(true)
    expect(opened.some((path) => path.endsWith('a.txt'))).toBe(true)

    const revealResult = await adapter.execute(
      'explorer.reveal',
      { path: join(root, 'docs', 'a.txt') },
      context(),
    )
    expect(revealResult.ok).toBe(true)
    expect(revealed.some((path) => path.endsWith('a.txt'))).toBe(true)
  })
})
