import type { ToolManifest, ToolResult } from '../../shared/types'

export interface AdapterContext {
  jobId: string
  taskId?: string | null
  stepId?: string | null
  workspace: string
  signal: AbortSignal
  progress: (value: number, message?: string) => void
  log: (message: string, data?: unknown) => void
}

export interface LocalAdapter {
  appId: string
  tools(): ToolManifest[]
  execute(toolId: string, input: Record<string, unknown>, ctx: AdapterContext): Promise<ToolResult>
  cancel?(jobId: string): Promise<void>
  dispose?(): Promise<void>
}
