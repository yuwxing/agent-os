export type TaskStatus =
  | 'pending'
  | 'planning'
  | 'awaiting_approval'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled'

export type StepStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped'
export type StepKind = 'text' | 'tool'

export type SecurityProfile = 'readonly' | 'standard' | 'developer' | 'full'

export type TaskMode = 'ai' | 'demo' | 'demo_fallback'

export interface TaskStep {
  id: string
  taskId: string
  seq: number
  title: string
  agent: string
  kind: StepKind
  toolId: string
  toolInput: Record<string, unknown>
  status: StepStatus
  result: string
  error: string
  createdAt: string
  updatedAt: string
}

export interface TaskLog {
  id: number
  taskId: string
  at: string
  level: 'info' | 'warn' | 'error'
  message: string
}

export interface Task {
  id: string
  title: string
  goal: string
  status: TaskStatus
  mode: TaskMode
  modelName: string
  result: string
  error: string
  createdAt: string
  updatedAt: string
  steps: TaskStep[]
  logs: TaskLog[]
}

export interface Memory {
  id: string
  title: string
  content: string
  source: string
  createdAt: string
  updatedAt: string
}

export interface AppWindowInfo {
  id: string
  appId: string
  title: string
  bounds: { x: number; y: number; width: number; height: number }
  minimized: boolean
  maximized: boolean
}

export interface MeshDevice {
  id: string
  name: string
  platform: string
  hostname: string
  url: string
  online: boolean
  enabled: boolean
  local: boolean
  capabilities: string[]
  models: string[]
  hardware: {
    cpu: string
    cores: number
    threads: number
    memoryGB: number
    gpus: string[]
  }
  lastSeen: string
  error: string
}

export interface MeshTaskResult {
  id: string
  deviceId: string
  type: string
  status: 'running' | 'succeeded' | 'failed'
  summary: string
  result: string
  error: string
  createdAt: string
}

export interface MeshPairInput {
  url: string
  name: string
  secret: string
}

export interface ScreenplayStep {
  id: string
  label: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  count: string
  report: string
  output: string
  error: string
  updatedAt: string
}

export interface ScreenplayProject {
  id: string
  title: string
  topic: string
  dir: string
  status: 'ready' | 'running' | 'completed' | 'failed'
  path: string
  script: string
  steps: ScreenplayStep[]
  error: string
  updatedAt: string
}

export interface CreateScreenplayInput {
  topic: string
  title: string
  heroName: string
  heroSetting: string
}

export interface HardwareGpu {
  name: string
  memoryMB: number
  driver: string
}

export interface HardwareInfo {
  os: string
  cpu: string
  cores: number
  threads: number
  memoryGB: number
  gpus: HardwareGpu[]
  diskFreeGB: number
  diskTotalGB: number
  error: string
}

export interface OllamaModelInfo {
  name: string
  size: number
  parameterSize: string
  quantization: string
  contextLength: number
  capabilities: string[]
  modifiedAt: string
}

export interface OllamaStatus {
  baseUrl: string
  installed: boolean
  running: boolean
  version: string
  models: OllamaModelInfo[]
  error: string
}

export interface OllamaChatMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export type OllamaStreamEvent =
  | { requestId: string; type: 'token'; token: string }
  | { requestId: string; type: 'done' }
  | { requestId: string; type: 'error'; error: string }

export type OllamaPullEvent =
  | {
      requestId: string
      type: 'progress'
      status: string
      completed: number
      total: number
      percent: number
    }
  | { requestId: string; type: 'done' }
  | { requestId: string; type: 'error'; error: string }

export interface Agent {
  id: string
  name: string
  role: string
  systemPrompt: string
  tools: string[]
  modelProviderId: string
  status: string
  createdAt: string
}

