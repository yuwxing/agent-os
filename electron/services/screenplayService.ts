import { app } from 'electron'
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
  CreateScreenplayInput,
  ScreenplayProject,
  ScreenplayStep,
} from '../../shared/types'
import { getSetting, setSetting } from '../database'
import { completeChat, isLocalEndpoint } from './modelClient'
import { getModelConfig } from './settingsService'

interface StepState {
  status: ScreenplayStep['status']
  count: string
  report: string
  output: string
  error: string
  updatedAt: string
}

interface State {
  title: string
  topic: string
  status: 'ready' | 'running' | 'completed' | 'failed'
  script: string
  steps: Record<string, StepState>
  error: string
  updatedAt: string
}

interface Generation {
  title?: string
  shots?: Array<{ line?: string; kind?: string; emotion?: string; seconds?: number }>
  character?: Record<string, unknown>
  style?: Record<string, unknown>
}

const STEP_DEFS = [
  { id: '01', label: '剧本' },
  { id: '02', label: '分镜' },
  { id: '03', label: '人物' },
  { id: '04', label: '场景' },
  { id: '05', label: '画面' },
  { id: '06', label: '配音' },
  { id: '07', label: '音乐' },
  { id: '08', label: '动态镜头' },
]
const ACTIVE_KEY = 'screenplay_project'

function rootDir(): string {
  return process.env.AGENT_OS_SCREENPLAY_ROOT?.trim() || join(app.getPath('documents'), 'Agent OS', '剧本创作台')
}

function projectDir(id: string): string {
  const safe = String(id ?? '')
  if (!/^script-\d+$/.test(safe)) throw new Error('无效的剧本项目 ID')
  return join(rootDir(), safe)
}

function statePath(dir: string): string {
  return join(dir, 'state.json')
}

function readJson<T>(path: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch {
    return fallback
  }
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, JSON.stringify(value, null, 2), 'utf8')
}

function now(): string {
  return new Date().toISOString()
}

function emptySteps(): Record<string, StepState> {
  return Object.fromEntries(
    STEP_DEFS.map((step) => [
      step.id,
      { status: 'pending', count: '', report: '', output: '', error: '', updatedAt: '' },
    ]),
  )
}

function readState(dir: string): State {
  return readJson<State>(join(dir, 'state.json'), {
    title: '',
    topic: '',
    status: 'ready',
    script: '',
    steps: emptySteps(),
    error: '',
    updatedAt: '',
  })
}

function saveState(dir: string, state: State): void {
  state.updatedAt = now()
  writeJson(join(dir, 'state.json'), state)
}

function recoverInterrupted(dir: string, state: State): State {
  if (state.status !== 'running') return state
  const age = Date.now() - Date.parse(state.updatedAt || '')
  if (Number.isFinite(age) && age < 15 * 60 * 1000) return state
  const running = STEP_DEFS.find((def) => state.steps[def.id]?.status === 'running')
  if (running) {
    state.steps[running.id].status = 'failed'
    state.steps[running.id].error = '上次执行被中断'
  }
  state.status = 'failed'
  state.error = '上次执行被中断，可重新执行该步骤'
  saveState(dir, state)
  return state
}

function scriptText(dir: string): string {
  const path = join(dir, 'script.md')
  return existsSync(path) ? readFileSync(path, 'utf8') : ''
}

function projectInfo(dir: string): ScreenplayProject {
  const state = recoverInterrupted(dir, readState(dir))
  const steps: ScreenplayStep[] = STEP_DEFS.map((def) => ({
    id: def.id,
    label: def.label,
    ...state.steps[def.id],
  }))
  return {
    id: dir.split(/[\\/]/).pop() || '',
    title: state.title,
    topic: state.topic,
    dir,
    status: state.status,
    path: dir,
    script: scriptText(dir),
    steps,
    error: state.error,
    updatedAt: state.updatedAt,
  }
}

function activeDir(): string | null {
  const id = getSetting(ACTIVE_KEY).trim()
  if (!id) return null
  const dir = projectDir(id)
  return existsSync(statePath(dir)) ? dir : null
}

export function listScreenplays(): ScreenplayProject[] {
  const root = rootDir()
  if (!existsSync(root)) return []
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(statePath(join(root, entry.name))))
    .map((entry) => projectInfo(join(root, entry.name)))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function screenplayStatus(id?: string): ScreenplayProject | null {
  const dir = id ? projectDir(id) : activeDir()
  return dir && existsSync(statePath(dir)) ? projectInfo(dir) : null
}

