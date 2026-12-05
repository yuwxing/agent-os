import { createHash } from 'node:crypto'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, extname, join, resolve, sep } from 'node:path'
import type {
  OrganizationGroup,
  OrganizationMode,
  OrganizationPreview,
  OrganizationResult,
  OrganizationSource,
} from '../../shared/types'

interface Category {
  key: string
  label: string
  folder: string
  extensions: string[]
}

interface ScannedFile {
  name: string
  path: string
  size: number
  modifiedAt: number
  category: Category
  hash?: string
}

interface Manifest {
  version: 1
  source?: OrganizationSource
  mode?: OrganizationMode
  folder?: string
  desktop?: string
  targetRoot: string
  createdAt: string
  moves: Array<{ from: string; to: string }>
}

interface PlannedMove {
  file: ScannedFile
  folder: string
}

const ROOT_FOLDER = '整理归档'
const DUPLICATE_FOLDER = '重复文件'
const DUPLICATE_PHOTO_FOLDER = '重复照片'
const DATE_FOLDER = '按日期'
const MAX_FILES = 2000
const MAX_HASH_SIZE = 50 * 1024 * 1024
const IGNORED_NAMES = new Set(['desktop.ini', 'thumbs.db'])
const IGNORED_EXTENSIONS = new Set(['.lnk', '.url', '.tmp', '.crdownload', '.part'])

const CATEGORIES: Category[] = [
  {
    key: 'document',
    label: '文档',
    folder: '文档',
    extensions: ['.doc', '.docx', '.pdf', '.txt', '.md', '.rtf', '.odt', '.pages', '.wps'],
  },
  {
    key: 'sheet',
    label: '表格',
    folder: '表格',
    extensions: ['.xls', '.xlsx', '.csv', '.ods', '.numbers', '.et'],
  },
  {
    key: 'slide',
    label: '演示',
    folder: '演示',
    extensions: ['.ppt', '.pptx', '.odp', '.key', '.dps'],
  },
  {
    key: 'image',
    label: '图片',
    folder: '图片',
    extensions: ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg', '.heic', '.tif', '.tiff'],
  },
  {
    key: 'video',
    label: '视频',
    folder: '视频',
    extensions: ['.mp4', '.mov', '.mkv', '.avi', '.wmv', '.flv', '.webm', '.m4v'],
  },
  {
    key: 'audio',
    label: '音频',
    folder: '音频',
    extensions: ['.mp3', '.wav', '.flac', '.aac', '.ogg', '.m4a', '.wma'],
  },
  {
    key: 'archive',
    label: '压缩包',
    folder: '压缩包',
    extensions: ['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2'],
  },
  {
    key: 'installer',
    label: '安装包',
    folder: '安装包',
    extensions: ['.exe', '.msi', '.msix', '.appx'],
  },
  {
    key: 'code',
    label: '代码',
    folder: '代码',
    extensions: ['.js', '.ts', '.json', '.html', '.css', '.py', '.java', '.sql', '.xml', '.yml', '.yaml'],
  },
  {
    key: 'other',
    label: '其他',
    folder: '其他',
    extensions: [],
  },
]

const IMAGE_EXTENSIONS = new Set(CATEGORIES.find((item) => item.key === 'image')?.extensions ?? [])

function normalized(path: string): string {
  return resolve(path).replace(/[\\/]+$/, '') || resolve(path)
}

function isUnder(root: string, target: string): boolean {
  const a = process.platform === 'win32' ? normalized(root).toLowerCase() : normalized(root)
  const b = process.platform === 'win32' ? normalized(target).toLowerCase() : normalized(target)
  return b === a || b.startsWith(a + sep)
}

function isImage(file: ScannedFile): boolean {
  return IMAGE_EXTENSIONS.has(extname(file.name).toLowerCase())
}

