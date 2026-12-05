import { app, shell } from 'electron'
import { spawn } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import type {
  ComicProjectInfo,
  ComicProjectSummary,
  ComicSuggestion,
  ComicStageInfo,
  CreateComicProjectInput,
} from '../../shared/types'
import { addAuditLog, getSetting, setSetting } from '../database'
import { completeChat, isLocalEndpoint } from './modelClient'
import { getModelConfig } from './settingsService'

const LEGACY_ROOT = 'D:\\AI-OS\\AI漫剧项目'
const TEMPLATE_ID = '青岚一剑入梦'
const ACTIVE_KEY = 'comic_project'
const ROOT_KEY = 'comic_root'
const STAGE_ORDER = [
  'script',
  'storyboard',
  'characters',
  'scenes',
  'prepare',
  'frames',
  'voice',
  'music',
  'clips',
  'assembly',
  'qc',
  'done',
]
const RUNNABLE_STAGES = new Set([
  'script',
  'storyboard',
  'characters',
  'scenes',
  'frames',
  'voice',
  'music',
  'clips',
  'assembly',
  'qc',
  'all',
])

let running = false
let runError = ''

function projectRoot(): string {
  const override = process.env.AGENT_OS_COMIC_ROOT?.trim()
  if (override) return resolve(override)
  const configured = getSetting(ROOT_KEY).trim()
  if (configured) return resolve(configured)
  if (existsSync(LEGACY_ROOT)) {
    setSetting(ROOT_KEY, LEGACY_ROOT)
    return LEGACY_ROOT
  }
  const fallback = join(app.getPath('documents'), 'Agent OS', 'AI漫剧项目')
  mkdirSync(fallback, { recursive: true })
  return fallback
}

export function getComicRoot(): string {
  return projectRoot()
}

export function setComicRoot(path: string): string {
  const root = resolve(String(path ?? '').trim())
  if (!root) throw new Error('项目路径不能为空')
  mkdirSync(root, { recursive: true })
  setSetting(ROOT_KEY, root)
  addAuditLog({
    actor: 'user',
    action: 'comic.root',
    target: root,
    approval: 'user',
    result: 'ok',
  })
  return root
}

function activeProjectId(): string {
  return getSetting(ACTIVE_KEY) || TEMPLATE_ID
}

function safeId(value: string): string {
  return value.replace(/[\\/:*?"<>|]/g, '-').trim() || TEMPLATE_ID
}

function projectDir(id = activeProjectId()): string {
  return join(projectRoot(), safeId(id))
}

function readJson(path: string): Record<string, unknown> {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>
  } catch {
    return {}
  }
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, JSON.stringify(value, null, 2), 'utf8')
}

function outputPath(project: string): string {
  const data = readJson(join(project, 'project.json'))
  const name = String(data.outputName || '漫剧-16x9.mp4')
  return join(project, 'output', name)
}

function stageList(state: Record<string, unknown>): ComicStageInfo[] {
  const stages = (state.stages ?? {}) as Record<
    string,
    { status?: string; detail?: string; updatedAt?: string }
  >
  return Object.entries(stages)
    .map(([name, value]) => ({
      name,
      status: String(value.status ?? ''),
      detail: String(value.detail ?? ''),
      updatedAt: String(value.updatedAt ?? ''),
    }))
    .sort((a, b) => {
      const ai = STAGE_ORDER.indexOf(a.name)
      const bi = STAGE_ORDER.indexOf(b.name)
      return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi)
    })
}

function projectInfo(project: string): ComicProjectInfo {
  const projectData = readJson(join(project, 'project.json'))
  const state = readJson(join(project, 'state.json'))
  const qc = readJson(join(project, 'qc.json'))
  const output = outputPath(project)
  const outputExists = existsSync(output)
  const format = (qc.format ?? {}) as { duration?: string }
  const failed = stageList(state).find((stage) => stage.status === 'failed')
  return {
    title: String(projectData.title || 'AI 漫剧'),
    projectDir: project,
    outputPath: output,
    outputExists,
    outputSize: outputExists ? statSync(output).size : 0,
    durationSeconds: Number(format.duration ?? 0),
    ratio: String(projectData.ratio || '16:9'),
    running,
    qcOk: qc.ok === true,
    updatedAt: String(state.updatedAt || ''),
    stages: stageList(state),
    error: runError || (failed ? failed.detail : ''),
  }
}

export function getComicProjectInfo(): ComicProjectInfo {
  return projectInfo(projectDir())
}