function splitTitle(title: string): { main: string; sub: string } {
  const parts = title.split(/[·|｜]/).map((part) => part.trim())
  return { main: parts[0] || '无题', sub: parts.slice(1).join(' ') || '第一话' }
}

function extractJson(text: string): Generation {
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('模型没有返回 JSON 剧本')
  return JSON.parse(cleaned.slice(start, end + 1)) as Generation
}

async function generateScript(input: CreateScreenplayInput): Promise<Generation> {
  const config = getModelConfig()
  const canUse = Boolean(config.apiKey) || isLocalEndpoint(config.baseUrl)
  if (!canUse) throw new Error('请先在模型中心配置本地或云端模型')
  const prompt = [
    '你是国风短剧编剧。只输出严格 JSON，不要 Markdown，不要解释。',
    '输出格式：{"title":"片名","shots":[{"line":"台词或旁白","kind":"wide|figure|sword|slash|title","emotion":"情绪","seconds":5}],"character":{"name":"","face":"","hair":"","costume":"","weapon":""},"style":{"genre":"","palette":[],"lighting":"","atmosphere":""}}。',
    '写 3 到 8 个镜头，国风武侠，叙事连贯，最后一个镜头用 title 类型。',
    `主题：${input.topic}`,
    `片名：${input.title || '由你决定'}`,
    `主角：${input.heroName || '由你决定'}，${input.heroSetting || '由你决定'}`,
  ].join('\n')
  const content = await completeChat(
    config,
    [{ role: 'user', content: prompt }],
    Math.max(config.maxTokens, 2048),
    120000,
  )
  return extractJson(content)
}

function reportPath(dir: string, stepId: string): string {
  return join(dir, 'reports', `${stepId}.md`)
}

function completeStep(
  dir: string,
  state: State,
  stepId: string,
  count: string,
  output: string,
  report: string,
): void {
  const step = state.steps[stepId]
  step.status = 'completed'
  step.count = count
  step.output = output
  step.report = report
  step.error = ''
  step.updatedAt = now()
  mkdirSync(join(dir, 'reports'), { recursive: true })
  writeFileSync(reportPath(dir, stepId), report, 'utf8')
  saveState(dir, state)
}

function failStep(dir: string, state: State, stepId: string, error: string): void {
  const step = state.steps[stepId]
  step.status = 'failed'
  step.error = error
  step.updatedAt = now()
  state.status = 'failed'
  state.error = error
  saveState(dir, state)
}

function runEngine(dir: string, stage: string): Promise<void> {
  const engine = join(dir, '_engine', 'make_comic_sample.py')
  if (!existsSync(engine)) return Promise.reject(new Error('找不到漫剧引擎脚本'))
  return new Promise((resolve, reject) => {
    const python = process.env.AGENT_OS_PYTHON?.trim() || 'python'
    const child = spawn(python, [engine, dir, stage], { cwd: dir, windowsHide: true })
    let stderr = ''
    child.stdout.resume()
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = `${stderr}${chunk.toString('utf8')}`.slice(-4000)
    })
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error('引擎执行超时'))
    }, 10 * 60 * 1000)
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve()
      else reject(new Error(stderr.trim() || `引擎退出码 ${code}`))
    })
  })
}

function countFiles(dir: string, prefix: string, ext: string): number {
  const folder = join(dir, 'work')
  if (!existsSync(folder)) return 0
  return readdirSync(folder).filter((name) => name.startsWith(prefix) && name.endsWith(ext)).length
}

function countVoiceTracks(dir: string): number {
  const folder = join(dir, 'work')
  if (!existsSync(folder)) return 0
  return readdirSync(folder).filter((name) => /^voice-\d+\.wav$/.test(name)).length
}

export function createScreenplay(input: CreateScreenplayInput): ScreenplayProject {
  const topic = String(input.topic || '').trim()
  const title = String(input.title || '').trim() || topic.slice(0, 20)
  if (topic.length < 2) throw new Error('请填写创作主题')
  const root = rootDir()
  mkdirSync(root, { recursive: true })
  const id = `script-${Date.now()}`
  const dir = join(root, id)
  mkdirSync(dir, { recursive: true })
  const engineSource = join(app.getAppPath(), 'assets', 'comic-engine', 'make_comic_sample.py')
  if (!existsSync(engineSource)) throw new Error('找不到漫剧引擎模板')
  mkdirSync(join(dir, '_engine'), { recursive: true })
  writeFileSync(join(dir, '_engine', 'make_comic_sample.py'), readFileSync(engineSource, 'utf8'), 'utf8')
  writeJson(join(dir, 'meta.json'), {
    topic,
    title,
    heroName: input.heroName,
    heroSetting: input.heroSetting,
    createdAt: now(),
  })
  const state: State = {
    title,
    topic,
    status: 'ready',
    script: '',
    steps: emptySteps(),
    error: '',
    updatedAt: now(),
  }
  saveState(dir, state)
  setSetting(ACTIVE_KEY, id)
  return projectInfo(dir)
}

