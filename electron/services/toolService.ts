import { app, nativeImage, shell } from 'electron'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { RunImage, RunPythonResult } from '../../shared/types'
import { addAuditLog, addTaskLog, getTask, setStepStatus, setTaskStatus } from '../database'

const MAX_SCRIPT_LENGTH = 30000
const MAX_OUTPUT_LENGTH = 20000
const RUN_TIMEOUT_MS = 120000
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg'])

function workspaceRoot(): string {
  return join(app.getPath('userData'), 'workspace')
}

function truncate(text: string): string {
  return text.length > MAX_OUTPUT_LENGTH ? `${text.slice(0, MAX_OUTPUT_LENGTH)}\n…（输出过长，已截断）` : text
}

function collectImages(directory: string, since: number): RunImage[] {
  const images: RunImage[] = []
  let names: string[]
  try {
    names = readdirSync(directory)
  } catch {
    return images
  }
  for (const name of names) {
    const ext = extname(name).toLowerCase()
    if (!IMAGE_EXTENSIONS.has(ext)) continue
    const fullPath = join(directory, name)
    try {
      const stat = statSync(fullPath)
      if (!stat.isFile() || stat.mtimeMs < since) continue
      if (stat.size > 12 * 1024 * 1024) continue
      const buffer = readFileSync(fullPath)
      const mime = ext === '.svg' ? 'image/svg+xml' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : `image/${ext.slice(1)}`
      let width = 0
      let height = 0
      let nonBlank = true
      if (ext !== '.svg') {
        const image = nativeImage.createFromPath(fullPath)
        if (!image.isEmpty()) {
          const size = image.getSize()
          width = size.width
          height = size.height
          const bitmap = image.toBitmap()
          let min = 255
          let max = 0
          const step = Math.max(4, Math.floor(bitmap.length / 50000 / 4) * 4)
          for (let i = 0; i + 2 < bitmap.length; i += step) {
            const value = (bitmap[i] + bitmap[i + 1] + bitmap[i + 2]) / 3
            if (value < min) min = value
            if (value > max) max = value
          }
          nonBlank = max - min > 12
        }
      }
      images.push({
        path: fullPath,
        name,
        dataUrl: `data:${mime};base64,${buffer.toString('base64')}`,
        width,
        height,
        size: stat.size,
        nonBlank,
      })
      if (images.length >= 8) break
    } catch {
      // 单个图片读取失败不影响脚本结果
    }
  }
  return images
}

