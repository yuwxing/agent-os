import { getDb, newId, nowIso } from '../database'

export interface MeshDeviceRecord {
  id: string
  name: string
  url: string
  secretEncrypted: string
  platform: string
  hostname: string
  capabilities: string[]
  models: string[]
  hardware: Record<string, unknown>
  online: boolean
  enabled: boolean
  lastSeen: string
  error: string
  createdAt: string
  updatedAt: string
}

export interface MeshTaskRecord {
  id: string
  deviceId: string
  type: string
  input: Record<string, unknown>
  status: 'running' | 'succeeded' | 'failed'
  summary: string
  result: string
  error: string
  createdAt: string
  updatedAt: string
}

interface DeviceRow {
  id: string
  name: string
  url: string
  secret_encrypted: string
  platform: string
  hostname: string
  capabilities_json: string
  models_json: string
  hardware_json: string
  online: number
  enabled: number
  last_seen: string
  error: string
  created_at: string
  updated_at: string
}

interface TaskRow {
  id: string
  device_id: string
  type: string
  input_json: string
  status: 'running' | 'succeeded' | 'failed'
  summary: string
  result: string
  error: string
  created_at: string
  updated_at: string
}

function parse<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T
  } catch {
    return fallback
  }
}

function mapDevice(row: DeviceRow): MeshDeviceRecord {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    secretEncrypted: row.secret_encrypted,
    platform: row.platform,
    hostname: row.hostname,
    capabilities: parse<string[]>(row.capabilities_json, []),
    models: parse<string[]>(row.models_json, []),
    hardware: parse<Record<string, unknown>>(row.hardware_json, {}),
    online: Boolean(row.online),
    enabled: Boolean(row.enabled),
    lastSeen: row.last_seen,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapTask(row: TaskRow): MeshTaskRecord {
  return {
    id: row.id,
    deviceId: row.device_id,
    type: row.type,
    input: parse<Record<string, unknown>>(row.input_json, {}),
    status: row.status,
    summary: row.summary,
    result: row.result,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function listMeshDeviceRecords(): MeshDeviceRecord[] {
  const rows = getDb()
    .prepare('SELECT * FROM mesh_devices ORDER BY created_at ASC')
    .all() as unknown as DeviceRow[]
  return rows.map(mapDevice)
}

export function getMeshDeviceRecord(id: string): MeshDeviceRecord | null {
  const row = getDb().prepare('SELECT * FROM mesh_devices WHERE id = ?').get(id) as DeviceRow | undefined
  return row ? mapDevice(row) : null
}

export function upsertMeshDevice(input: {
  id: string
  name: string
  url: string
  secretEncrypted: string
  platform: string
  hostname: string
  capabilities: string[]
  models: string[]
  hardware: Record<string, unknown>
  online: boolean
  error: string
  lastSeen: string
}): MeshDeviceRecord {
  const at = nowIso()
  getDb()
    .prepare(
      `INSERT INTO mesh_devices
       (id, name, url, secret_encrypted, platform, hostname, capabilities_json, models_json,
        hardware_json, online, enabled, last_seen, error, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         url = excluded.url,
         secret_encrypted = excluded.secret_encrypted,
         platform = excluded.platform,
         hostname = excluded.hostname,
         capabilities_json = excluded.capabilities_json,
         models_json = excluded.models_json,
         hardware_json = excluded.hardware_json,
         online = excluded.online,
         last_seen = excluded.last_seen,
         error = excluded.error,
         updated_at = excluded.updated_at`,
    )
    .run(
      input.id,
      input.name,
      input.url,
      input.secretEncrypted,
      input.platform,
      input.hostname,
      JSON.stringify(input.capabilities),
      JSON.stringify(input.models),
      JSON.stringify(input.hardware),
      input.online ? 1 : 0,
      input.lastSeen,
      input.error,
      at,
      at,
    )
  return getMeshDeviceRecord(input.id) as MeshDeviceRecord
}

export function updateMeshDeviceStatus(
  id: string,
  input: {
    online: boolean
    capabilities: string[]
    models: string[]
    hardware: Record<string, unknown>
    error: string
    lastSeen: string
  },
): void {
  const at = nowIso()
  getDb()
    .prepare(
      `UPDATE mesh_devices
       SET online = ?, capabilities_json = ?, models_json = ?, hardware_json = ?, error = ?,
           last_seen = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(
      input.online ? 1 : 0,
      JSON.stringify(input.capabilities),
      JSON.stringify(input.models),
      JSON.stringify(input.hardware),
      input.error,
      input.lastSeen,
      at,
      id,
    )
}

export function setMeshDeviceEnabled(id: string, enabled: boolean): void {
  getDb()
    .prepare('UPDATE mesh_devices SET enabled = ?, updated_at = ? WHERE id = ?')
    .run(enabled ? 1 : 0, nowIso(), id)
}

export function removeMeshDeviceRecord(id: string): void {
  getDb().prepare('DELETE FROM mesh_devices WHERE id = ?').run(id)
}

export function createMeshTaskRecord(input: {
  deviceId: string
  type: string
  input: Record<string, unknown>
}): MeshTaskRecord {
  const id = newId()
  const at = nowIso()
  getDb()
    .prepare(
      `INSERT INTO mesh_tasks (id, device_id, type, input_json, status, summary, result, error, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'running', '', '', '', ?, ?)`,
    )
    .run(id, input.deviceId, input.type, JSON.stringify(input.input), at, at)
  return getMeshTaskRecord(id) as MeshTaskRecord
}

export function finishMeshTaskRecord(
  id: string,
  input: { status: 'succeeded' | 'failed'; summary: string; result: string; error: string },
): MeshTaskRecord {
  getDb()
    .prepare(
      `UPDATE mesh_tasks SET status = ?, summary = ?, result = ?, error = ?, updated_at = ? WHERE id = ?`,
    )
    .run(input.status, input.summary, input.result, input.error, nowIso(), id)
  return getMeshTaskRecord(id) as MeshTaskRecord
}

export function getMeshTaskRecord(id: string): MeshTaskRecord | null {
  const row = getDb().prepare('SELECT * FROM mesh_tasks WHERE id = ?').get(id) as TaskRow | undefined
  return row ? mapTask(row) : null
}

export function listMeshTaskRecords(limit = 50): MeshTaskRecord[] {
  const rows = getDb()
    .prepare('SELECT * FROM mesh_tasks ORDER BY created_at DESC LIMIT ?')
    .all(limit) as unknown as TaskRow[]
  return rows.map(mapTask)
}