export interface PublicSettings {
  provider: string
  baseUrl: string
  model: string
  temperature: number
  maxTokens: number
  hasApiKey: boolean
  seedreamModel: string
  seedanceModel: string
  modelPreference: 'local' | 'cloud'
  localModel: string
  autostart: boolean
}

export interface SaveSettingsInput {
  provider: string
  baseUrl: string
  model: string
  temperature: number
  maxTokens: number
  apiKey?: string
  clearApiKey?: boolean
  seedreamModel?: string
  seedanceModel?: string
  modelPreference?: 'local' | 'cloud'
  localModel?: string
  autostart?: boolean
}

export interface UpdateInfo {
  currentVersion: string
  latestVersion: string
  available: boolean
  notes: string
  url: string
  sha256: string
  size: number
  publishedAt: string
}

export interface UpdateDownloadResult {
  ok: boolean
  message: string
  path?: string
}

export interface TestConnectionResult {
  ok: boolean
  message: string
  latencyMs?: number
  model?: string
}

export interface PermissionAction {
  level: 0 | 1 | 2 | 3 | 4
  label: string
  description: string
  needsApproval: boolean
}

export interface AuditLog {
  id: number
  taskId: string | null
  at: string
  actor: string
  action: string
  target: string
  params: string
  approval: string
  result: string
}

export interface ComicStageInfo {
  name: string
  status: string
  detail: string
  updatedAt: string
}

export interface ComicProjectInfo {
  title: string
  projectDir: string
  outputPath: string
  outputExists: boolean
  outputSize: number
  durationSeconds: number
  ratio: string
  running: boolean
  qcOk: boolean
  updatedAt: string
  stages: ComicStageInfo[]
  error: string
}

export interface ComicProjectSummary {
  id: string
  title: string
  projectDir: string
  outputExists: boolean
  qcOk: boolean
  updatedAt: string
}

export interface ComicShotInput {
  line: string
  kind: 'wide' | 'figure' | 'sword' | 'slash' | 'title'
  voice?: string
}

export interface CreateComicProjectInput {
  title: string
  titleMain: string
  titleSub: string
  heroName: string
  heroSetting: string
  style: string
  scene: string
  shots: ComicShotInput[]
}

export interface ComicSuggestion {
  heroName: string
  heroSetting: string
  style: string
  scene: string
  script: string
}

export interface Bootstrap {
  tasks: Task[]
  settings: PublicSettings
  memories: Memory[]
  agents: Agent[]
  permissions: PermissionAction[]
  auditLogs: AuditLog[]
  artifacts: ArtifactInfo[]
  comic: ComicProjectInfo
  comicProjects: ComicProjectSummary[]
  appVersion: string
  platform: string
}

export interface CreateTaskResult {
  task: Task
  warning?: string
}

export interface RunImage {
  path: string
  name: string
  dataUrl: string
  width: number
  height: number
  size: number
  nonBlank: boolean
}

export interface RunPythonResult {
  ok: boolean
  exitCode: number | null
  timedOut: boolean
  stdout: string
  stderr: string
  scriptPath: string
  images: RunImage[]
  task: Task
}

export interface LocalSkill {
  name: string
  description: string
  path: string
  source: string
  hasScripts: boolean
  scriptCount: number
  requiresBins: string[]
  allowedTools: string[]
  id?: string
  version?: string
  managed?: boolean
  enabled?: boolean
  installedAt?: string
}

export interface SkillPackageInfo {
  token: string
  name: string
  description: string
  version: string
  path: string
  scripts: string[]
  requiresBins: string[]
  permissions: string[]
  warnings: string[]
  installed: boolean
  installedVersion: string
}

export interface SkillOperationResult {
  ok: boolean
  message: string
  skill?: LocalSkill
}

export interface RemoteSkillEntry {
  id: string
  name: string
  version: string
  description: string
  url: string
  sha256: string
  size: number
  permissions: string[]
  requiresBins: string[]
  author?: string
  homepage?: string
}

