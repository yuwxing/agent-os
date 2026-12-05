import { getDb, newId, nowIso } from '../database'
import type { AppInfo, ArtifactInfo, JobInfo, JobStatus, ToolManifest, ToolResult } from '../../shared/types'

interface AppRow {
  id: string
  name: string
  publisher: string
  version: string
  install_path: string
  executable: string
  launch_target: string
  source: string
  detected: number
}

interface JobRow {
  id: string
  task_id: string | null
  step_id: string | null
  tool_id: string
  status: JobStatus
  progress: number
  message: string
  error: string
  started_at: string
  finished_at: string
  duration_ms: number
}

export function upsertApps(apps: AppInfo[]): void {
  const database = getDb()
  const at = nowIso()
  database.exec('BEGIN')
  try {
    const statement = database.prepare(
      `INSERT INTO apps
       (id, name, publisher, version, install_path, executable, launch_target, source, detected, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         publisher = excluded.publisher,
         version = excluded.version,
         install_path = excluded.install_path,
         executable = excluded.executable,
         launch_target = excluded.launch_target,
         source = excluded.source,
         detected = excluded.detected,
         updated_at = excluded.updated_at`,
    )
    for (const app of apps) {
      statement.run(
        app.id,
        app.name,
        app.publisher,
        app.version,
        app.installPath,
        app.executable,
        app.launchTarget,
        app.source,
        app.detected ? 1 : 0,
        at,
      )
    }
    database.exec('COMMIT')
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }
}

export function listStoredApps(): AppInfo[] {
  const rows = getDb()
    .prepare('SELECT * FROM apps ORDER BY name COLLATE NOCASE')
    .all() as unknown as AppRow[]
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    publisher: row.publisher,
    version: row.version,
    installPath: row.install_path,
    executable: row.executable,
    launchTarget: row.launch_target,
    source: row.source as AppInfo['source'],
    detected: Boolean(row.detected),
  }))
}

export function upsertTools(tools: ToolManifest[]): void {
  const database = getDb()
  const at = nowIso()
  database.exec('BEGIN')
  try {
    const statement = database.prepare(
      `INSERT INTO tools
       (tool_id, app_id, name, description, category, permission_level, side_effects_json,
        requires_approval, timeout_ms, produces_artifacts, supports_progress, supports_cancel,
        input_schema_json, enabled, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
       ON CONFLICT(tool_id) DO UPDATE SET
         app_id = excluded.app_id,
         name = excluded.name,
         description = excluded.description,
         category = excluded.category,
         permission_level = excluded.permission_level,
         side_effects_json = excluded.side_effects_json,
         requires_approval = excluded.requires_approval,
         timeout_ms = excluded.timeout_ms,
         produces_artifacts = excluded.produces_artifacts,
         supports_progress = excluded.supports_progress,
         supports_cancel = excluded.supports_cancel,
         input_schema_json = excluded.input_schema_json,
         updated_at = excluded.updated_at`,
    )
    for (const tool of tools) {
      statement.run(
        tool.toolId,
        tool.appId,
        tool.name,
        tool.description,
        tool.category,
        tool.permissionLevel,
        JSON.stringify(tool.sideEffects),
        tool.requiresApproval ? 1 : 0,
        tool.timeoutMs,
        tool.producesArtifacts ? 1 : 0,
        tool.supportsProgress ? 1 : 0,
        tool.supportsCancel ? 1 : 0,
        JSON.stringify(tool.inputSchema ?? {}),
        at,
      )
    }
    database.exec('COMMIT')
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }
}

export function createJob(input: {
  taskId?: string | null
  stepId?: string | null
  toolId: string
  input: unknown
}): JobInfo {
  const id = newId()
  const at = nowIso()
  getDb()
    .prepare(
      `INSERT INTO jobs
       (id, task_id, step_id, tool_id, status, progress, message, input_json, output_json, error, started_at, finished_at, duration_ms)
       VALUES (?, ?, ?, ?, 'running', 0, '', ?, '{}', '', ?, '', 0)`,
    )
    .run(
      id,
      input.taskId ?? null,
      input.stepId ?? null,
      input.toolId,
      JSON.stringify(input.input ?? {}),
      at,
    )
  addJobEvent(id, 'info', 'job started')
  return {
    id,
    taskId: input.taskId ?? null,
    stepId: input.stepId ?? null,
    toolId: input.toolId,
    status: 'running',
    progress: 0,
    message: '',
    error: '',
    startedAt: at,
    finishedAt: '',
    durationMs: 0,
  }
}

export function updateJobProgress(id: string, progress: number, message = ''): void {
  const value = Math.max(0, Math.min(100, Math.round(progress)))
  getDb()
    .prepare('UPDATE jobs SET progress = ?, message = ? WHERE id = ?')
    .run(value, message, id)
  addJobEvent(id, 'info', message || `progress ${value}%`, { progress: value })
}

