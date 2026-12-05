import { app } from 'electron'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import type {
  Agent,
  AuditLog,
  Memory,
  PlanResult,
  PublicSettings,
  Task,
  TaskLog,
  TaskMode,
  TaskStatus,
  TaskStep,
  StepStatus,
} from '../../shared/types'

let db: DatabaseSync | null = null

export function nowIso(): string {
  return new Date().toISOString()
}

export function newId(): string {
  return randomUUID()
}

const MIGRATIONS: Array<{ version: number; up: string }> = [
  {
    version: 1,
    up: `
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS model_providers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        base_url TEXT NOT NULL,
        model TEXT NOT NULL,
        temperature REAL NOT NULL DEFAULT 0.3,
        max_tokens INTEGER NOT NULL DEFAULT 2048,
        api_key_encrypted TEXT NOT NULL DEFAULT '',
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS agents (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        system_prompt TEXT NOT NULL,
        tools_json TEXT NOT NULL DEFAULT '[]',
        model_provider_id TEXT NOT NULL DEFAULT 'default',
        status TEXT NOT NULL DEFAULT 'ready',
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        goal TEXT NOT NULL,
        status TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT 'demo',
        model_name TEXT NOT NULL DEFAULT '',
        result TEXT NOT NULL DEFAULT '',
        error TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS task_steps (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL,
        seq INTEGER NOT NULL,
        title TEXT NOT NULL,
        agent TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        result TEXT NOT NULL DEFAULT '',
        error TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS task_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        task_id TEXT NOT NULL,
        at TEXT NOT NULL,
        level TEXT NOT NULL,
        message TEXT NOT NULL,
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS memories (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'user',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        task_id TEXT,
        at TEXT NOT NULL,
        actor TEXT NOT NULL,
        action TEXT NOT NULL,
        target TEXT NOT NULL DEFAULT '',
        params TEXT NOT NULL DEFAULT '',
        approval TEXT NOT NULL DEFAULT '',
        result TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY,
        path TEXT NOT NULL,
        name TEXT NOT NULL,
        authorized_at TEXT NOT NULL,
        last_used_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tool_registry (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        permission_level INTEGER NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_created ON tasks(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_steps_task ON task_steps(task_id, seq);
      CREATE INDEX IF NOT EXISTS idx_logs_task ON task_logs(task_id, id);
      CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_logs(at DESC);
    `,
  },
  {
    version: 2,
    up: `
      CREATE TABLE IF NOT EXISTS apps (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        publisher TEXT NOT NULL DEFAULT '',
        version TEXT NOT NULL DEFAULT '',
        install_path TEXT NOT NULL DEFAULT '',
        executable TEXT NOT NULL DEFAULT '',
        launch_target TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL DEFAULT 'registry',
        detected INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tools (
        tool_id TEXT PRIMARY KEY,
        app_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL,
        permission_level INTEGER NOT NULL,
        side_effects_json TEXT NOT NULL DEFAULT '[]',
        requires_approval INTEGER NOT NULL DEFAULT 0,
        timeout_ms INTEGER NOT NULL DEFAULT 60000,
        produces_artifacts INTEGER NOT NULL DEFAULT 0,
        supports_progress INTEGER NOT NULL DEFAULT 0,
        supports_cancel INTEGER NOT NULL DEFAULT 0,
        input_schema_json TEXT NOT NULL DEFAULT '{}',
        enabled INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY,
        task_id TEXT,
        step_id TEXT,
        tool_id TEXT NOT NULL,
        status TEXT NOT NULL,
        progress INTEGER NOT NULL DEFAULT 0,
        message TEXT NOT NULL DEFAULT '',
        input_json TEXT NOT NULL DEFAULT '{}',
        output_json TEXT NOT NULL DEFAULT '{}',
        error TEXT NOT NULL DEFAULT '',
        started_at TEXT NOT NULL,
        finished_at TEXT NOT NULL DEFAULT '',
        duration_ms INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS job_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_id TEXT NOT NULL,
        at TEXT NOT NULL,
        level TEXT NOT NULL,
        message TEXT NOT NULL,
        data_json TEXT NOT NULL DEFAULT '{}',
        FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS artifacts (
        id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        task_id TEXT,
        path TEXT NOT NULL,
        kind TEXT NOT NULL,
        mime TEXT NOT NULL DEFAULT '',
        size INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS approvals (
        id TEXT PRIMARY KEY,
        task_id TEXT,
        job_id TEXT,
        tool_id TEXT NOT NULL,
        action TEXT NOT NULL,
        params_json TEXT NOT NULL DEFAULT '{}',
        risk_level INTEGER NOT NULL,
        token TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        decided_at TEXT NOT NULL DEFAULT '',
        expires_at TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS path_grants (
        id TEXT PRIMARY KEY,
        path TEXT NOT NULL,
        mode TEXT NOT NULL,
        granted_at TEXT NOT NULL,
        expires_at TEXT NOT NULL DEFAULT '',
        UNIQUE(path, mode)
      );
      CREATE INDEX IF NOT EXISTS idx_apps_name ON apps(name);
      CREATE INDEX IF NOT EXISTS idx_jobs_started ON jobs(started_at DESC);
      CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
      CREATE INDEX IF NOT EXISTS idx_job_events_job ON job_events(job_id, id);
      CREATE INDEX IF NOT EXISTS idx_artifacts_task ON artifacts(task_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_path_grants_path ON path_grants(path);
    `,
  },
  {
    version: 3,
    up: `
      ALTER TABLE task_steps ADD COLUMN kind TEXT NOT NULL DEFAULT 'text';
      ALTER TABLE task_steps ADD COLUMN tool_id TEXT NOT NULL DEFAULT '';
      ALTER TABLE task_steps ADD COLUMN tool_input TEXT NOT NULL DEFAULT '{}';
    `,
  },
  {
    version: 4,
    up: `
      CREATE TABLE IF NOT EXISTS mesh_devices (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        url TEXT NOT NULL,
        secret_encrypted TEXT NOT NULL,
        platform TEXT NOT NULL DEFAULT '',
        hostname TEXT NOT NULL DEFAULT '',
        capabilities_json TEXT NOT NULL DEFAULT '[]',
        models_json TEXT NOT NULL DEFAULT '[]',
        hardware_json TEXT NOT NULL DEFAULT '{}',
        online INTEGER NOT NULL DEFAULT 0,
        enabled INTEGER NOT NULL DEFAULT 1,
        last_seen TEXT NOT NULL DEFAULT '',
        error TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS mesh_tasks (
        id TEXT PRIMARY KEY,
        device_id TEXT NOT NULL,
        type TEXT NOT NULL,
        input_json TEXT NOT NULL DEFAULT '{}',
        status TEXT NOT NULL,
        summary TEXT NOT NULL DEFAULT '',
        result TEXT NOT NULL DEFAULT '',
        error TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_mesh_tasks_device ON mesh_tasks(device_id, created_at DESC);
    `,
  },
]