export async function runPythonScript(input: {
  taskId: string
  stepId: string
  script: string
  approved: boolean
}): Promise<RunPythonResult> {
  if (!input.approved) throw new Error('需要用户明确批准后才能运行脚本')
  const rawScript = String(input.script ?? '').trim()
  if (!rawScript) throw new Error('脚本内容为空')
  const lines = rawScript.replace(/\t/g, '    ').split('\n')
  const indents = lines
    .filter((line) => line.trim().length > 0)
    .map((line) => line.match(/^ */)?.[0].length ?? 0)
  const minIndent = indents.length > 0 ? Math.min(...indents) : 0
  const script = lines.map((line) => line.slice(minIndent)).join('\n').trim()
  if (script.length > MAX_SCRIPT_LENGTH) throw new Error(`脚本不能超过 ${MAX_SCRIPT_LENGTH} 个字符`)

  const task = getTask(input.taskId)
  if (!task) throw new Error('任务不存在')
  const step = task.steps.find((item) => item.id === input.stepId)
  if (!step) throw new Error('步骤不存在')

  const directory = join(workspaceRoot(), task.id)
  mkdirSync(directory, { recursive: true })
  const scriptName = `step-${step.seq + 1}-${Date.now()}.py`
  const scriptPath = join(directory, scriptName)
  writeFileSync(scriptPath, script, 'utf8')

  const hash = createHash('sha256').update(script).digest('hex').slice(0, 16)
  addTaskLog(input.taskId, 'info', `你批准运行 Python 脚本：${scriptName}`)
  addAuditLog({
    taskId: input.taskId,
    actor: 'user',
    action: 'tool.run-python',
    target: scriptPath,
    params: `sha256:${hash} size:${script.length}`,
    approval: 'user',
    result: 'approved',
  })

  const startedAt = Date.now() - 2000

  const result = await new Promise<{ exitCode: number | null; stdout: string; stderr: string; timedOut: boolean }>(
    (resolveRun) => {
      let stdout = ''
      let stderr = ''
      let timedOut = false
      let settled = false
      const child = spawn(process.env.AGENT_OS_PYTHON || 'python', [scriptPath], {
        cwd: directory,
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      })

      const timer = setTimeout(() => {
        timedOut = true
        if (child.pid) {
          if (process.platform === 'win32') {
            spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true })
          } else {
            child.kill('SIGKILL')
          }
        }
      }, RUN_TIMEOUT_MS)

      child.stdout?.on('data', (chunk: Buffer) => {
        stdout = truncate(stdout + chunk.toString('utf8'))
      })
      child.stderr?.on('data', (chunk: Buffer) => {
        stderr = truncate(stderr + chunk.toString('utf8'))
      })
      child.on('error', (error) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolveRun({ exitCode: null, stdout, stderr: truncate(`${stderr}\n${error.message}`), timedOut })
      })
      child.on('close', (code) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolveRun({ exitCode: typeof code === 'number' ? code : null, stdout, stderr, timedOut })
      })
    },
  )

  const images = collectImages(directory, startedAt)
  const ok = result.exitCode === 0 && !result.timedOut
  const imageLines = images.length
    ? images
        .map(
          (image) =>
            `- ${image.name}（${image.width || '?'}×${image.height || '?'}，${Math.round(image.size / 1024)} KB，非空白：${
              image.nonBlank ? '是' : '否'
            }）`,
        )
        .join('\n')
    : '无'

  const summary = [
    `脚本：${relative(directory, scriptPath)}`,
    `退出码：${result.exitCode ?? '未知'}`,
    result.timedOut ? '超时：是（已终止）' : '',
    `stdout：\n${result.stdout.trim() || '(空)'}`,
    `stderr：\n${result.stderr.trim() || '(空)'}`,
    `生成图片：\n${imageLines}`,
  ]
    .filter(Boolean)
    .join('\n')

  const latest = getTask(input.taskId)
  if (!latest) throw new Error('任务不存在')
  const latestStep = latest.steps.find((item) => item.id === input.stepId)
  if (!latestStep) throw new Error('步骤不存在')

  const baseResult = latestStep.result.replace(/\n*### 执行结果[\s\S]*$/, '').trimEnd()
  const nextStepResult = `${baseResult}\n\n### 执行结果\n${summary}`
  setStepStatus(
    input.taskId,
    input.stepId,
    ok ? 'completed' : 'failed',
    nextStepResult,
    ok ? '' : result.timedOut ? '脚本执行超时' : result.stderr || `退出码 ${result.exitCode}`,
  )

  if (latest.status === 'completed') {
    const baseTaskResult = latest.result.replace(/\n*### 脚本执行[\s\S]*$/, '').trimEnd()
    setTaskStatus(input.taskId, 'completed', `${baseTaskResult}\n\n### 脚本执行\n${summary}`.trim())
  }

  addTaskLog(
    input.taskId,
    ok ? 'info' : 'error',
    ok
      ? `脚本执行成功，生成 ${images.length} 张图片。`
      : `脚本执行失败：${result.timedOut ? '超时' : result.stderr || `退出码 ${result.exitCode}`}`,
  )
  addAuditLog({
    taskId: input.taskId,
    actor: 'system',
    action: 'tool.run-python',
    target: scriptPath,
    params: `sha256:${hash}`,
    approval: 'user',
    result: ok ? 'ok' : 'failed',
  })

  return {
    ok,
    exitCode: result.exitCode,
    timedOut: result.timedOut,
    stdout: result.stdout,
    stderr: result.stderr,
    scriptPath,
    images,
    task: getTask(input.taskId) as NonNullable<ReturnType<typeof getTask>>,
  }
}

export async function openImageFile(pathArg: string): Promise<boolean> {
  const workspace = resolve(workspaceRoot())
  const target = isAbsolute(pathArg) ? resolve(pathArg) : resolve(workspace, pathArg)
  if (!target.startsWith(workspace + sep)) throw new Error('只能打开 Agent OS 工作区内的图片')
  if (!existsSync(target)) throw new Error('图片不存在')
  const ext = extname(target).toLowerCase()
  if (!IMAGE_EXTENSIONS.has(ext)) throw new Error('只能打开图片文件')
  const error = await shell.openPath(target)
  if (error) throw new Error(error)
  addAuditLog({
    actor: 'user',
    action: 'tool.open-image',
    target,
    approval: 'user',
    result: 'ok',
  })
  return true
}