export function categoryForFile(name: string): Category | null {
  const lower = name.toLowerCase()
  if (lower.startsWith('.') || lower.startsWith('~$')) return null
  if (IGNORED_NAMES.has(lower)) return null
  const ext = extname(lower)
  if (IGNORED_EXTENSIONS.has(ext)) return null
  return CATEGORIES.find((item) => item.extensions.includes(ext)) ?? CATEGORIES[CATEGORIES.length - 1]
}

function scanFolder(folder: string): { files: ScannedFile[]; skipped: number } {
  const entries = readdirSync(folder, { withFileTypes: true })
  const files: ScannedFile[] = []
  let skipped = 0
  for (const entry of entries) {
    if (files.length >= MAX_FILES) break
    if (!entry.isFile()) continue
    const fullPath = join(folder, entry.name)
    let stat
    try {
      stat = lstatSync(fullPath)
    } catch {
      continue
    }
    if (!stat.isFile()) continue
    const category = categoryForFile(entry.name)
    if (!category) {
      skipped += 1
      continue
    }
    files.push({
      name: entry.name,
      path: fullPath,
      size: stat.size,
      modifiedAt: stat.mtimeMs,
      category,
    })
  }
  addHashes(files)
  return { files, skipped }
}

function addHashes(files: ScannedFile[]): void {
  const sameSize = new Map<number, ScannedFile[]>()
  for (const file of files) {
    if (file.size === 0 || file.size > MAX_HASH_SIZE) continue
    const group = sameSize.get(file.size) ?? []
    group.push(file)
    sameSize.set(file.size, group)
  }
  for (const group of sameSize.values()) {
    if (group.length < 2) continue
    for (const file of group) {
      try {
        file.hash = createHash('sha256').update(readFileSync(file.path)).digest('hex')
      } catch {
        file.hash = undefined
      }
    }
  }
}

function duplicatePaths(files: ScannedFile[]): Set<string> {
  const byHash = new Map<string, ScannedFile[]>()
  for (const file of files) {
    if (!file.hash) continue
    const group = byHash.get(file.hash) ?? []
    group.push(file)
    byHash.set(file.hash, group)
  }
  const duplicates = new Set<string>()
  for (const group of byHash.values()) {
    if (group.length < 2) continue
    group.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    for (const file of group.slice(1)) duplicates.add(file.path)
  }
  return duplicates
}

