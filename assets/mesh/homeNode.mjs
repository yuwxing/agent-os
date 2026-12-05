import http from 'node:http'
import os from 'node:os'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'

const SECRET = process.env.MESH_SECRET || ''
const PORT = Number(process.env.MESH_PORT || 47831)
const HOST = process.env.MESH_HOST || '0.0.0.0'
const NAME = process.env.MESH_NAME || os.hostname()
const OLLAMA = (process.env.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/+$/, '')

if (!SECRET || SECRET.length < 12) {
  console.error('MESH_SECRET 未设置或少于 12 个字符。')
  process.exit(1)
}

const DEVICE_ID =
  process.env.MESH_DEVICE_ID ||
  'home-' + crypto.createHash('sha256').update(`${os.hostname()}|${os.platform()}|${os.arch()}`).digest('hex').slice(0, 16)

function sameSecret(value) {
  if (typeof value !== 'string') return false
  const a = Buffer.from(value)
  const b = Buffer.from(SECRET)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

function hasCommand(command) {
  try {
    execFileSync(process.platform === 'win32' ? 'where.exe' : 'which', [command], {
      stdio: 'ignore',
      timeout: 3000,
    })
    return true
  } catch {
    return false
  }
}

async function ollamaModels() {
  try {
    const response = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(3000) })
    if (!response.ok) return []
    const data = await response.json()
    return (data.models || []).map((model) => model.name)
  } catch {
    return []
  }
}

async function info() {
  const models = await ollamaModels()
  const capabilities = ['system-info', 'task-queue']
  if (models.length > 0) capabilities.push('llm-inference', 'model-host')
  return {
    deviceId: DEVICE_ID,
    name: NAME,
    platform: process.platform,
    hostname: os.hostname(),
    capabilities,
    models,
    hardware: {
      cpu: os.cpus()[0]?.model || '未知',
      cores: os.cpus().length,
      threads: os.cpus().length,
      memoryGB: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
      gpus: [],
    },
  }
}

async function execute(type, input) {
  if (type === 'ping') return { ok: true, summary: 'pong', result: 'pong' }
  if (type === 'echo') return { ok: true, summary: 'echo', result: input }
  if (type === 'system.info') {
    return {
      ok: true,
      summary: '家庭服务器信息',
      result: {
        hostname: os.hostname(),
        platform: process.platform,
        arch: os.arch(),
        cpu: os.cpus()[0]?.model || '未知',
        cores: os.cpus().length,
        memoryGB: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
        uptimeSeconds: Math.round(os.uptime()),
      },
    }
  }
  if (type === 'model.list') {
    const models = await ollamaModels()
    return { ok: true, summary: `${models.length} 个模型`, result: models }
  }
  if (type === 'llm.chat') {
    const model = String(input?.model || '')
    const prompt = String(input?.prompt || '')
    if (!model || !prompt) return { ok: false, error: 'llm.chat 需要 model 和 prompt' }
    const response = await fetch(`${OLLAMA}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: AbortSignal.timeout(120000),
    })
    if (!response.ok) {
      return { ok: false, error: `Ollama 返回 ${response.status}：${(await response.text()).slice(0, 500)}` }
    }
    const data = await response.json()
    return { ok: true, summary: '本地推理完成', result: data.message?.content || '' }
  }
  return { ok: false, error: `未知任务类型：${type}` }
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = ''
    request.on('data', (chunk) => {
      body += chunk
      if (body.length > 1024 * 1024) {
        reject(new Error('请求体过大'))
        request.destroy()
      }
    })
    request.on('end', () => resolve(body))
    request.on('error', reject)
  })
}

const server = http.createServer(async (request, response) => {
  const send = (status, payload) => {
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    response.end(JSON.stringify(payload))
  }
  try {
    if (!sameSecret(request.headers['x-agentos-mesh-secret'])) {
      send(401, { ok: false, error: '未授权设备' })
      return
    }
    const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`)
    if (request.method === 'GET' && url.pathname === '/mesh/info') {
      send(200, await info())
      return
    }
    if (request.method === 'GET' && url.pathname === '/mesh/health') {
      send(200, { ok: true, deviceId: DEVICE_ID })
      return
    }
    if (request.method === 'POST' && url.pathname === '/mesh/execute') {
      const body = JSON.parse((await readBody(request)) || '{}')
      const result = await execute(String(body.type || ''), body.input || {})
      send(200, result)
      return
    }
    send(404, { ok: false, error: 'not found' })
  } catch (error) {
    send(500, { ok: false, error: error instanceof Error ? error.message : 'server error' })
  }
})

server.listen(PORT, HOST, () => {
  console.log(`Agent OS Home Node ${DEVICE_ID} listening on http://${HOST}:${PORT}`)
  console.log('仅限本机/局域网使用，请勿直接暴露到公网。')
})
