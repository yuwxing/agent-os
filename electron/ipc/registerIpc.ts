import { dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
import type { MeshPairInput, SaveSettingsInput } from '../../shared/types'
import { buildBootstrap } from '../services/bootstrap'
import {
  applyFolderOrganization,
  previewOrganization,
  undoLastOrganization,
} from '../services/desktopOrganizerService'
import {
  activateComicProject,
  createComicProject,
  getComicProjectInfo,
  getComicRoot,
  listComicProjects,
  openComicOutput,
  openComicProject,
  revealComicOutput,
  runComicWorkflow,
  suggestComic,
  setComicRoot,
} from '../services/comicService'
import { createMemory, removeMemory } from '../services/memoryService'
import {
  discardSkillPackage,
  inspectSkillPackage,
  installSkill,
  setSkillEnabled,
  uninstallSkill,
} from '../services/skillMarketService'
import { fetchRemoteSkills, prepareRemoteSkill } from '../services/remoteSkillService'
import { checkForUpdate, downloadUpdate } from '../services/updateService'
import { openImageFile, runPythonScript } from '../services/toolService'
import { listLocalSkills, openSkillFolder, readSkillDetails } from '../services/skillService'
import { runSkillScript } from '../services/skillRunnerService'
import { callMcpTool, connectMcpServer, listMcpServers, listMcpTools } from '../services/mcpService'
import { generateMusicForTask, readAudioFile } from '../services/musicService'
import { readMediaFile } from '../services/mediaService'
import { getLocalRuntime } from '../local/localRuntime'
import { getHardwareInfo } from '../services/hardwareService'
import {
  listMeshDevices,
  pairMeshDevice,
  removeMeshDevice,
  runMeshTask,
  setMeshEnabled,
} from '../services/meshService'
import {
  createScreenplay,
  listScreenplays,
  runScreenplayStep,
  saveScreenplayScript,
  screenplayStatus,
} from '../services/screenplayService'
import {
  cancelOllamaChat,
  cancelOllamaPull,
  deleteOllamaModel,
  getOllamaStatus,
  pullOllamaModel,
  startOllamaService,
  streamOllamaChat,
} from '../services/ollamaService'
import {
  getSecurityProfile,
  saveSettings,
  setModelPreference,
  setSecurityProfile,
  testModelConnection,
} from '../services/settingsService'
import {
  approveTask,
  cancelTask,
  completeStep,
  createTask,
  executeTask,
  regenerateTask,
  replanTask,
  setTaskGoal,
} from '../services/taskService'

function assertTrusted(event: IpcMainInvokeEvent): void {
  const url = event.senderFrame?.url ?? ''
  const trusted = url.startsWith('file://') || /^http:\/\/(127\.0\.0\.1|localhost):\d+\//.test(url)
  if (!trusted) throw new Error('拒绝来自未知页面的请求')
}

function handle(channel: string, fn: (...args: unknown[]) => unknown): void {
  ipcMain.handle(channel, (event, ...args) => {
    assertTrusted(event)
    return fn(...args)
  })
}

export function registerIpcHandlers(): void {
  handle('agent-os:bootstrap', () => buildBootstrap())

  handle('settings:save', (input) => saveSettings(input as SaveSettingsInput))
  handle('settings:test', () => testModelConnection())
  handle('security:profile', () => getSecurityProfile())
  handle('security:set-profile', (profile) => setSecurityProfile(profile as never))
  handle('update:check', (url) => checkForUpdate(String(url ?? '')))
  handle('update:download', (url) => downloadUpdate(String(url ?? '')))

  handle('tasks:create', (goal) => createTask(String(goal ?? '')))
  handle('tasks:approve', (id) => approveTask(String(id ?? '')))
  handle('tasks:complete-step', (taskId, stepId) =>
    completeStep(String(taskId ?? ''), String(stepId ?? '')),
  )
  handle('tasks:cancel', (id) => cancelTask(String(id ?? '')))
  handle('tasks:replan', (id) => replanTask(String(id ?? '')))
  handle('tasks:execute', (id) => executeTask(String(id ?? '')))
  handle('tasks:regenerate', (id) => regenerateTask(String(id ?? '')))
  handle('tasks:update-goal', (id, goal) => setTaskGoal(String(id ?? ''), String(goal ?? '')))

  handle('tools:run-python', (taskId, stepId, script, approved) =>
    runPythonScript({
      taskId: String(taskId ?? ''),
      stepId: String(stepId ?? ''),
      script: String(script ?? ''),
      approved: approved === true,
    }),
  )
  handle('tools:open-image', (path) => openImageFile(String(path ?? '')))

  handle('skills:list', () => listLocalSkills())
  handle('skills:read', (path) => readSkillDetails(String(path ?? '')))
  handle('skills:run', (path, script, args) =>
    runSkillScript(
      String(path ?? ''),
      String(script ?? ''),
      Array.isArray(args) ? args.map((item) => String(item)) : [],
    ),
  )
  handle('skills:open', (path) => openSkillFolder(String(path ?? '')))
  handle('skills:pick', async (mode) => {
    const zip = String(mode ?? '') === 'zip'
    const result = await dialog.showOpenDialog({
      title: zip ? '选择技能 ZIP 包' : '选择技能文件夹',
      properties: zip ? ['openFile'] : ['openDirectory'],
      filters: zip ? [{ name: '技能包', extensions: ['zip'] }] : undefined,
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })
  handle('skills:inspect', (path) => inspectSkillPackage(String(path ?? '')))
  handle('skills:install', (token) => installSkill(String(token ?? '')))
  handle('skills:uninstall', (path) => uninstallSkill(String(path ?? '')))
  handle('skills:set-enabled', (path, enabled) =>
    setSkillEnabled(String(path ?? ''), enabled === true),
  )
  handle('skills:remote-index', (url) => fetchRemoteSkills(String(url ?? '')))
  handle('skills:remote-prepare', (url, sha256, size) =>
    prepareRemoteSkill(String(url ?? ''), String(sha256 ?? ''), Number(size) || 0),
  )
  handle('skills:discard', (token) => discardSkillPackage(String(token ?? '')))

  handle('mcp:servers', () => listMcpServers())
  handle('mcp:connect', (serverId) => connectMcpServer(String(serverId ?? '')))
  handle('mcp:tools', (serverId) => listMcpTools(String(serverId ?? '')))
  handle('mcp:call', (serverId, toolName, args, approved) =>
    callMcpTool({
      serverId: String(serverId ?? ''),
      toolName: String(toolName ?? ''),
      args: args && typeof args === 'object' ? (args as Record<string, unknown>) : {},
      approved: approved === true,
    }),
  )

  handle('music:generate', (taskId, options) =>
    generateMusicForTask(String(taskId ?? ''), (options ?? {}) as { seconds?: number; mood?: string }),
  )
  handle('music:read', (path) => readAudioFile(String(path ?? '')))
  handle('media:read', (path) => readMediaFile(String(path ?? '')))

  handle('mesh:devices', (refresh) => listMeshDevices(refresh === true))
  handle('mesh:pair', (input) => pairMeshDevice(input as MeshPairInput))
  handle('mesh:set-enabled', (id, enabled) =>
    setMeshEnabled(String(id ?? ''), enabled === true),
  )
  handle('mesh:remove', (id) => removeMeshDevice(String(id ?? '')))
  handle('mesh:run', (deviceId, type, input) =>
    runMeshTask(
      String(deviceId ?? ''),
      String(type ?? ''),
      input && typeof input === 'object' ? (input as Record<string, unknown>) : {},
    ),
  )
  handle('hardware:info', () => getHardwareInfo())
  handle('ollama:status', () => getOllamaStatus())
  handle('ollama:start', () => startOllamaService())
  handle('ollama:cancel', (requestId) => cancelOllamaChat(String(requestId ?? '')))
  handle('ollama:pull-cancel', (requestId) => cancelOllamaPull(String(requestId ?? '')))
  handle('ollama:delete', async (name) => {
    await deleteOllamaModel(String(name ?? ''))
    return true
  })
  handle('models:set-preference', (preference, localModel) =>
    setModelPreference(preference === 'local' ? 'local' : 'cloud', String(localModel ?? '')),
  )
  ipcMain.handle('ollama:pull', async (event, requestId, name) => {
    assertTrusted(event)
    const id = String(requestId ?? '')
    const sender = event.sender
    try {
      await pullOllamaModel(id, String(name ?? ''), (payload) => {
        if (!sender.isDestroyed()) sender.send('ollama:pull-event', payload)
      })
      return true
    } catch {
      return false
    }
  })
  ipcMain.handle('ollama:chat', async (event, requestId, model, messages) => {
    assertTrusted(event)
    const id = String(requestId ?? '')
    const sender = event.sender
    try {
      await streamOllamaChat(
        id,
        String(model ?? ''),
        Array.isArray(messages)
          ? (messages as Array<{ role: 'user' | 'assistant' | 'system'; content: string }>)
          : [],
        (token) => {
          if (!sender.isDestroyed()) sender.send('ollama:event', { requestId: id, type: 'token', token })
        },
      )
      if (!sender.isDestroyed()) sender.send('ollama:event', { requestId: id, type: 'done' })
    } catch (error) {
      if (!sender.isDestroyed()) {
        sender.send('ollama:event', {
          requestId: id,
          type: 'error',
          error: error instanceof Error ? error.message : 'Ollama 请求失败',
        })
      }
    }
    return true
  })

  handle('local:apps', (refresh) => getLocalRuntime().listApps(refresh === true))
  handle('local:workspace', () => getLocalRuntime().workspacePath())
  handle('local:launch-app', (appId, approved) =>
    getLocalRuntime().launchApp(String(appId ?? ''), approved === true),
  )
  handle('local:tools', () => getLocalRuntime().listTools())
  handle('local:run-tool', (toolId, input, approved) =>
    getLocalRuntime().runTool(
      String(toolId ?? ''),
      input && typeof input === 'object' ? (input as Record<string, unknown>) : {},
      approved === true,
    ),
  )
  handle('local:jobs', (limit) => {
    const value = Number(limit)
    return getLocalRuntime().listJobs(Number.isFinite(value) ? Math.max(1, Math.min(200, value)) : 50)
  })
  handle('local:artifacts', (limit) => {
    const value = Number(limit)
    return getLocalRuntime().listArtifacts(
      Number.isFinite(value) ? Math.max(1, Math.min(200, value)) : 50,
    )
  })
  handle('local:pick-folder', () => getLocalRuntime().pickFolder())
  handle('local:pick-images', () => getLocalRuntime().pickImages())
  handle('files:organize-preview', (source, mode) => previewOrganization(source, mode))
  handle('files:organize-apply', (source, mode) => applyFolderOrganization(source, mode))
  handle('files:organize-undo', () => undoLastOrganization())
  handle('local:list-folder', (path) => getLocalRuntime().listFolder(String(path ?? '')))
  handle('local:open-folder', (path) => getLocalRuntime().openFolder(String(path ?? '')))
  handle('local:reveal', (path) => getLocalRuntime().revealPath(String(path ?? '')))
  handle('local:open-file', (path, approved) =>
    getLocalRuntime().openFile(String(path ?? ''), approved === true),
  )
  handle('screenplay:create', (input) =>
    createScreenplay(input as Parameters<typeof createScreenplay>[0]),
  )
  handle('screenplay:status', (id) => screenplayStatus(id ? String(id) : undefined))
  handle('screenplay:list', () => listScreenplays())
  handle('screenplay:run-step', (id, stepId) =>
    runScreenplayStep(String(id ?? ''), String(stepId ?? '')),
  )
  handle('screenplay:save-script', (id, script) =>
    saveScreenplayScript(String(id ?? ''), String(script ?? '')),
  )
  handle('comic:status', () => getComicProjectInfo())
  handle('comic:root', () => getComicRoot())
  handle('comic:set-root', (path) => setComicRoot(String(path ?? '')))
  handle('comic:list-projects', () => listComicProjects())
  handle('comic:create-project', (input) =>
    createComicProject(input as Parameters<typeof createComicProject>[0]),
  )
  handle('comic:suggest', (title) => suggestComic(String(title ?? '')))
  handle('comic:activate-project', (id) => activateComicProject(String(id ?? '')))
  handle('comic:run', () => runComicWorkflow())
  handle('comic:run-stage', (stage) => runComicWorkflow(String(stage ?? 'all')))
  handle('comic:open-project', async () => {
    await openComicProject()
    return true
  })
  handle('comic:open-output', async () => {
    await openComicOutput()
    return true
  })
  handle('comic:reveal-output', () => {
    revealComicOutput()
    return true
  })

  handle('memory:add', (input) => {
    const value = (input ?? {}) as { title?: unknown; content?: unknown }
    return createMemory(String(value.title ?? ''), String(value.content ?? ''))
  })
  handle('memory:delete', (id) => removeMemory(String(id ?? '')))
}