function migrate(database: DatabaseSync): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `)
  const applied = new Set(
    (database.prepare('SELECT version FROM schema_migrations').all() as Array<{ version: number }>).map(
      (row) => Number(row.version),
    ),
  )
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue
    database.exec('BEGIN')
    try {
      database.exec(migration.up)
      database.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        migration.version,
        nowIso(),
      )
      database.exec('COMMIT')
    } catch (error) {
      database.exec('ROLLBACK')
      throw error
    }
  }
}

const DEFAULT_AGENTS: Array<Pick<Agent, 'id' | 'name' | 'role' | 'systemPrompt' | 'tools'>> = [
  {
    id: 'commander',
    name: '总指挥',
    role: 'Commander',
    systemPrompt: '你负责理解用户目标、拆解任务、选择合适的智能体，并在最后汇总结果。不要声称已经执行任何操作。',
    tools: [],
  },
  {
    id: 'researcher',
    name: '研究员',
    role: 'Researcher',
    systemPrompt: '你负责查资料、核对事实、提炼关键信息，并明确标注不确定内容。',
    tools: [],
  },
  {
    id: 'writer',
    name: '写作员',
    role: 'Writer',
    systemPrompt: '你负责把信息写成通顺、准确、适合目标读者的中文内容。',
    tools: [],
  },
  {
    id: 'programmer',
    name: '程序员',
    role: 'Programmer',
    systemPrompt: '你负责代码分析、脚本设计和工程实现建议，不直接执行未获授权的命令。',
    tools: [],
  },
  {
    id: 'office',
    name: '办公助手',
    role: 'Office Assistant',
    systemPrompt: '你负责文档、表格、汇报、通知等办公材料的结构与内容。',
    tools: [],
  },
  {
    id: 'file',
    name: '文件助手',
    role: 'File Assistant',
    systemPrompt: '你负责本地文件的分类、整理和生成计划，所有写操作必须等待用户授权。',
    tools: [],
  },
  {
    id: 'analyst',
    name: '分析师',
    role: 'Analyst',
    systemPrompt: '你负责数据分析、对比、归纳和结论表达，避免编造数据。',
    tools: [],
  },
]

function seed(database: DatabaseSync): void {
  const at = nowIso()
  database
    .prepare(
      `INSERT OR IGNORE INTO model_providers
       (id, name, base_url, model, temperature, max_tokens, api_key_encrypted, is_default, created_at, updated_at)
       VALUES ('default', 'DeepSeek', 'https://api.deepseek.com/v1', 'deepseek-chat', 0.3, 2048, '', 1, ?, ?)`,
    )
    .run(at, at)

  database.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('active_provider', 'default')`).run()
  database.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('autostart', '0')`).run()
  database.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('security_profile', 'standard')`).run()

  const agentCount = Number(
    (database.prepare('SELECT COUNT(*) AS count FROM agents').get() as { count: number }).count,
  )
  if (agentCount === 0) {
    for (const agent of DEFAULT_AGENTS) {
      database
        .prepare(
          `INSERT INTO agents (id, name, role, system_prompt, tools_json, model_provider_id, status, created_at)
           VALUES (?, ?, ?, ?, ?, 'default', 'ready', ?)`,
        )
        .run(agent.id, agent.name, agent.role, agent.systemPrompt, JSON.stringify(agent.tools), at)
    }
  }

  database
    .prepare(
      `INSERT OR IGNORE INTO memories (id, title, content, source, created_at, updated_at)
       VALUES ('mem-welcome', '欢迎使用 Agent OS', '我更喜欢用一句话说清楚目标，不喜欢点很多菜单。', 'system', ?, ?)`,
    )
    .run(at, at)
}