export function listComicProjects(): ComicProjectSummary[] {
  const root = projectRoot()
  if (!existsSync(root)) return []
  const projects: ComicProjectSummary[] = []
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const dir = join(root, entry.name)
    if (!existsSync(join(dir, 'project.json'))) continue
    const info = projectInfo(dir)
    projects.push({
      id: entry.name,
      title: info.title,
      projectDir: dir,
      outputExists: info.outputExists,
      qcOk: info.qcOk,
      updatedAt: info.updatedAt || statSync(join(dir, 'project.json')).mtime.toISOString(),
    })
  }
  return projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function activateComicProject(id: string): ComicProjectInfo {
  const project = projectDir(id)
  if (!existsSync(join(project, 'project.json'))) throw new Error('漫剧项目不存在')
  setSetting(ACTIVE_KEY, safeId(id))
  runError = ''
  return projectInfo(project)
}

function splitTitle(input: CreateComicProjectInput): { main: string; sub: string } {
  const main = String(input.titleMain || '').trim()
  const sub = String(input.titleSub || '').trim()
  if (main && sub) return { main, sub }
  const parts = String(input.title || '').split(/[·|｜]/).map((part) => part.trim())
  return {
    main: main || parts[0] || '无名',
    sub: sub || parts.slice(1).join(' ') || '第一话',
  }
}

function buildScript(title: string, shots: CreateComicProjectInput['shots']): string {
  const lines = [`# ${title}`, '']
  shots.forEach((shot, index) => {
    lines.push(`## 第 ${index + 1} 镜`, '', shot.line, '')
  })
  return lines.join('\n')
}

function buildRunBat(): string {
  return [
    '@echo off',
    'chcp 65001 >nul',
    'cd /d "%~dp0"',
    'python "_engine\\make_comic_sample.py" "%~dp0" all',
    'echo.',
    'echo 完成。按任意键关闭。',
    'pause >nul',
    '',
  ].join('\r\n')
}

function extractComicJson(text: string): Record<string, unknown> {
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('模型没有返回 JSON 设定')
  return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>
}

export async function suggestComic(titleArg: string): Promise<ComicSuggestion> {
  const title = String(titleArg || '').trim()
  if (title.length < 2) throw new Error('请先填写片名')
  const config = getModelConfig()
  const canUseModel = Boolean(config.apiKey) || isLocalEndpoint(config.baseUrl)
  if (!canUseModel) throw new Error('请先在模型中心配置本地或云端模型')
  const prompt = [
    '你是国风短剧策划。只输出严格 JSON，不要 Markdown，不要解释。',
    '根据片名生成一套可直接制作的短剧设定。',
    '格式：{"heroName":"主角名","heroSetting":"20-40字的外形/性格/道具设定","style":"光线、色彩、画面风格","scene":"地点、天气、环境细节","script":"远景|一句画面旁白\n人物|主角动作或台词\n剑光|冲突动作\n高潮|转折或情绪高点\n片名|片名"}.',
    'script 必须 5 到 7 行，每行以 远景| 人物| 剑光| 高潮| 片名| 开头，最后一行必须是 片名|。',
    `片名：${title}`,
  ].join('\n')
  const content = await completeChat(
    config,
    [{ role: 'user', content: prompt }],
    Math.max(config.maxTokens, 1200),
    120000,
  )
  const data = extractComicJson(content)
  const script = String(data.script || '').trim()
  const lines = script.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  if (lines.length < 3) throw new Error('模型生成的分镜少于 3 行')
  if (!lines[lines.length - 1].includes('|')) lines.push(`片名|${title}`)
  return {
    heroName: String(data.heroName || '主角').trim(),
    heroSetting: String(data.heroSetting || '气质沉静，随身带着一件关键道具').trim(),
    style: String(data.style || '国风电影感，冷色光影，克制而清晰').trim(),
    scene: String(data.scene || '夜色中的旧城，风起，远处有灯火').trim(),
    script: lines.slice(0, 8).join('\n'),
  }
}

