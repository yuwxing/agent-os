import { app } from 'electron'
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import http from 'node:http'
import { join, resolve } from 'node:path'
import type { DualAiStatus } from '../../shared/types'

const PORT = 8765
const BASE_URL = `http://127.0.0.1:${PORT}`
let child: ChildProcess | null = null
let starting: Promise<DualAiStatus> | null = null
let lastError = ''
let backendDir = ''

function healthCheck(timeoutMs = 1500): Promise<boolean> {
  return new Promise((resolvePromise) => {
    const request = http.get(`${BASE_URL}/api/health`, (response) => {
      response.resume()
      resolvePromise(response.statusCode === 200)
    })
    request.setTimeout(timeoutMs, () => {
      request.destroy()
      resolvePromise(false)
    })
    request.on('error', () => resolvePromise(false))
  })
}

function candidateDirs(): string[] {
  const values = [
    process.env.AGENT_OS_DUAL_DIR,
    'D:\\AI-OS\\agent-os-dual',
    resolve(app.getAppPath(), '..', 'agent-os-dual'),
    resolve(process.cwd(), 'agent-os-dual'),
    resolve(process.cwd(), '..', 'agent-os-dual'),
  ]
  return values.filter((value): value is string => Boolean(value))
}

function findBackendDir(): string {
  for (const candidate of candidateDirs()) {
    try {
      if (existsSync(join(candidate, 'backend', 'app', 'main.py'))) return candidate
    } catch {
      // ignore
    }
  }
  return ''
}

function status(running: boolean, error = ''): DualAiStatus {
  return {
    running,
    url: BASE_URL,
    managed: Boolean(child && !child.killed),
    backendDir,
    error,
  }
}

async function waitHealthy(totalMs = 25000): Promise<boolean> {
  const deadline = Date.now() + totalMs
  while (Date.now() < deadline) {
    if (await healthCheck()) return true
    await new Promise((resolveWait) => setTimeout(resolveWait, 500))
  }
  return false
}

export async function ensureDualAi(): Promise<DualAiStatus> {
  if (await healthCheck()) return status(true)
  if (starting) return starting

  starting = (async () => {
    backendDir = findBackendDir()
    if (!backendDir) {
      lastError =
        '未找到双 AI 引擎目录。请把 agent-os-dual 放到 D:\\AI-OS\\agent-os-dual，或设置环境变量 AGENT_OS_DUAL_DIR。'
      return status(false, lastError)
    }
    const python = process.env.AGENT_OS_DUAL_PYTHON || 'python'
    try {
      child = spawn(
        python,
        [
          '-m',
          'uvicorn',
          'backend.app.main:app',
          '--host',
          '127.0.0.1',
          '--port',
          String(PORT),
          '--log-level',
          'warning',
        ],
        {
          cwd: backendDir,
          windowsHide: true,
          stdio: 'ignore',
          env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
        },
      )
      child.on('error', (error) => {
        lastError = `启动双 AI 后端失败：${error.message}`
        child = null
      })
      child.on('exit', () => {
        child = null
      })
    } catch (error) {
      lastError = `启动双 AI 后端失败：${error instanceof Error ? error.message : String(error)}`
      child = null
      return status(false, lastError)
    }

    if (await waitHealthy()) {
      lastError = ''
      return status(true)
    }
    await stopDualAi()
    lastError =
      '双 AI 后端启动超时。请确认 Python 依赖已安装（fastapi、uvicorn），或手动运行 start.bat 后重试。'
    return status(false, lastError)
  })()

  try {
    return await starting
  } finally {
    starting = null
  }
}

export async function dualAiStatus(): Promise<DualAiStatus> {
  const running = await healthCheck()
  return status(running, running ? '' : lastError)
}

export async function stopDualAi(): Promise<boolean> {
  const target = child
  child = null
  if (!target || target.killed || target.pid === undefined) return false
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/PID', String(target.pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
      })
    } else {
      target.kill()
    }
  } catch {
    try {
      target.kill()
    } catch {
      return false
    }
  }
  // 等待端口真正释放，避免“停止后立刻重启”时健康检查仍命中旧进程。
  const deadline = Date.now() + 6000
  while (Date.now() < deadline) {
    if (!(await healthCheck(600))) break
    await new Promise((resolveWait) => setTimeout(resolveWait, 250))
  }
  return true
}