export function finishJob(id: string, result: ToolResult, startedAtMs: number): JobInfo {
  const at = nowIso()
  const duration = Math.max(0, Date.now() - startedAtMs)
  getDb()
    .prepare(
      `UPDATE jobs
       SET status = ?, progress = 100, message = ?, output_json = ?, error = ?, finished_at = ?, duration_ms = ?
       WHERE id = ?`,
    )
    .run(
      result.ok ? 'succeeded' : 'failed',
      result.summary.slice(0, 500),
      JSON.stringify(result.data ?? {}),
      result.ok ? '' : result.error?.message ?? 'failed',
      at,
      duration,
      id,
    )
  addJobEvent(id, result.ok ? 'info' : 'error', result.summary.slice(0, 500), {
    ok: result.ok,
    artifacts: result.artifacts?.length ?? 0,
  })
  return getJob(id) as JobInfo
}

export function failJob(id: string, message: string, startedAtMs: number): JobInfo {
  const at = nowIso()
  const duration = Math.max(0, Date.now() - startedAtMs)
  getDb()
    .prepare(
      `UPDATE jobs SET status = 'failed', message = ?, error = ?, finished_at = ?, duration_ms = ? WHERE id = ?`,
    )
    .run(message.slice(0, 500), message.slice(0, 2000), at, duration, id)
  addJobEvent(id, 'error', message)
  return getJob(id) as JobInfo
}

export function cancelJob(id: string): JobInfo {
  const at = nowIso()
  getDb()
    .prepare(
      `UPDATE jobs SET status = 'cancelled', message = 'cancelled', finished_at = ?, error = 'cancelled' WHERE id = ?`,
    )
    .run(at, id)
  addJobEvent(id, 'warn', 'job cancelled')
  return getJob(id) as JobInfo
}

export function markInterruptedJobs(): void {
  const at = nowIso()
  getDb()
    .prepare(
      `UPDATE jobs SET status = 'interrupted', message = 'Agent OS 重启，任务中断', finished_at = ?, error = 'interrupted'
       WHERE status IN ('queued', 'running')`,
    )
    .run(at)
}

export function getJob(id: string): JobInfo | null {
  const row = getDb().prepare('SELECT * FROM jobs WHERE id = ?').get(id) as JobRow | undefined
  return row ? mapJob(row) : null
}

export function listJobs(limit = 50): JobInfo[] {
  const rows = getDb()
    .prepare('SELECT * FROM jobs ORDER BY started_at DESC LIMIT ?')
    .all(limit) as unknown as JobRow[]
  return rows.map(mapJob)
}

function mapJob(row: JobRow): JobInfo {
  return {
    id: row.id,
    taskId: row.task_id,
    stepId: row.step_id,
    toolId: row.tool_id,
    status: row.status,
    progress: Number(row.progress),
    message: row.message,
    error: row.error,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    durationMs: Number(row.duration_ms),
  }
}

export function addJobEvent(
  jobId: string,
  level: 'info' | 'warn' | 'error',
  message: string,
  data?: unknown,
): void {
  getDb()
    .prepare('INSERT INTO job_events (job_id, at, level, message, data_json) VALUES (?, ?, ?, ?, ?)')
    .run(jobId, nowIso(), level, message, JSON.stringify(data ?? {}))
}

export function addPathGrant(path: string, mode: 'read' | 'write'): void {
  const at = nowIso()
  getDb()
    .prepare(
      `INSERT INTO path_grants (id, path, mode, granted_at, expires_at)
       VALUES (?, ?, ?, ?, '')
       ON CONFLICT(path, mode) DO UPDATE SET granted_at = excluded.granted_at`,
    )
    .run(newId(), path, mode, at)
}

export interface StoredPathGrant {
  path: string
  mode: 'read' | 'write'
}

export function listPathGrants(): StoredPathGrant[] {
  const rows = getDb().prepare('SELECT path, mode FROM path_grants').all() as unknown as StoredPathGrant[]
  return rows
}

export function addArtifact(input: {
  jobId: string
  taskId?: string | null
  path: string
  kind: string
  mime?: string
  size?: number
}): void {
  getDb()
    .prepare(
      `INSERT INTO artifacts (id, job_id, task_id, path, kind, mime, size, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      newId(),
      input.jobId,
      input.taskId ?? null,
      input.path,
      input.kind,
      input.mime ?? '',
      input.size ?? 0,
      nowIso(),
    )
}

export function listArtifacts(limit = 50): ArtifactInfo[] {
  const rows = getDb()
    .prepare('SELECT * FROM artifacts ORDER BY created_at DESC LIMIT ?')
    .all(limit) as unknown as Array<{
    id: string
    job_id: string
    task_id: string | null
    path: string
    kind: string
    mime: string
    size: number
    created_at: string
  }>
  return rows.map((row) => ({
    id: row.id,
    jobId: row.job_id,
    taskId: row.task_id,
    path: row.path,
    kind: row.kind,
    mime: row.mime,
    size: Number(row.size),
    createdAt: row.created_at,
  }))
}