export function openDatabaseAt(filePath: string): DatabaseSync {
  const database = new DatabaseSync(filePath)
  database.exec('PRAGMA journal_mode = WAL;')
  database.exec('PRAGMA foreign_keys = ON;')
  migrate(database)
  seed(database)
  db = database
  return database
}

export function openDatabase(): DatabaseSync {
  if (db) return db
  const dir = join(app.getPath('userData'), 'data')
  mkdirSync(dir, { recursive: true })
  return openDatabaseAt(join(dir, 'agent-os.db'))
}

export function getDb(): DatabaseSync {
  if (!db) throw new Error('数据库尚未初始化')
  return db
}

export function closeDatabase(): void {
  if (!db) return
  try {
    db.close()
  } catch {
    // 关闭失败不阻断退出流程
  }
  db = null
}

export function getSetting(key: string): string {
  const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined
  return row?.value ?? ''
}

export function setSetting(key: string, value: string): void {
  getDb()
    .prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    )
    .run(key, value)
}

export interface ProviderRow {
  id: string
  name: string
  base_url: string
  model: string
  temperature: number
  max_tokens: number
  api_key_encrypted: string
  is_default: number
}

export function getProvider(id = 'default'): ProviderRow {
  const row = getDb().prepare('SELECT * FROM model_providers WHERE id = ?').get(id) as
    | ProviderRow
    | undefined
  if (!row) throw new Error('模型配置不存在')
  return row
}

export function getActiveProvider(): ProviderRow {
  const active = getSetting('active_provider') || 'default'
  return getProvider(active)
}

export function saveProvider(input: {
  name: string
  baseUrl: string
  model: string
  temperature: number
  maxTokens: number
  apiKeyEncrypted?: string
}): void {
  const at = nowIso()
  const current = getProvider('default')
  getDb()
    .prepare(
      `UPDATE model_providers
       SET name = ?, base_url = ?, model = ?, temperature = ?, max_tokens = ?, api_key_encrypted = ?, updated_at = ?
       WHERE id = 'default'`,
    )
    .run(
      input.name,
      input.baseUrl,
      input.model,
      input.temperature,
      input.maxTokens,
      input.apiKeyEncrypted ?? current.api_key_encrypted,
      at,
    )
  setSetting('active_provider', 'default')
}

export function publicSettings(): PublicSettings {
  const provider = getActiveProvider()
  return {
    provider: provider.name,
    baseUrl: provider.base_url,
    model: provider.model,
    temperature: provider.temperature,
    maxTokens: provider.max_tokens,
    hasApiKey: Boolean(provider.api_key_encrypted),
    seedreamModel: getSetting('seedream_model'),
    seedanceModel: getSetting('seedance_model'),
    modelPreference: getSetting('model_preference') === 'local' ? 'local' : 'cloud',
    localModel: getSetting('local_model'),
    autostart: getSetting('autostart') === '1',
  }
}

