import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  applyOrganization,
  buildPreview,
  categoryForFile,
  undoOrganization,
} from '../desktopOrganizerCore'

const roots: string[] = []

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'agent-os-organizer-'))
  roots.push(root)
  return root
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

describe('file organizer', () => {
  it('categorizes common files and ignores shortcuts', () => {
    expect(categoryForFile('报告.docx')?.label).toBe('文档')
    expect(categoryForFile('成绩.xlsx')?.label).toBe('表格')
    expect(categoryForFile('照片.JPG')?.label).toBe('图片')
    expect(categoryForFile('未知文件.xyz')?.label).toBe('其他')
    expect(categoryForFile('微信.lnk')).toBeNull()
    expect(categoryForFile('desktop.ini')).toBeNull()
  })

  it('previews files before changing the desktop', () => {
    const root = tempRoot()
    const desktop = join(root, 'Desktop')
    mkdirSync(desktop)
    writeFileSync(join(desktop, '报告.docx'), 'doc')
    writeFileSync(join(desktop, '照片.jpg'), 'image')
    writeFileSync(join(desktop, '音乐.mp3'), 'audio')
    writeFileSync(join(desktop, '资料.zip'), 'archive')
    writeFileSync(join(desktop, '未知.xyz'), 'other')
    writeFileSync(join(desktop, '微信.lnk'), 'shortcut')
    writeFileSync(join(desktop, 'desktop.ini'), 'system')

    const preview = buildPreview('desktop', desktop, 'type')

    expect(preview.totalFiles).toBe(5)
    expect(preview.skipped).toBe(2)
    expect(preview.groups.map((group) => group.label)).toEqual(['文档', '图片', '音频', '压缩包', '其他'])
    expect(existsSync(join(desktop, '报告.docx'))).toBe(true)
    expect(existsSync(join(desktop, '整理归档'))).toBe(false)
  })

  it('moves files without overwriting and can undo the last run', () => {
    const root = tempRoot()
    const desktop = join(root, 'Desktop')
    const manifest = join(root, 'organizer.json')
    mkdirSync(desktop)
    mkdirSync(join(desktop, '整理归档', '图片'), { recursive: true })
    writeFileSync(join(desktop, '报告.docx'), 'doc')
    writeFileSync(join(desktop, '照片.jpg'), 'image')
    writeFileSync(join(desktop, '微信.lnk'), 'shortcut')
    writeFileSync(join(desktop, '整理归档', '图片', '照片.jpg'), 'existing')

    const result = applyOrganization('desktop', desktop, manifest, 'type')

    expect(result.ok).toBe(true)
    expect(result.moved).toBe(2)
    expect(existsSync(join(desktop, '报告.docx'))).toBe(false)
    expect(existsSync(join(desktop, '整理归档', '文档', '报告.docx'))).toBe(true)
    expect(existsSync(join(desktop, '整理归档', '图片', '照片 (2).jpg'))).toBe(true)
    expect(existsSync(join(desktop, '微信.lnk'))).toBe(true)
    expect(JSON.parse(readFileSync(manifest, 'utf8')).moves).toHaveLength(2)

    const undo = undoOrganization(manifest)

    expect(undo.ok).toBe(true)
    expect(undo.moved).toBe(2)
    expect(existsSync(join(desktop, '报告.docx'))).toBe(true)
    expect(existsSync(join(desktop, '照片.jpg'))).toBe(true)
    expect(existsSync(manifest)).toBe(false)
    expect(existsSync(join(desktop, '整理归档', '图片', '照片.jpg'))).toBe(true)
  })

  it('moves repeated content into a separate folder without deleting it', () => {
    const root = tempRoot()
    const desktop = join(root, 'Desktop')
    const manifest = join(root, 'organizer.json')
    mkdirSync(desktop)
    writeFileSync(join(desktop, 'a.txt'), 'same')
    writeFileSync(join(desktop, 'b.txt'), 'same')
    writeFileSync(join(desktop, 'c.txt'), 'different')

    const preview = buildPreview('desktop', desktop, 'type')

    expect(preview.groups.map((group) => group.label)).toEqual(['文档', '重复文件'])
    expect(preview.groups.find((group) => group.label === '重复文件')?.count).toBe(1)

    const result = applyOrganization('desktop', desktop, manifest, 'type')

    expect(result.moved).toBe(3)
    expect(existsSync(join(desktop, '整理归档', '文档', 'a.txt'))).toBe(true)
    expect(existsSync(join(desktop, '整理归档', '文档', 'c.txt'))).toBe(true)
    expect(existsSync(join(desktop, '整理归档', '重复文件', 'b.txt'))).toBe(true)
  })

  it('archives downloads by month', () => {
    const root = tempRoot()
    const downloads = join(root, 'Downloads')
    const manifest = join(root, 'organizer.json')
    mkdirSync(downloads)
    const oldFile = join(downloads, '旧文件.txt')
    const newFile = join(downloads, '新照片.jpg')
    writeFileSync(oldFile, 'old')
    writeFileSync(newFile, 'new')
    utimesSync(oldFile, new Date(2025, 11, 15), new Date(2025, 11, 15))
    utimesSync(newFile, new Date(2026, 0, 15), new Date(2026, 0, 15))

    const preview = buildPreview('downloads', downloads, 'date')

    expect(preview.groups.map((group) => group.label)).toEqual(['2026年1月', '2025年12月'])
    expect(preview.groups[0].folder).toContain('2026-01')

    const result = applyOrganization('downloads', downloads, manifest, 'date')

    expect(result.moved).toBe(2)
    expect(existsSync(join(downloads, '整理归档', '按日期', '2026-01', '新照片.jpg'))).toBe(true)
    expect(existsSync(join(downloads, '整理归档', '按日期', '2025-12', '旧文件.txt'))).toBe(true)
  })

  it('only moves duplicate photos and leaves unique photos alone', () => {
    const root = tempRoot()
    const downloads = join(root, 'Downloads')
    const manifest = join(root, 'organizer.json')
    mkdirSync(downloads)
    writeFileSync(join(downloads, 'a.jpg'), 'same-photo')
    writeFileSync(join(downloads, 'b.jpg'), 'same-photo')
    writeFileSync(join(downloads, 'unique.png'), 'unique-photo')
    writeFileSync(join(downloads, 'note.txt'), 'text')

    const preview = buildPreview('downloads', downloads, 'photos')

    expect(preview.scannedFiles).toBe(4)
    expect(preview.totalFiles).toBe(1)
    expect(preview.groups.map((group) => group.label)).toEqual(['重复照片'])

    const result = applyOrganization('downloads', downloads, manifest, 'photos')

    expect(result.moved).toBe(1)
    expect(existsSync(join(downloads, 'a.jpg'))).toBe(true)
    expect(existsSync(join(downloads, 'unique.png'))).toBe(true)
    expect(existsSync(join(downloads, 'note.txt'))).toBe(true)
    expect(existsSync(join(downloads, '整理归档', '重复照片', 'b.jpg'))).toBe(true)
  })
})
