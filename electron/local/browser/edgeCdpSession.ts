import { spawn, type ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'

export interface BrowserSession {
  navigate(url: string): Promise<{ title: string; url: string }>
  text(): Promise<string>
  screenshot(): Promise<Buffer>
  click(selector: string): Promise<boolean>
  fill(selector: string, value: string): Promise<boolean>
  close(): Promise<void>
}

const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
]

function edgePath(): string {
  for (const candidate of EDGE_CANDIDATES) {
    if (existsSync(candidate)) return candidate
  }
  return process.env.EDGE_PATH || 'msedge'
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        server.close()
        reject(new Error('无法分配调试端口'))
        return
      }
      const port = address.port
      server.close(() => resolve(port))
    })
  })
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

class CdpClient {
  private socket: WebSocket
  private nextId = 0
  private pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>()

  private constructor(socket: WebSocket) {
    this.socket = socket
    this.socket.onmessage = (event) => {
      let message: {
        id?: number
        result?: unknown
        error?: { message?: string }
      }
      try {
        message = JSON.parse(String(event.data))
      } catch {
        return
      }
      if (typeof message.id !== 'number') return
      const pending = this.pending.get(message.id)
      if (!pending) return
      this.pending.delete(message.id)
      if (message.error) pending.reject(new Error(message.error.message ?? 'CDP 调用失败'))
      else pending.resolve(message.result)
    }
  }

  static async connect(url: string): Promise<CdpClient> {
    const socket = new WebSocket(url)
    await new Promise<void>((resolve, reject) => {
      socket.onopen = () => resolve()
      socket.onerror = () => reject(new Error('无法连接 Edge 调试接口'))
    })
    return new CdpClient(socket)
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const id = ++this.nextId
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`CDP 调用超时：${method}`))
      }, 30000)
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer)
          resolve(value)
        },
        reject: (error) => {
          clearTimeout(timer)
          reject(error)
        },
      })
      this.socket.send(JSON.stringify({ id, method, params }))
    })
  }

  close(): void {
    try {
      this.socket.close()
    } catch {
      // ignore
    }
  }
}

export class EdgeCdpSession implements BrowserSession {
  private child: ChildProcess
  private client: CdpClient
  private port: number

  private constructor(child: ChildProcess, client: CdpClient, port: number) {
    this.child = child
    this.client = client
    this.port = port
  }

  static async launch(visible = false): Promise<EdgeCdpSession> {
    const port = await freePort()
    const profile = join(app.getPath('userData'), 'browser', 'edge-profile')
    mkdirSync(profile, { recursive: true })
    const args = [
      '--no-first-run',
      '--no-default-browser-check',
      '--remote-allow-origins=*',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      '--window-size=1280,900',
      'about:blank',
    ]
    if (!visible) args.unshift('--headless=new', '--disable-gpu')
    const child = spawn(edgePath(), args, { stdio: 'ignore', windowsHide: !visible })

    const target = await EdgeCdpSession.waitForTarget(port, 60)
    const client = await CdpClient.connect(target.webSocketDebuggerUrl as string)
    await client.send('Page.enable')
    await client.send('Runtime.enable')
    return new EdgeCdpSession(child, client, port)
  }

  private static async waitForTarget(
    port: number,
    attempts: number,
  ): Promise<{ webSocketDebuggerUrl?: string }> {
    for (let i = 0; i < attempts; i += 1) {
      try {
        const response = await fetch(`http://127.0.0.1:${port}/json/list`)
        if (response.ok) {
          const list = (await response.json()) as Array<{ type?: string; webSocketDebuggerUrl?: string }>
          const page = list.find((item) => item.type === 'page' && item.webSocketDebuggerUrl)
          if (page) return page
        }
      } catch {
        // Edge 还在启动
      }
      await sleep(250)
    }
    throw new Error('Edge 启动超时')
  }

  private async evaluate(expression: string): Promise<unknown> {
    const result = (await this.client.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })) as { result?: { value?: unknown }; exceptionDetails?: { text?: string } }
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.text ?? '页面脚本执行失败')
    }
    return result.result?.value
  }

  async navigate(url: string): Promise<{ title: string; url: string }> {
    await this.client.send('Page.navigate', { url })
    for (let i = 0; i < 100; i += 1) {
      try {
        const state = await this.evaluate('document.readyState')
        if (state === 'complete') break
      } catch {
        // 页面正在切换
      }
      await sleep(200)
    }
    const info = (await this.evaluate(
      '({ title: document.title, url: location.href })',
    )) as { title?: string; url?: string }
    return { title: info.title ?? '', url: info.url ?? url }
  }

  async text(): Promise<string> {
    const value = await this.evaluate(
      'document.body && document.body.innerText ? document.body.innerText : document.documentElement.innerText',
    )
    return String(value ?? '')
  }

  async screenshot(): Promise<Buffer> {
    const result = (await this.client.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false,
    })) as { data?: string }
    if (!result.data) throw new Error('Edge 没有返回截图')
    return Buffer.from(result.data, 'base64')
  }

  async click(selector: string): Promise<boolean> {
    const value = await this.evaluate(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true })()`,
    )
    return Boolean(value)
  }

  async fill(selector: string, value: string): Promise<boolean> {
    const result = await this.evaluate(
      `(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return false;
        const text = ${JSON.stringify(value)};
        if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
          const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
          if (setter) setter.call(el, text); else el.value = text;
        } else if (el.isContentEditable) {
          el.textContent = text;
        } else {
          return false;
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      })()`,
    )
    return Boolean(result)
  }

  async close(): Promise<void> {
    try {
      await this.client.send('Browser.close')
    } catch {
      // ignore
    }
    this.client.close()
    try {
      if (this.child.pid) {
        spawn('taskkill', ['/PID', String(this.child.pid), '/T', '/F'], { windowsHide: true })
      }
    } catch {
      // ignore
    }
  }
}