interface TaskRow {
  id: string
  title: string
  goal: string
  status: TaskStatus
  mode: TaskMode
  model_name: string
  result: string
  error: string
  created_at: string
  updated_at: string
}

interface StepRow {
  id: string
  task_id: string
  seq: number
  title: string
  agent: string
  kind: 'text' | 'tool'
  tool_id: string
  tool_input: string
  status: StepStatus
  result: string
  error: string
  created_at: string
  updated_at: string
}

interface LogRow {
  id: number
  task_id: string
  at: string
  level: 'info' | 'warn' | 'error'
  message: string
}

function mapStep(row: StepRow): TaskStep {
  return {
    id: row.id,
    taskId: row.task_id,
    seq: Number(row.seq),
    title: row.title,
    agent: row.agent,
    kind: row.kind === 'tool' ? 'tool' : 'text',
    toolId: row.tool_id,
    toolInput: JSON.parse(row.tool_input || '{}') as Record<string, unknown>,
    status: row.status,
    result: row.result,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapLog(row: LogRow): TaskLog {
  return {
    id: Number(row.id),
    taskId: row.task_id,
    at: row.at,
    level: row.level,
    message: row.message,
  }
}

export function getTask(id: string): Task | null {
  const row = getDb().prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined
  if (!row) return null
  const steps = (
    getDb().prepare('SELECT * FROM task_steps WHERE task_id = ? ORDER BY seq ASC').all(id) as unknown as StepRow[]
  ).map(mapStep)
  const logs = (
    getDb().prepare('SELECT * FROM task_logs WHERE task_id = ? ORDER BY id ASC').all(id) as unknown as LogRow[]
  ).map(mapLog)
  return {
    id: row.id,
    title: row.title,
    goal: row.goal,
    status: row.status,
    mode: row.mode,
    modelName: row.model_name,
    result: row.result,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    steps,
    logs,
  }
}

export function listTasks(limit = 50): Task[] {
  const rows = getDb()
    .prepare('SELECT * FROM tasks ORDER BY created_at DESC LIMIT ?')
    .all(limit) as unknown as TaskRow[]
  return rows
    .map((row) => getTask(row.id))
    .filter((task): task is Task => Boolean(task))
}

export function createTaskRow(goal: string): Task {
  const at = nowIso()
  const id = newId()
  const title = goal.length > 40 ? `${goal.slice(0, 40)}…` : goal
  getDb()
    .prepare(
      `INSERT INTO tasks (id, title, goal, status, mode, model_name, result, error, created_at, updated_at)
       VALUES (?, ?, ?, 'planning', 'demo', '', '', '', ?, ?)`,
    )
    .run(id, title, goal, at, at)
  addTaskLog(id, 'info', '收到任务，开始规划。')
  return getTask(id) as Task
}

export function replaceTaskPlan(
  id: string,
  plan: PlanResult,
  mode: TaskMode,
  modelName: string,
  warning = '',
): Task {
  const database = getDb()
  const at = nowIso()
  database.exec('BEGIN')
  try {
    database.prepare('DELETE FROM task_steps WHERE task_id = ?').run(id)
    plan.steps.forEach((step, index) => {
      const kind = step.toolId ? 'tool' : 'text'
      database
        .prepare(
          `INSERT INTO task_steps
           (id, task_id, seq, title, agent, kind, tool_id, tool_input, status, result, error, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', '', ?, ?)`,
        )
        .run(
          newId(),
          id,
          index,
          step.title,
          step.agent,
          kind,
          step.toolId ?? '',
          JSON.stringify(step.toolInput ?? {}),
          at,
          at,
        )
    })
    database
      .prepare(
        `UPDATE tasks
         SET title = ?, status = 'awaiting_approval', mode = ?, model_name = ?, error = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(plan.title, mode, modelName, warning, at, id)
    database.exec('COMMIT')
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }
  addTaskLog(
    id,
    warning ? 'warn' : 'info',
    warning
      ? `${warning} 已生成 ${plan.steps.length} 步演示计划，等待你确认。`
      : `已生成 ${plan.steps.length} 步计划（${mode === 'ai' ? 'AI 模型' : '演示模式'}），等待你确认。`,
  )
  return getTask(id) as Task
}

export function updateTaskGoal(id: string, goal: string): Task {
  const at = nowIso()
  getDb().prepare('UPDATE tasks SET goal = ?, updated_at = ? WHERE id = ?').run(goal, at, id)
  addTaskLog(id, 'info', '更新了任务目标或补充资料。')
  return getTask(id) as Task
}

export function setTaskFailed(id: string, error: string): Task {
  const at = nowIso()
  getDb()
    .prepare(`UPDATE tasks SET status = 'failed', error = ?, updated_at = ? WHERE id = ?`)
    .run(error, at, id)
  addTaskLog(id, 'error', `任务失败：${error}`)
  return getTask(id) as Task
}

export function setTaskStatus(id: string, status: TaskStatus, result = ''): Task {
  const at = nowIso()
  getDb()
    .prepare(`UPDATE tasks SET status = ?, result = ?, error = '', updated_at = ? WHERE id = ?`)
    .run(status, result, at, id)
  return getTask(id) as Task
}

export function markInterruptedTasks(): void {
  const at = nowIso()
  const rows = getDb()
    .prepare(`SELECT id FROM tasks WHERE status IN ('planning', 'running')`)
    .all() as Array<{ id: string }>
  if (rows.length === 0) return
  getDb()
    .prepare(`UPDATE tasks SET status = 'failed', error = ?, updated_at = ? WHERE status IN ('planning', 'running')`)
    .run('Agent OS 上次退出时任务中断，可点击继续执行', at)
  getDb()
    .prepare(`UPDATE task_steps SET status = 'failed', error = ?, updated_at = ? WHERE status = 'running'`)
    .run('任务中断', at)
  for (const row of rows) {
    addTaskLog(row.id, 'error', 'Agent OS 上次退出时任务中断，已保留进度，可继续执行。')
  }
}

export function setStepStatus(
  taskId: string,
  stepId: string,
  status: StepStatus,
  result = '',
  error = '',
): Task {
  const at = nowIso()
  getDb()
    .prepare(`UPDATE task_steps SET status = ?, result = ?, error = ?, updated_at = ? WHERE id = ? AND task_id = ?`)
    .run(status, result, error, at, stepId, taskId)
  return getTask(taskId) as Task
}

export function addTaskLog(taskId: string, level: 'info' | 'warn' | 'error', message: string): void {
  getDb()
    .prepare('INSERT INTO task_logs (task_id, at, level, message) VALUES (?, ?, ?, ?)')
    .run(taskId, nowIso(), level, message)
}

export function listMemories(): Memory[] {
  const rows = getDb()
    .prepare('SELECT * FROM memories ORDER BY created_at DESC')
    .all() as Array<{
    id: string
    title: string
    content: string
    source: string
    created_at: string
    updated_at: string
  }>
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    content: row.content,
    source: row.source,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))
}

export function addMemory(title: string, content: string, source = 'user'): Memory {
  const at = nowIso()
  const id = newId()
  getDb()
    .prepare(
      `INSERT INTO memories (id, title, content, source, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(id, title, content, source, at, at)
  return { id, title, content, source, createdAt: at, updatedAt: at }
}

export function deleteMemory(id: string): boolean {
  const result = getDb().prepare('DELETE FROM memories WHERE id = ?').run(id)
  return Number(result.changes) > 0
}

export function listAgents(): Agent[] {
  const rows = getDb().prepare('SELECT * FROM agents ORDER BY created_at ASC').all() as Array<{
    id: string
    name: string
    role: string
    system_prompt: string
    tools_json: string
    model_provider_id: string
    status: string
    created_at: string
  }>
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    role: row.role,
    systemPrompt: row.system_prompt,
    tools: JSON.parse(row.tools_json || '[]') as string[],
    modelProviderId: row.model_provider_id,
    status: row.status,
    createdAt: row.created_at,
  }))
}

export function addAuditLog(input: {
  taskId?: string | null
  actor: string
  action: string
  target?: string
  params?: string
  approval?: string
  result?: string
}): void {
  getDb()
    .prepare(
      `INSERT INTO audit_logs (task_id, at, actor, action, target, params, approval, result)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.taskId ?? null,
      nowIso(),
      input.actor,
      input.action,
      input.target ?? '',
      input.params ?? '',
      input.approval ?? '',
      input.result ?? '',
    )
}

export function listAuditLogs(limit = 100): AuditLog[] {
  const rows = getDb()
    .prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?')
    .all(limit) as Array<{
    id: number
    task_id: string | null
    at: string
    actor: string
    action: string
    target: string
    params: string
    approval: string
    result: string
  }>
  return rows.map((row) => ({
    id: Number(row.id),
    taskId: row.task_id,
    at: row.at,
    actor: row.actor,
    action: row.action,
    target: row.target,
    params: row.params,
    approval: row.approval,
    result: row.result,
  }))
}
