import { execFileSync, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import type { OllamaModelInfo, OllamaPullEvent, OllamaStatus } from '../../shared/types'

function normalizeBaseUrl(value: string): string {
  const raw = value.trim() || '127.0.0.1:11434'
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`
  return withScheme.replace(/\/+$/, '')
}

const BASE_URL = normalizeBaseUrl(process.env.OLLAMA_HOST?.trim() || 'http://127.0.0.1:11434')
const controllers = new Map<string, AbortController>()
const pullControllers = new Map<string, AbortController>()

interface OllamaTag {
  name: string
  size: number
  modified_at: string
  details?: {
    parameter_size?: string
    quantization_level?: string
    context_length?: number
  }
  capabilities?: string[]
}

function version(): string {
  try {
    const output = execFileSync('ollama', ['--version'], {
      encoding: 'utf8',
      timeout: 5000,
      windowsHide: true,
    })
    return output.trim().replace(/^ollama version is\s*/i, '')
  } catch {
    return ''
  }
}

export async function getOllamaStatus(): Promise<OllamaStatus> {
  const installedVersion = version()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 3500)
  try {
    const response = await fetch(`${BASE_URL}/api/tags`, { signal: controller.signal })
    if (!response.ok) throw new Error(`Ollama 返回 ${response.status}`)
    const data = (await response.json()) as { models?: OllamaTag[] }
    const models: OllamaModelInfo[] = (data.models ?? []).map((model) => ({
      name: model.name,
      size: Number(model.size) || 0,
      parameterSize: model.details?.parameter_size ?? '',
      quantization: model.details?.quantization_level ?? '',
      contextLength: Number(model.details?.context_length) || 0,
      capabilities: model.capabilities ?? [],
      modifiedAt: model.modified_at ?? '',
    }))
    return {
      baseUrl: BASE_URL,
      installed: Boolean(installedVersion),
      running: true,
      version: installedVersion,
      models,
      error: '',
    }
  } catch (error) {
    return {
      baseUrl: BASE_URL,
      installed: Boolean(installedVersion),
      running: false,
      version: installedVersion,
      models: [],
      error: error instanceof Error ? error.message : '无法连接 Ollama 服务',
    }
  } finally {
    clearTimeout(timer)
  }
}

function ollamaExecutable(): string {
  const candidates = [
    process.env.OLLAMA_EXE,
    'C:\\Users\\user\\AppData\\Local\\Programs\\Ollama\\ollama.exe',
    process.env.LOCALAPPDATA ? `${process.env.LOCALAPPDATA}\\Programs\\Ollama\\ollama.exe` : '',
  ].filter(Boolean) as string[]
  return candidates.find((candidate) => existsSync(candidate)) ?? 'ollama'
}

export async function startOllamaService(): Promise<OllamaStatus> {
  const current = await getOllamaStatus()
  if (current.running) return current
  try {
    const child = spawn(ollamaExecutable(), ['serve'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      env: process.env,
    })
    child.unref()
  } catch (error) {
    return {
      ...current,
      error: error instanceof Error ? error.message : '启动 Ollama 失败',
    }
  }
  for (let i = 0; i < 25; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000))
    const status = await getOllamaStatus()
    if (status.running) return status
  }
  return getOllamaStatus()
}

export async function streamOllamaChat(
  requestId: string,
  model: string,
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>,
  onToken: (token: string) => void,
): Promise<void> {
  const controller = new AbortController()
  controllers.set(requestId, controller)
  try {
    const response = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: true }),
      signal: controller.signal,
    })
    if (!response.ok) {
      throw new Error(`Ollama 返回 ${response.status}：${(await response.text()).slice(0, 500)}`)
    }
    if (!response.body) throw new Error('Ollama 没有返回流')
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let newline = buffer.indexOf('\n')
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim()
        buffer = buffer.slice(newline + 1)
        if (line) {
          const data = JSON.parse(line) as {
            message?: { content?: string }
            done?: boolean
            error?: string
          }
          if (data.error) throw new Error(data.error)
          if (data.message?.content) onToken(data.message.content)
        }
        newline = buffer.indexOf('\n')
      }
    }
  } finally {
    controllers.delete(requestId)
  }
}

export function cancelOllamaChat(requestId: string): boolean {
  const controller = controllers.get(requestId)
  if (!controller) return false
  controller.abort()
  controllers.delete(requestId)
  return true
}

export async function pullOllamaModel(
  requestId: string,
  name: string,
  onEvent: (event: OllamaPullEvent) => void,
): Promise<void> {
  const controller = new AbortController()
  pullControllers.set(requestId, controller)
  try {
    const response = await fetch(`${BASE_URL}/api/pull`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, stream: true }),
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`Ollama 返回 ${response.status}`)
    if (!response.body) throw new Error('Ollama 没有返回下载流')
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let newline = buffer.indexOf('\n')
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim()
        buffer = buffer.slice(newline + 1)
        if (line) {
          const data = JSON.parse(line) as {
            status?: string
            completed?: number
            total?: number
            error?: string
          }
          if (data.error) throw new Error(data.error)
          const completed = Number(data.completed) || 0
          const total = Number(data.total) || 0
          onEvent({
            requestId,
            type: 'progress',
            status: data.status ?? '',
            completed,
            total,
            percent: total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0,
          })
        }
        newline = buffer.indexOf('\n')
      }
    }
    onEvent({ requestId, type: 'done' })
  } catch (error) {
    onEvent({
      requestId,
      type: 'error',
      error: error instanceof Error ? error.message : '模型下载失败',
    })
    throw error
  } finally {
    pullControllers.delete(requestId)
  }
}

export function cancelOllamaPull(requestId: string): boolean {
  const controller = pullControllers.get(requestId)
  if (!controller) return false
  controller.abort()
  pullControllers.delete(requestId)
  return true
}

export async function deleteOllamaModel(name: string): Promise<void> {
  const response = await fetch(`${BASE_URL}/api/delete`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  })
  if (!response.ok) throw new Error(`删除模型失败：Ollama 返回 ${response.status}`)
}
