import { safeStorage } from 'electron'
import os from 'node:os'
import type { MeshDevice, MeshPairInput, MeshTaskResult } from '../../shared/types'
import { getHardwareInfo } from './hardwareService'
import { getOllamaStatus } from './ollamaService'
import {
  createMeshTaskRecord,
  finishMeshTaskRecord,
  getMeshDeviceRecord,
  listMeshDeviceRecords,
  removeMeshDeviceRecord,
  setMeshDeviceEnabled,
  updateMeshDeviceStatus,
  upsertMeshDevice,
} from './meshRepository'

interface NodeInfo {
  deviceId: string
  name: string
  platform: string
  hostname: string
  capabilities?: string[]
  models?: string[]
  hardware?: Record<string, unknown>
}

interface RemoteResult {
  ok?: boolean
  summary?: string
  result?: unknown
  error?: string
}

const LOCAL_ID = 'local-windows'
const TIMEOUT_MS = 120000

function encryptSecret(secret: string): string {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('系统安全存储不可用，无法保存设备密钥')
  return safeStorage.encryptString(secret).toString('base64')
}

function decryptSecret(value: string): string {
  if (!value) throw new Error('设备没有保存密钥')
  return safeStorage.decryptString(Buffer.from(value, 'base64'))
}

function normalizeUrl(value: string): string {
  const url = new URL(value.trim())
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('设备地址必须是 http/https')
  const host = url.hostname
  const privateHost =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  if (!privateHost) throw new Error('第一阶段只允许本机或局域网设备地址，不能使用公网域名')
  return url.toString().replace(/\/+$/, '')
}

async function fetchNode(url: string, secret: string): Promise<NodeInfo> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(`${normalizeUrl(url)}/mesh/info`, {
      headers: { 'X-AgentOS-Mesh-Secret': secret },
      signal: controller.signal,
    })
    if (response.status === 401 || response.status === 403) throw new Error('设备密钥不正确')
    if (!response.ok) throw new Error(`设备返回 ${response.status}`)
    return (await response.json()) as NodeInfo
  } finally {
    clearTimeout(timer)
  }
}

async function localDevice(): Promise<MeshDevice> {
  const hardware = getHardwareInfo()
  const ollama = await getOllamaStatus()
  const capabilities = ['files', 'office', 'ffmpeg', 'edge', 'image-processing', 'video-rendering']
  if (ollama.running) capabilities.push('llm-inference')
  return {
    id: LOCAL_ID,
    name: os.hostname(),
    platform: 'windows',
    hostname: os.hostname(),
    url: 'local://windows',
    online: true,
    enabled: true,
    local: true,
    capabilities,
    models: ollama.models.map((model) => model.name),
    hardware: {
      cpu: hardware.cpu,
      cores: hardware.cores,
      threads: hardware.threads,
      memoryGB: hardware.memoryGB,
      gpus: hardware.gpus.map((gpu) => `${gpu.name} ${gpu.memoryMB}MB`),
    },
    lastSeen: new Date().toISOString(),
    error: '',
  }
}

function fromRecord(record: ReturnType<typeof listMeshDeviceRecords>[number]): MeshDevice {
  return {
    id: record.id,
    name: record.name,
    platform: record.platform,
    hostname: record.hostname,
    url: record.url,
    online: record.online,
    enabled: record.enabled,
    local: false,
    capabilities: record.capabilities,
    models: record.models,
    hardware: {
      cpu: String(record.hardware.cpu ?? '未知'),
      cores: Number(record.hardware.cores ?? 0),
      threads: Number(record.hardware.threads ?? 0),
      memoryGB: Number(record.hardware.memoryGB ?? 0),
      gpus: Array.isArray(record.hardware.gpus) ? record.hardware.gpus.map(String) : [],
    },
    lastSeen: record.lastSeen,
    error: record.error,
  }
}

export async function listMeshDevices(refresh = false): Promise<MeshDevice[]> {
  if (refresh) await heartbeatMeshDevices()
  const local = await localDevice()
  return [local, ...listMeshDeviceRecords().map(fromRecord)]
}