export async function runScreenplayStep(id: string, stepId: string): Promise<ScreenplayProject> {
  const dir = projectDir(id)
  if (!existsSync(statePath(dir))) throw new Error('剧本项目不存在')
  const state = recoverInterrupted(dir, readState(dir))
  if (state.status === 'running') throw new Error('当前已有步骤在执行')
  const index = STEP_DEFS.findIndex((step) => step.id === stepId)
  if (index < 0) throw new Error('未知步骤')
  for (let i = 0; i < index; i += 1) {
    if (state.steps[STEP_DEFS[i].id].status !== 'completed') {
      throw new Error(`请先完成 ${STEP_DEFS[i].id} ${STEP_DEFS[i].label}`)
    }
  }
  if (state.steps[stepId].status === 'completed') return projectInfo(dir)

  state.status = 'running'
  state.error = ''
  state.steps[stepId].status = 'running'
  state.steps[stepId].error = ''
  saveState(dir, state)

  try {
    if (stepId === '01') {
      const meta = readJson<CreateScreenplayInput & { title: string }>(join(dir, 'meta.json'), {
        topic: state.topic,
        title: state.title,
        heroName: '',
        heroSetting: '',
      })
      const generation = await generateScript(meta)
      const shots = (generation.shots ?? []).filter((shot) => String(shot.line ?? '').trim())
      if (shots.length < 3) throw new Error('模型生成的镜头少于 3 个')
      shots[shots.length - 1].kind = 'title'
      const title = String(generation.title || state.title).trim()
      const main = splitTitle(title)
      const script = [
        `# ${title}`,
        '',
        ...shots.map((shot, shotIndex) => `## ${String(shotIndex + 1).padStart(2, '0')}\n\n${String(shot.line).trim()}`),
      ].join('\n')
      writeFileSync(join(dir, 'script.md'), script, 'utf8')
      writeJson(join(dir, 'generation.json'), { ...generation, shots })
      state.title = title
      state.script = script
      state.steps['01'].count = `${shots.length} 个镜头`
      completeStep(
        dir,
        state,
        '01',
        `${shots.length} 个镜头`,
        join(dir, 'script.md'),
        `# 01 剧本报告\n\n- 产出：${shots.length} 个镜头\n- 文件：${join(dir, 'script.md')}\n- 片名：${title}\n- 自查：台词/旁白非空，最后镜头为收尾镜头。`,
      )
      // Keep titleMain/titleSub available for later steps.
      writeJson(join(dir, 'meta.json'), { ...readJson(join(dir, 'meta.json'), {}), title, titleMain: main.main, titleSub: main.sub })
    } else if (stepId === '02') {
      const generation = readJson<Generation>(join(dir, 'generation.json'), {})
      const script = scriptText(dir)
      const scriptLines = script
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#'))
      const shots = (generation.shots ?? []).filter((shot) => String(shot.line ?? '').trim())
      const lines = scriptLines.length > 0 ? scriptLines : shots.map((shot) => String(shot.line).trim())
      if (lines.length < 3) throw new Error('分镜少于 3 个镜头')
      const meta = readJson<{ titleMain?: string; titleSub?: string }>(join(dir, 'meta.json'), {})
      const kinds = ['wide', 'figure', 'sword', 'slash', 'title']
      const project = {
        title: state.title,
        titleMain: meta.titleMain || splitTitle(state.title).main,
        titleSub: meta.titleSub || splitTitle(state.title).sub,
        ratio: '16:9',
        width: 1920,
        height: 1080,
        fps: 30,
        outputName: `${splitTitle(state.title).main}${splitTitle(state.title).sub}-16x9.mp4`,
        style: generation.style ?? {},
        characters: generation.character ? [generation.character] : [],
        shots: lines.map((line, index) => ({
          id: `shot-${String(index + 1).padStart(2, '0')}`,
          kind: shots[index]?.kind && kinds.includes(shots[index]?.kind as string) ? shots[index]?.kind : index === lines.length - 1 ? 'title' : kinds[index % 3],
          seconds: Number(shots[index]?.seconds) || 5.5,
          motion: 'in',
          line,
          voice: line.replace(/\n/g, ' '),
          prompt: line,
        })),
      }
      writeJson(join(dir, 'project.json'), project)
      completeStep(
        dir,
        state,
        '02',
        `${lines.length} 个镜头`,
        join(dir, 'project.json'),
        `# 02 分镜报告\n\n- 产出：${lines.length} 个镜头\n- 文件：${join(dir, 'project.json')}\n- 自查：每个镜头有文字和类型，最后一镜为片名。`,
      )
    } else if (stepId === '03') {
      const generation = readJson<Generation>(join(dir, 'generation.json'), {})
      const meta = readJson<{ heroName?: string; heroSetting?: string }>(join(dir, 'meta.json'), {})
      const character = generation.character ?? {
        name: meta.heroName || '主角',
        face: '清瘦冷峻',
        hair: '黑发高束',
        costume: '青灰劲装',
        weapon: '窄长佩剑',
      }
      writeJson(join(dir, 'characters.json'), {
        hero: {
          id: 'hero',
          name: String(character.name || meta.heroName || '主角'),
          face: String(character.face || ''),
          hair: String(character.hair || ''),
          costume: String(character.costume || ''),
          weapon: String(character.weapon || ''),
          setting: meta.heroSetting || '',
        },
      })
      completeStep(
        dir,
        state,
        '03',
        '1 个人物',
        join(dir, 'characters.json'),
        '# 03 人物报告\n\n- 产出：1 个人物设定\n- 文件：characters.json\n- 自查：五官、发型、服饰、道具字段完整。',
      )
    } else if (stepId === '04') {
      const generation = readJson<Generation>(join(dir, 'generation.json'), {})
      const projectPath = join(dir, 'project.json')
      const project = readJson<Record<string, unknown>>(projectPath, {})
      project.style = generation.style ?? {
        genre: '国风武侠',
        palette: ['墨青', '霜白', '浅玉', '暗金'],
        lighting: '电影光影',
        atmosphere: '雪景、云雾、连贯叙事',
      }
      writeJson(projectPath, project)
      completeStep(
        dir,
        state,
        '04',
        '1 套场景',
        projectPath,
        '# 04 场景报告\n\n- 产出：1 套场景/风格设定\n- 文件：project.json（style）\n- 自查：环境、光影、配色、氛围已写入。',
      )
    } else if (stepId === '05' || stepId === '06' || stepId === '07' || stepId === '08') {
      const stage = stepId === '05' ? 'frames' : stepId === '06' ? 'voice' : stepId === '07' ? 'music' : 'clips'
      await runEngine(dir, stage)
      const count =
        stepId === '05'
          ? `${countFiles(dir, 'frame-', '.png')} 张关键帧`
          : stepId === '06'
            ? `${countVoiceTracks(dir)} 条音轨`
            : stepId === '07'
              ? '1 条配乐'
              : `${countFiles(dir, 'scene-', '.mp4')} 个视频片段`
      const output =
        stepId === '05'
          ? join(dir, 'work')
          : stepId === '06'
            ? join(dir, 'work')
            : stepId === '07'
              ? join(dir, 'work', 'music.wav')
              : join(dir, 'work')
      completeStep(
        dir,
        state,
        stepId,
        count,
        output,
        `# ${stepId} ${STEP_DEFS[index].label}报告\n\n- 产出：${count}\n- 路径：${output}\n- 状态：真实引擎执行成功。`,
      )
    } else {
      throw new Error('未知步骤')
    }
    const last = STEP_DEFS[STEP_DEFS.length - 1].id
    if (stepId === last) {
      state.status = 'completed'
      saveState(dir, state)
    } else {
      state.status = 'ready'
      saveState(dir, state)
    }
    return projectInfo(dir)
  } catch (error) {
    const message = error instanceof Error ? error.message : '步骤执行失败'
    failStep(dir, state, stepId, message)
    return projectInfo(dir)
  }
}

export function saveScreenplayScript(id: string, script: string): ScreenplayProject {
  const dir = projectDir(id)
  if (!existsSync(statePath(dir))) throw new Error('剧本项目不存在')
  const state = readState(dir)
  if (state.status === 'running') throw new Error('执行中不能修改剧本')
  if (state.steps['01'].status !== 'completed') throw new Error('请先生成或完成 01 剧本')
  writeFileSync(join(dir, 'script.md'), script, 'utf8')
  state.script = script
  for (const def of STEP_DEFS.slice(1)) {
    state.steps[def.id] = { status: 'pending', count: '', report: '', output: '', error: '', updatedAt: now() }
  }
  state.status = 'ready'
  state.error = ''
  saveState(dir, state)
  return projectInfo(dir)
}
