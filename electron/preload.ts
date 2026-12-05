import { contextBridge, ipcRenderer } from 'electron'
import type { AgentOsBridge } from '../shared/bridge'
import type { SaveSettingsInput } from '../shared/types'

// 预加载脚本：Renderer 与主进程之间唯一的桥。
// 只暴露下面这些方法，Renderer 拿不到文件系统、命令执行或任意 IPC 通道。
const bridge: AgentOsBridge = {
  bootstrap: () => ipcRenderer.invoke('agent-os:bootstrap'),
  saveSettings: (input: SaveSettingsInput) => ipcRenderer.invoke('settings:save', input),
  testConnection: () => ipcRenderer.invoke('settings:test'),
  createTask: (goal: string) => ipcRenderer.invoke('tasks:create', goal),
  approveTask: (id: string) => ipcRenderer.invoke('tasks:approve', id),
  completeStep: (taskId: string, stepId: string) =>
    ipcRenderer.invoke('tasks:complete-step', taskId, stepId),
  cancelTask: (id: string) => ipcRenderer.invoke('tasks:cancel', id),
  replanTask: (id: string) => ipcRenderer.invoke('tasks:replan', id),
  executeTask: (id: string) => ipcRenderer.invoke('tasks:execute', id),
  regenerateTask: (id: string) => ipcRenderer.invoke('tasks:regenerate', id),
  updateGoal: (id: string, goal: string) => ipcRenderer.invoke('tasks:update-goal', id, goal),
  runPython: (taskId: string, stepId: string, script: string, approved: boolean) =>
    ipcRenderer.invoke('tools:run-python', taskId, stepId, script, approved),
  openImage: (path: string) => ipcRenderer.invoke('tools:open-image', path),
  listSkills: () => ipcRenderer.invoke('skills:list'),
  readSkill: (path: string) => ipcRenderer.invoke('skills:read', path),
  runSkillScript: (path: string, script: string, args: string[]) =>
    ipcRenderer.invoke('skills:run', path, script, args),
  openSkillFolder: (path: string) => ipcRenderer.invoke('skills:open', path),
  getSecurityProfile: () => ipcRenderer.invoke('security:profile'),
  setSecurityProfile: (profile) => ipcRenderer.invoke('security:set-profile', profile),
  checkForUpdate: (manifestUrl: string) => ipcRenderer.invoke('update:check', manifestUrl),
  downloadUpdate: (manifestUrl: string) => ipcRenderer.invoke('update:download', manifestUrl),
  fetchRemoteSkills: (url: string) => ipcRenderer.invoke('skills:remote-index', url),
  prepareRemoteSkill: (url: string, sha256: string, size: number) =>
    ipcRenderer.invoke('skills:remote-prepare', url, sha256, size),
  discardSkillPackage: (token: string) => ipcRenderer.invoke('skills:discard', token),
  pickSkillPackage: (mode: 'folder' | 'zip') => ipcRenderer.invoke('skills:pick', mode),
  inspectSkillPackage: (path: string) => ipcRenderer.invoke('skills:inspect', path),
  installSkill: (token: string) => ipcRenderer.invoke('skills:install', token),
  uninstallSkill: (path: string) => ipcRenderer.invoke('skills:uninstall', path),
  setSkillEnabled: (path: string, enabled: boolean) =>
    ipcRenderer.invoke('skills:set-enabled', path, enabled),
  listMcpServers: () => ipcRenderer.invoke('mcp:servers'),
  connectMcp: (serverId: string) => ipcRenderer.invoke('mcp:connect', serverId),
  listMcpTools: (serverId: string) => ipcRenderer.invoke('mcp:tools', serverId),
  callMcp: (serverId: string, toolName: string, args: Record<string, unknown>, approved: boolean) =>
    ipcRenderer.invoke('mcp:call', serverId, toolName, args, approved),
  generateMusic: (taskId: string, options?: { seconds?: number; mood?: string }) =>
    ipcRenderer.invoke('music:generate', taskId, options ?? {}),
  readAudio: (path: string) => ipcRenderer.invoke('music:read', path),
  readMedia: (path: string) => ipcRenderer.invoke('media:read', path),
  listApps: (refresh = false) => ipcRenderer.invoke('local:apps', refresh),
  workspacePath: () => ipcRenderer.invoke('local:workspace'),
  launchApp: (appId: string, approved: boolean) =>
    ipcRenderer.invoke('local:launch-app', appId, approved),
  listLocalTools: () => ipcRenderer.invoke('local:tools'),
  runLocalTool: (toolId: string, input: Record<string, unknown>, approved: boolean) =>
    ipcRenderer.invoke('local:run-tool', toolId, input, approved),
  listJobs: (limit = 50) => ipcRenderer.invoke('local:jobs', limit),
  listArtifacts: (limit = 50) => ipcRenderer.invoke('local:artifacts', limit),
  pickFolder: () => ipcRenderer.invoke('local:pick-folder'),
  pickImages: () => ipcRenderer.invoke('local:pick-images'),
  previewOrganization: (source, mode) =>
    ipcRenderer.invoke('files:organize-preview', source, mode),
  applyOrganization: (source, mode) => ipcRenderer.invoke('files:organize-apply', source, mode),
  undoOrganization: () => ipcRenderer.invoke('files:organize-undo'),
  listFolder: (path: string) => ipcRenderer.invoke('local:list-folder', path),
  openFolder: (path: string) => ipcRenderer.invoke('local:open-folder', path),
  revealPath: (path: string) => ipcRenderer.invoke('local:reveal', path),
  openFile: (path: string, approved: boolean) =>
    ipcRenderer.invoke('local:open-file', path, approved),
  openAppWindow: (appId: string, title?: string) => ipcRenderer.invoke('window:open', appId, title),
  listAppWindows: () => ipcRenderer.invoke('window:list'),
  closeAppWindow: (id: string) => ipcRenderer.invoke('window:close', id),
  minimizeAppWindow: (id: string) => ipcRenderer.invoke('window:minimize', id),
  maximizeAppWindow: (id: string) => ipcRenderer.invoke('window:maximize', id),
  focusAppWindow: (id: string) => ipcRenderer.invoke('window:focus', id),
  meshDevices: (refresh?: boolean) => ipcRenderer.invoke('mesh:devices', refresh === true),
  pairMeshDevice: (input) => ipcRenderer.invoke('mesh:pair', input),
  setMeshDeviceEnabled: (id: string, enabled: boolean) =>
    ipcRenderer.invoke('mesh:set-enabled', id, enabled),
  removeMeshDevice: (id: string) => ipcRenderer.invoke('mesh:remove', id),
  runMeshTask: (deviceId: string, type: string, input: Record<string, unknown>) =>
    ipcRenderer.invoke('mesh:run', deviceId, type, input),
  hardwareInfo: () => ipcRenderer.invoke('hardware:info'),
  ollamaStatus: () => ipcRenderer.invoke('ollama:status'),
  ollamaStart: () => ipcRenderer.invoke('ollama:start'),
  ollamaChat: (requestId, model, messages) =>
    ipcRenderer.invoke('ollama:chat', requestId, model, messages),
  ollamaCancel: (requestId) => ipcRenderer.invoke('ollama:cancel', requestId),
  ollamaPull: (requestId, name) => ipcRenderer.invoke('ollama:pull', requestId, name),
  ollamaPullCancel: (requestId) => ipcRenderer.invoke('ollama:pull-cancel', requestId),
  ollamaDelete: (name) => ipcRenderer.invoke('ollama:delete', name),
  onOllamaEvent: (callback) => {
    const listener = (_event: unknown, data: unknown) => callback(data as never)
    ipcRenderer.on('ollama:event', listener)
    return () => {
      ipcRenderer.removeListener('ollama:event', listener)
    }
  },
  onOllamaPullEvent: (callback) => {
    const listener = (_event: unknown, data: unknown) => callback(data as never)
    ipcRenderer.on('ollama:pull-event', listener)
    return () => {
      ipcRenderer.removeListener('ollama:pull-event', listener)
    }
  },
  setModelPreference: (preference, localModel) =>
    ipcRenderer.invoke('models:set-preference', preference, localModel),
  createScreenplay: (input) => ipcRenderer.invoke('screenplay:create', input),
  screenplayStatus: (id?: string) => ipcRenderer.invoke('screenplay:status', id),
  listScreenplays: () => ipcRenderer.invoke('screenplay:list'),
  runScreenplayStep: (id: string, stepId: string) =>
    ipcRenderer.invoke('screenplay:run-step', id, stepId),
  saveScreenplayScript: (id: string, script: string) =>
    ipcRenderer.invoke('screenplay:save-script', id, script),
  comicStatus: () => ipcRenderer.invoke('comic:status'),
  comicRoot: () => ipcRenderer.invoke('comic:root'),
  setComicRoot: (path: string) => ipcRenderer.invoke('comic:set-root', path),
  listComicProjects: () => ipcRenderer.invoke('comic:list-projects'),
  createComicProject: (input) => ipcRenderer.invoke('comic:create-project', input),
  suggestComic: (title: string) => ipcRenderer.invoke('comic:suggest', title),
  activateComicProject: (id: string) => ipcRenderer.invoke('comic:activate-project', id),
  runComic: () => ipcRenderer.invoke('comic:run'),
  runComicStage: (stage: string) => ipcRenderer.invoke('comic:run-stage', stage),
  openComicProject: () => ipcRenderer.invoke('comic:open-project'),
  openComicOutput: () => ipcRenderer.invoke('comic:open-output'),
  revealComicOutput: () => ipcRenderer.invoke('comic:reveal-output'),
  addMemory: (title: string, content: string) => ipcRenderer.invoke('memory:add', { title, content }),
  deleteMemory: (id: string) => ipcRenderer.invoke('memory:delete', id),
  onOpenCommand: (callback: () => void) => {
    const listener = () => callback()
    ipcRenderer.on('agent-os:open-command', listener)
    return () => {
      ipcRenderer.removeListener('agent-os:open-command', listener)
    }
  },
  onOpenTasks: (callback: () => void) => {
    const listener = () => callback()
    ipcRenderer.on('agent-os:open-tasks', listener)
    return () => {
      ipcRenderer.removeListener('agent-os:open-tasks', listener)
    }
  },
  ensureDualAi: () => ipcRenderer.invoke('dual-ai:ensure'),
  dualAiStatus: () => ipcRenderer.invoke('dual-ai:status'),
  stopDualAi: () => ipcRenderer.invoke('dual-ai:stop'),
  openExternal: (url: string) => ipcRenderer.invoke('dual-ai:open-external', url),
}

contextBridge.exposeInMainWorld('agentOS', bridge)