async function heartbeatMeshDevices(): Promise<void> {
  for (const record of listMeshDeviceRecords()) {
    if (!record.enabled) continue
    try {
      const secret = decryptSecret(record.secretEncrypted)
      const info = await fetchNode(record.url, secret)
      updateMeshDeviceStatus(record.id, {
        online: true,
        capabilities: info.capabilities ?? [],
        models: info.models ?? [],
        hardware: info.hardware ?? {},
        error: '',
        lastSeen: new Date().toISOString(),
      })
    } catch (error) {
      updateMeshDeviceStatus(record.id, {
        online: false,
        capabilities: record.capabilities,
        models: record.models,
        hardware: record.hardware,
        error: error instanceof Error ? error.message : '设备离线',
        lastSeen: record.lastSeen,
      })
    }
  }
}

export async function pairMeshDevice(input: MeshPairInput): Promise<MeshDevice> {
  const url = normalizeUrl(input.url)
  const secret = input.secret.trim()
  if (!secret) throw new Error('请填写设备配对密钥')
  const info = await fetchNode(url, secret)
  const record = upsertMeshDevice({
    id: info.deviceId,
    name: input.name.trim() || info.name || info.hostname,
    url,
    secretEncrypted: encryptSecret(secret),
    platform: info.platform || 'unknown',
    hostname: info.hostname || '',
    capabilities: info.capabilities ?? [],
    models: info.models ?? [],
    hardware: info.hardware ?? {},
    online: true,
    error: '',
    lastSeen: new Date().toISOString(),
  })
  return fromRecord(record)
}

export function setMeshEnabled(id: string, enabled: boolean): boolean {
  if (id === LOCAL_ID) throw new Error('本机节点不能暂停')
  if (!getMeshDeviceRecord(id)) throw new Error('设备不存在')
  setMeshDeviceEnabled(id, enabled)
  return true
}

export function removeMeshDevice(id: string): boolean {
  if (id === LOCAL_ID) throw new Error('本机节点不能删除')
  removeMeshDeviceRecord(id)
  return true
}

async function executeLocal(type: string): Promise<RemoteResult> {
  if (type === 'ping') return { ok: true, summary: 'pong', result: 'pong' }
  if (type === 'system.info') {
    const hardware = getHardwareInfo()
    return { ok: true, summary: '本机信息', result: hardware }
  }
  if (type === 'model.list') {
    const ollama = await getOllamaStatus()
    return { ok: true, summary: `${ollama.models.length} 个本地模型`, result: ollama.models }
  }
  return { ok: false, error: `本机暂不支持任务类型：${type}` }
}

export async function runMeshTask(
  deviceId: string,
  type: string,
  input: Record<string, unknown>,
): Promise<MeshTaskResult> {
  const record = createMeshTaskRecord({ deviceId, type, input })
  try {
    let response: RemoteResult
    if (deviceId === LOCAL_ID) {
      response = await executeLocal(type)
    } else {
      const device = getMeshDeviceRecord(deviceId)
      if (!device) throw new Error('设备不存在')
      if (!device.enabled) throw new Error('设备已暂停')
      const secret = decryptSecret(device.secretEncrypted)
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
      try {
        const result = await fetch(`${device.url}/mesh/execute`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-AgentOS-Mesh-Secret': secret,
          },
          body: JSON.stringify({ taskId: record.id, type, input }),
          signal: controller.signal,
        })
        if (!result.ok) throw new Error(`设备返回 ${result.status}`)
        response = (await result.json()) as RemoteResult
      } finally {
        clearTimeout(timer)
      }
    }
    const ok = response.ok !== false
    const text = typeof response.result === 'string' ? response.result : JSON.stringify(response.result ?? '')
    const finished = finishMeshTaskRecord(record.id, {
      status: ok ? 'succeeded' : 'failed',
      summary: response.summary ?? (ok ? '完成' : '失败'),
      result: text,
      error: response.error ?? '',
    })
    return {
      id: finished.id,
      deviceId,
      type,
      status: finished.status,
      summary: finished.summary,
      result: finished.result,
      error: finished.error,
      createdAt: finished.createdAt,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : '任务失败'
    const failed = finishMeshTaskRecord(record.id, {
      status: 'failed',
      summary: message,
      result: '',
      error: message,
    })
    return {
      id: failed.id,
      deviceId,
      type,
      status: 'failed',
      summary: failed.summary,
      result: '',
      error: failed.error,
      createdAt: failed.createdAt,
    }
  }
}