export function createComicProject(input: CreateComicProjectInput): ComicProjectInfo {
  const title = String(input.title || '').trim()
  const shots = (input.shots || [])
    .map((shot) => ({
      kind: shot.kind,
      line: String(shot.line || '').trim(),
      voice: String(shot.voice || shot.line || '').replace(/\n/g, ' ').trim(),
    }))
    .filter((shot) => shot.line && ['wide', 'figure', 'sword', 'slash', 'title'].includes(shot.kind))
  if (!title) throw new Error('请填写片名')
  if (shots.length < 2) throw new Error('至少需要 2 个镜头')
  if (shots.length > 16) throw new Error('镜头不能超过 16 个')
  const root = projectRoot()
  const bundledEngine = join(app.getAppPath(), 'assets', 'comic-engine', 'make_comic_sample.py')
  const legacyEngine = join(LEGACY_ROOT, TEMPLATE_ID, '_engine', 'make_comic_sample.py')
  const engineSource = existsSync(bundledEngine) ? bundledEngine : legacyEngine
  if (!existsSync(engineSource)) throw new Error('找不到漫剧引擎模板')
  const id = `custom-${Date.now()}`
  const dir = join(root, id)
  mkdirSync(join(dir, '_engine'), { recursive: true })
  writeFileSync(join(dir, '_engine', 'make_comic_sample.py'), readFileSync(engineSource, 'utf8'), 'utf8')
  const names = splitTitle(input)
  const outputName = `${safeId(names.main + names.sub)}-16x9.mp4`
  const projectData = {
    title,
    titleMain: names.main,
    titleSub: names.sub,
    ratio: '16:9',
    width: 1920,
    height: 1080,
    fps: 30,
    outputName,
    style: {
      genre: String(input.style || '国风武侠'),
      palette: ['墨青', '霜白', '浅玉', '暗金'],
      keywords: [String(input.scene || '东方武侠'), '电影光影'],
    },
    characters: [
      {
        id: 'hero',
        name: String(input.heroName || '主角'),
        setting: String(input.heroSetting || ''),
      },
    ],
    shots: shots.map((shot, index) => ({
      id: `shot-${String(index + 1).padStart(2, '0')}`,
      kind: shot.kind,
      seconds: shot.kind === 'title' ? 4 : 5.5,
      motion: shot.kind === 'sword' ? 'out' : 'in',
      line: shot.line,
      voice: shot.voice,
      prompt: `${input.scene || '东方武侠'}，${shot.line.replace(/\n/g, ' ')}`,
    })),
  }
  writeJson(join(dir, 'project.json'), projectData)
  writeJson(join(dir, 'characters.json'), {
    hero: {
      id: 'hero',
      name: String(input.heroName || '主角'),
      setting: String(input.heroSetting || ''),
      note: '后续剧集复用本设定',
    },
  })
  writeFileSync(join(dir, 'script.md'), buildScript(title, shots), 'utf8')
  writeFileSync(
    join(dir, '说明.txt'),
    '修改 project.json、characters.json 或 script.md 后，点击“全部重新生成”。\n',
    'utf8',
  )
  writeFileSync(join(dir, '运行.bat'), buildRunBat(), 'utf8')
  setSetting(ACTIVE_KEY, id)
  addAuditLog({
    actor: 'user',
    action: 'comic.create',
    target: dir,
    params: title,
    approval: 'user',
    result: 'ok',
  })
  runError = ''
  return projectInfo(dir)
}

export function runComicWorkflow(stage = 'all'): Promise<ComicProjectInfo> {
  if (running) throw new Error('漫剧正在生成中，请等当前任务完成')
  if (!RUNNABLE_STAGES.has(stage)) throw new Error(`不支持漫剧阶段：${stage}`)
  const project = projectDir()
  const engine = join(project, '_engine', 'make_comic_sample.py')
  if (!existsSync(engine)) throw new Error('找不到漫剧引擎脚本')
  running = true
  runError = ''
  addAuditLog({
    actor: 'user',
    action: 'comic.run',
    target: project,
    params: `${engine} ${stage}`,
    approval: 'user',
    result: 'started',
  })
  return new Promise((resolve, reject) => {
    const python = process.env.AGENT_OS_PYTHON?.trim() || 'python'
    const child = spawn(python, [engine, project, stage], {
      cwd: project,
      windowsHide: true,
    })
    let stderr = ''
    child.stdout.resume()
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = `${stderr}${chunk.toString('utf8')}`.slice(-4000)
    })
    const timer = setTimeout(
      () => {
        runError = '生成超时（超过 10 分钟）'
        child.kill()
      },
      10 * 60 * 1000,
    )
    child.on('error', (error) => {
      clearTimeout(timer)
      running = false
      runError = error.message
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      running = false
      if (code === 0) {
        addAuditLog({
          actor: 'system',
          action: 'comic.run',
          target: project,
          result: 'ok',
        })
        resolve(projectInfo(project))
      } else {
        runError = stderr.trim() || `生成失败，退出码 ${code}`
        addAuditLog({
          actor: 'system',
          action: 'comic.run',
          target: project,
          result: `failed: ${code}`,
        })
        reject(new Error(runError))
      }
    })
  })
}

export async function openComicProject(): Promise<void> {
  const error = await shell.openPath(projectDir())
  if (error) throw new Error(error)
}

export async function openComicOutput(): Promise<void> {
  const output = outputPath(projectDir())
  if (!existsSync(output)) throw new Error('还没有生成成片')
  const error = await shell.openPath(output)
  if (error) throw new Error(error)
}

export function revealComicOutput(): void {
  const output = outputPath(projectDir())
  if (!existsSync(output)) throw new Error('还没有生成成片')
  shell.showItemInFolder(output)
}