function monthKey(timestamp: number): string {
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return '未知日期'
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function monthLabel(key: string): string {
  if (key === '未知日期') return key
  const [year, month] = key.split('-')
  return `${year}年${Number(month)}月`
}

export function buildPreview(
  source: OrganizationSource,
  folder: string,
  mode: OrganizationMode = 'type',
): OrganizationPreview {
  const root = normalized(folder)
  if (!existsSync(root)) throw new Error('找不到要整理的文件夹')
  const { files, skipped } = scanFolder(root)
  const targetRoot = join(root, ROOT_FOLDER)

  if (mode === 'photos') {
    const images = files.filter(isImage)
    const duplicates = duplicatePaths(images)
    const duplicatesToMove = images.filter((file) => duplicates.has(file.path))
    const groups: OrganizationGroup[] = duplicatesToMove.length
      ? [
          {
            key: 'duplicate-photo',
            label: DUPLICATE_PHOTO_FOLDER,
            folder: join(targetRoot, DUPLICATE_PHOTO_FOLDER),
            count: duplicatesToMove.length,
            size: duplicatesToMove.reduce((total, file) => total + file.size, 0),
            examples: duplicatesToMove.slice(0, 4).map((file) => file.name),
          },
        ]
      : []
    return {
      source,
      mode,
      folder: root,
      targetRoot: join(targetRoot, DUPLICATE_PHOTO_FOLDER),
      scannedFiles: files.length,
      totalFiles: duplicatesToMove.length,
      totalSize: duplicatesToMove.reduce((total, file) => total + file.size, 0),
      groups,
      skipped: skipped + (files.length - images.length),
      canUndo: false,
    }
  }

  if (mode === 'date') {
    const dateRoot = join(targetRoot, DATE_FOLDER)
    const groups = new Map<string, ScannedFile[]>()
    for (const file of files) {
      const key = monthKey(file.modifiedAt)
      const group = groups.get(key) ?? []
      group.push(file)
      groups.set(key, group)
    }
    const resultGroups: OrganizationGroup[] = [...groups.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([key, group]) => ({
        key: `date-${key}`,
        label: monthLabel(key),
        folder: join(dateRoot, key),
        count: group.length,
        size: group.reduce((total, file) => total + file.size, 0),
        examples: group.slice(0, 4).map((file) => file.name),
      }))
    return {
      source,
      mode,
      folder: root,
      targetRoot: dateRoot,
      scannedFiles: files.length,
      totalFiles: files.length,
      totalSize: files.reduce((total, file) => total + file.size, 0),
      groups: resultGroups,
      skipped,
      canUndo: false,
    }
  }

  const duplicates = duplicatePaths(files)
  const categoryGroups: OrganizationGroup[] = []
  for (const category of CATEGORIES) {
    const matched = files.filter(
      (file) => file.category.key === category.key && !duplicates.has(file.path),
    )
    if (matched.length === 0) continue
    categoryGroups.push({
      key: category.key,
      label: category.label,
      folder: join(targetRoot, category.folder),
      count: matched.length,
      size: matched.reduce((total, file) => total + file.size, 0),
      examples: matched.slice(0, 4).map((file) => file.name),
    })
  }
  const duplicateFiles = files.filter((file) => duplicates.has(file.path))
  if (duplicateFiles.length > 0) {
    categoryGroups.push({
      key: 'duplicate',
      label: DUPLICATE_FOLDER,
      folder: join(targetRoot, DUPLICATE_FOLDER),
      count: duplicateFiles.length,
      size: duplicateFiles.reduce((total, file) => total + file.size, 0),
      examples: duplicateFiles.slice(0, 4).map((file) => file.name),
    })
  }
  return {
    source,
    mode,
    folder: root,
    targetRoot,
    scannedFiles: files.length,
    totalFiles: files.length,
    totalSize: files.reduce((total, file) => total + file.size, 0),
    groups: categoryGroups,
    skipped,
    canUndo: false,
  }
}

function uniqueTarget(folder: string, name: string): string {
  const direct = join(folder, name)
  if (!existsSync(direct)) return direct
  const ext = extname(name)
  const base = ext ? basename(name, ext) : name
  for (let index = 2; index < 1000; index += 1) {
    const candidate = join(folder, `${base} (${index})${ext}`)
    if (!existsSync(candidate)) return candidate
  }
  throw new Error(`同名文件太多：${name}`)
}

function writeManifest(path: string, manifest: Manifest): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(manifest, null, 2), 'utf8')
}

function readManifest(path: string): Manifest {
  if (!existsSync(path)) throw new Error('没有可撤销的整理记录')
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as Manifest
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.moves)) {
      throw new Error('invalid manifest')
    }
    return parsed
  } catch {
    throw new Error('整理记录损坏，无法撤销')
  }
}

function resultRoot(root: string, mode: OrganizationMode): string {
  if (mode === 'photos') return join(root, ROOT_FOLDER, DUPLICATE_PHOTO_FOLDER)
  if (mode === 'date') return join(root, ROOT_FOLDER, DATE_FOLDER)
  return join(root, ROOT_FOLDER)
}

