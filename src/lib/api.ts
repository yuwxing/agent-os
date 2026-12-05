import type { AgentOsBridge } from '../../shared/bridge'

declare global {
  interface Window {
    agentOS?: AgentOsBridge
  }
}

export function getBridge(): AgentOsBridge {
  const bridge = window.agentOS
  if (!bridge) {
    throw new Error('Agent OS 桌面桥接未加载。请使用 npm run dev 或安装后的 Agent OS 启动，不要直接打开网页。')
  }
  return bridge
}

export function hasBridge(): boolean {
  return Boolean(window.agentOS)
}

export function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '未知错误')
  return raw.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, '')
}