export interface RemoteSkillIndex {
  name?: string
  version?: number
  skills: RemoteSkillEntry[]
}

export interface SkillDetails {
  name: string
  description: string
  path: string
  instructions: string
  scripts: string[]
}

export interface SkillRunResult {
  ok: boolean
  exitCode: number | null
  stdout: string
  stderr: string
  durationMs: number
  command: string
  error?: string
}

export interface McpServerInfo {
  id: string
  name: string
  description: string
  transport: 'stdio' | 'http' | 'builtin'
  url?: string
  connected: boolean
  toolCount: number
  error?: string
  requiresAuth?: boolean
}

export interface McpToolInfo {
  serverId: string
  name: string
  description: string
  inputSchema: unknown
}

export interface McpCallResult {
  ok: boolean
  text: string
  error?: string
}

export interface MusicResult {
  ok: boolean
  path: string
  dataUrl: string
  durationSec: number
  size: number
  error?: string
}

export type AppSource = 'start-menu' | 'registry' | 'appx' | 'manual'

export interface AppInfo {
  id: string
  name: string
  publisher: string
  version: string
  installPath: string
  executable: string
  launchTarget: string
  source: AppSource
  detected: boolean
}

export type ToolCategory = 'file' | 'office' | 'media' | 'browser' | 'system'
export type ToolSideEffect =
  | 'read'
  | 'write'
  | 'delete'
  | 'network'
  | 'process'
  | 'ui'
  | 'external-send'

export interface ToolManifest {
  toolId: string
  appId: string
  name: string
  description: string
  category: ToolCategory
  permissionLevel: 0 | 1 | 2 | 3 | 4
  sideEffects: ToolSideEffect[]
  requiresApproval: boolean
  timeoutMs: number
  producesArtifacts: boolean
  supportsProgress: boolean
  supportsCancel: boolean
  inputSchema?: unknown
}

export interface ToolArtifact {
  path: string
  kind: 'file' | 'image' | 'audio' | 'video' | 'pdf' | 'office'
  mime?: string
}

export interface ToolResult {
  ok: boolean
  summary: string
  data?: unknown
  artifacts?: ToolArtifact[]
  error?: { code: string; message: string; retryable: boolean }
}

export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled' | 'interrupted'

export interface JobInfo {
  id: string
  taskId: string | null
  stepId: string | null
  toolId: string
  status: JobStatus
  progress: number
  message: string
  error: string
  startedAt: string
  finishedAt: string
  durationMs: number
}

export interface FolderEntry {
  name: string
  path: string
  type: 'folder' | 'file'
  size: number
  modifiedAt: string
}

export interface FolderListing {
  path: string
  parent: string
  entries: FolderEntry[]
}

export type OrganizationSource = 'desktop' | 'downloads'
export type OrganizationMode = 'type' | 'date' | 'photos'

export interface OrganizationGroup {
  key: string
  label: string
  folder: string
  count: number
  size: number
  examples: string[]
}

export interface OrganizationPreview {
  source: OrganizationSource
  mode: OrganizationMode
  folder: string
  targetRoot: string
  scannedFiles: number
  totalFiles: number
  totalSize: number
  groups: OrganizationGroup[]
  skipped: number
  canUndo: boolean
}

export interface OrganizationResult {
  ok: boolean
  moved: number
  failed: number
  targetRoot: string
  message: string
  errors: string[]
}

export interface ToolRunResponse {
  job: JobInfo
  result: ToolResult
}

export interface ArtifactInfo {
  id: string
  jobId: string
  taskId: string | null
  path: string
  kind: string
  mime: string
  size: number
  createdAt: string
}

export interface PlanStep {
  title: string
  agent: string
  toolId?: string
  toolInput?: Record<string, unknown>
}

export interface PlanResult {
  title: string
  steps: PlanStep[]
}

export interface DualAiStatus {
  running: boolean
  url: string
  managed: boolean
  backendDir: string
  error: string
}