function planMoves(root: string, files: ScannedFile[], mode: OrganizationMode): PlannedMove[] {
  if (mode === 'photos') {
    const images = files.filter(isImage)
    const duplicates = duplicatePaths(images)
    return images
      .filter((file) => duplicates.has(file.path))
      .map((file) => ({ file, folder: join(root, ROOT_FOLDER, DUPLICATE_PHOTO_FOLDER) }))
  }
  if (mode === 'date') {
    return files.map((file) => ({
      file,
      folder: join(root, ROOT_FOLDER, DATE_FOLDER, monthKey(file.modifiedAt)),
    }))
  }
  const duplicates = duplicatePaths(files)
  return files.map((file) => ({
    file,
    folder: join(
      root,
      ROOT_FOLDER,
      duplicates.has(file.path) ? DUPLICATE_FOLDER : file.category.folder,
    ),
  }))
}

export function applyOrganization(
  source: OrganizationSource,
  folder: string,
  manifestPath: string,
  mode: OrganizationMode = 'type',
): OrganizationResult {
  const root = normalized(folder)
  const { files } = scanFolder(root)
  const moves = planMoves(root, files, mode)
  const targetRoot = resultRoot(root, mode)
  if (moves.length === 0) {
    return {
      ok: true,
      moved: 0,
      failed: 0,
      targetRoot,
      message:
        mode === 'photos'
          ? '没有发现重复照片。'
          : mode === 'date'
            ? '没有需要按日期归档的文件。'
            : '没有需要整理的文件。',
      errors: [],
    }
  }

  const completed: Manifest['moves'] = []
  const errors: string[] = []
  for (const move of moves) {
    try {
      mkdirSync(move.folder, { recursive: true })
      const destination = uniqueTarget(move.folder, move.file.name)
      renameSync(move.file.path, destination)
      completed.push({ from: move.file.path, to: destination })
    } catch (error) {
      errors.push(`${move.file.name}：${error instanceof Error ? error.message : '移动失败'}`)
    }
  }

  if (completed.length > 0) {
    writeManifest(manifestPath, {
      version: 1,
      source,
      mode,
      folder: root,
      targetRoot,
      createdAt: new Date().toISOString(),
      moves: completed,
    })
  }

  const verb = mode === 'photos' ? '清理' : mode === 'date' ? '按日期归档' : '整理'
  const unit = mode === 'photos' ? '个重复照片' : '个文件'
  return {
    ok: errors.length === 0,
    moved: completed.length,
    failed: errors.length,
    targetRoot,
    message:
      errors.length === 0
        ? `已${verb} ${completed.length} ${unit}。`
        : `已${verb} ${completed.length} ${unit}，${errors.length} 个失败。`,
    errors,
  }
}

export function undoOrganization(manifestPath: string): OrganizationResult {
  const manifest = readManifest(manifestPath)
  const folder = normalized(manifest.folder ?? manifest.desktop ?? '')
  if (!folder) throw new Error('整理记录缺少来源文件夹')
  let restored = 0
  const errors: string[] = []

  for (const move of [...manifest.moves].reverse()) {
    if (!isUnder(folder, move.from) || !isUnder(folder, move.to)) {
      errors.push(`${basename(move.from)}：整理记录路径无效`)
      continue
    }
    if (!existsSync(move.to)) {
      errors.push(`${basename(move.from)}：原文件已不存在`)
      continue
    }
    if (existsSync(move.from)) {
      errors.push(`${basename(move.from)}：原文件夹已有同名文件，未覆盖`)
      continue
    }
    try {
      mkdirSync(dirname(move.from), { recursive: true })
      renameSync(move.to, move.from)
      restored += 1
    } catch (error) {
      errors.push(`${basename(move.from)}：${error instanceof Error ? error.message : '恢复失败'}`)
    }
  }

  if (restored > 0 && errors.length === 0) unlinkSync(manifestPath)

  return {
    ok: errors.length === 0,
    moved: restored,
    failed: errors.length,
    targetRoot: manifest.targetRoot,
    message:
      errors.length === 0
        ? `已撤销整理，恢复 ${restored} 个文件。`
        : `已恢复 ${restored} 个文件，${errors.length} 个未恢复。`,
    errors,
  }
}
