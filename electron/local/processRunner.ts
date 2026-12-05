import { spawn } from 'node:child_process'

export interface ProcessResult {
  exitCode: number | null
  stdout: string
  stderr: string
  timedOut: boolean
  cancelled: boolean
  error?: string
}

export interface ProcessOptions {
  command: string
  args: string[]
  cwd?: string
  timeoutMs?: number
  signal?: AbortSignal
  maxOutput?: number
  env?: Record<string, string>
  onStdout?: (chunk: string) => void
  onStderr?: (chunk: string) => void
}

function killTree(pid: number | undefined): void {
  if (!pid) return
  if (process.platform === 'win32') {
    spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true })
  }
}

export function runProcess(options: ProcessOptions): Promise<ProcessResult> {
  const maxOutput = options.maxOutput ?? 20000
  return new Promise<ProcessResult>((resolve) => {
    let stdout = ''
    let stderr = ''
    let timedOut = false
    let cancelled = false
    let settled = false

    const finish = (result: ProcessResult) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      options.signal?.removeEventListener('abort', onAbort)
      resolve(result)
    }

    const child = spawn(options.command, options.args, {
      cwd: options.cwd,
      windowsHide: true,
      env: options.env ? { PYTHONIOENCODING: 'utf-8', ...options.env } : { ...process.env, PYTHONIOENCODING: 'utf-8' },
    })

    const onAbort = () => {
      cancelled = true
      killTree(child.pid)
    }

    const timer = setTimeout(() => {
      timedOut = true
      killTree(child.pid)
    }, options.timeoutMs ?? 120000)

    if (options.signal) {
      if (options.signal.aborted) {
        cancelled = true
        killTree(child.pid)
      } else {
        options.signal.addEventListener('abort', onAbort, { once: true })
      }
    }

    child.stdout?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8')
      options.onStdout?.(text)
      if (stdout.length < maxOutput) stdout = `${stdout}${text}`.slice(0, maxOutput)
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8')
      options.onStderr?.(text)
      if (stderr.length < maxOutput) stderr = `${stderr}${text}`.slice(0, maxOutput)
    })

    child.on('error', (error) => {
      finish({
        exitCode: null,
        stdout,
        stderr: `${stderr}\n${error.message}`.trim(),
        timedOut,
        cancelled,
        error: error.message,
      })
    })

    child.on('close', (code) => {
      finish({
        exitCode: typeof code === 'number' ? code : null,
        stdout,
        stderr,
        timedOut,
        cancelled,
      })
    })
  })
}
