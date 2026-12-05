import type {
  AppInfo,
  AppWindowInfo,
  ArtifactInfo,
  Bootstrap,
  ComicProjectInfo,
  ComicProjectSummary,
  ComicSuggestion,
  CreateComicProjectInput,
  CreateTaskResult,
  DualAiStatus,
  HardwareInfo,
  MeshDevice,
  MeshPairInput,
  MeshTaskResult,
  OllamaChatMessage,
  CreateScreenplayInput,
  ScreenplayProject,
  OllamaPullEvent,
  OllamaStatus,
  OllamaStreamEvent,
  PublicSettings,
  FolderListing,
  OrganizationMode,
  OrganizationPreview,
  OrganizationResult,
  OrganizationSource,
  JobInfo,
  Memory,
  SaveSettingsInput,
  SecurityProfile,
  LocalSkill,
  RemoteSkillIndex,
  SkillOperationResult,
  SkillPackageInfo,
  SkillDetails,
  SkillRunResult,
  McpCallResult,
  McpServerInfo,
  McpToolInfo,
  MusicResult,
  RunPythonResult,
  Task,
  TestConnectionResult,
  UpdateDownloadResult,
  UpdateInfo,
  ToolManifest,
  ToolRunResponse,
} from './types'

export interface AgentOsBridge {
  bootstrap(): Promise<Bootstrap>
  saveSettings(input: SaveSettingsInput): Promise<PublicSettings>
  testConnection(): Promise<TestConnectionResult>
  createTask(goal: string): Promise<CreateTaskResult>
  approveTask(id: string): Promise<Task>
  completeStep(taskId: string, stepId: string): Promise<Task>
  cancelTask(id: string): Promise<Task>
  replanTask(id: string): Promise<CreateTaskResult>
  executeTask(id: string): Promise<Task>
  regenerateTask(id: string): Promise<Task>
  updateGoal(id: string, goal: string): Promise<Task>
  runPython(taskId: string, stepId: string, script: string, approved: boolean): Promise<RunPythonResult>
  openImage(path: string): Promise<boolean>
  listSkills(): Promise<LocalSkill[]>
  readSkill(path: string): Promise<SkillDetails>
  runSkillScript(path: string, script: string, args: string[]): Promise<SkillRunResult>
  openSkillFolder(path: string): Promise<boolean>
  getSecurityProfile(): Promise<SecurityProfile>
  setSecurityProfile(profile: SecurityProfile): Promise<SecurityProfile>
  checkForUpdate(manifestUrl: string): Promise<UpdateInfo>
  downloadUpdate(manifestUrl: string): Promise<UpdateDownloadResult>
  fetchRemoteSkills(url: string): Promise<RemoteSkillIndex>
  prepareRemoteSkill(url: string, sha256: string, size: number): Promise<SkillPackageInfo>
  discardSkillPackage(token: string): Promise<boolean>
  pickSkillPackage(mode: 'folder' | 'zip'): Promise<string | null>
  inspectSkillPackage(path: string): Promise<SkillPackageInfo>
  installSkill(token: string): Promise<SkillOperationResult>
  uninstallSkill(path: string): Promise<SkillOperationResult>
  setSkillEnabled(path: string, enabled: boolean): Promise<SkillOperationResult>
  listMcpServers(): Promise<McpServerInfo[]>
  connectMcp(serverId: string): Promise<McpServerInfo>
  listMcpTools(serverId: string): Promise<McpToolInfo[]>
  callMcp(
    serverId: string,
    toolName: string,
    args: Record<string, unknown>,
    approved: boolean,
  ): Promise<McpCallResult>
  generateMusic(taskId: string, options?: { seconds?: number; mood?: string }): Promise<MusicResult>
  readAudio(path: string): Promise<string>
  readMedia(path: string): Promise<string>
  listApps(refresh?: boolean): Promise<AppInfo[]>
  workspacePath(): Promise<string>
  launchApp(appId: string, approved: boolean): Promise<ToolRunResponse>
  listLocalTools(): Promise<ToolManifest[]>
  runLocalTool(
    toolId: string,
    input: Record<string, unknown>,
    approved: boolean,
  ): Promise<ToolRunResponse>
  listJobs(limit?: number): Promise<JobInfo[]>
  listArtifacts(limit?: number): Promise<ArtifactInfo[]>
  pickFolder(): Promise<string | null>
  pickImages(): Promise<string[]>
  previewOrganization(
    source: OrganizationSource,
    mode: OrganizationMode,
  ): Promise<OrganizationPreview>
  applyOrganization(source: OrganizationSource, mode: OrganizationMode): Promise<OrganizationResult>
  undoOrganization(): Promise<OrganizationResult>
  listFolder(path: string): Promise<FolderListing>
  openFolder(path: string): Promise<ToolRunResponse>
  revealPath(path: string): Promise<ToolRunResponse>
  openFile(path: string, approved: boolean): Promise<ToolRunResponse>
  openAppWindow(appId: string, title?: string): Promise<AppWindowInfo>
  listAppWindows(): Promise<AppWindowInfo[]>
  closeAppWindow(id: string): Promise<boolean>
  minimizeAppWindow(id: string): Promise<boolean>
  maximizeAppWindow(id: string): Promise<boolean>
  focusAppWindow(id: string): Promise<boolean>
  createScreenplay(input: CreateScreenplayInput): Promise<ScreenplayProject>
  screenplayStatus(id?: string): Promise<ScreenplayProject | null>
  listScreenplays(): Promise<ScreenplayProject[]>
  runScreenplayStep(id: string, stepId: string): Promise<ScreenplayProject>
  saveScreenplayScript(id: string, script: string): Promise<ScreenplayProject>
  meshDevices(refresh?: boolean): Promise<MeshDevice[]>
  pairMeshDevice(input: MeshPairInput): Promise<MeshDevice>
  setMeshDeviceEnabled(id: string, enabled: boolean): Promise<boolean>
  removeMeshDevice(id: string): Promise<boolean>
  runMeshTask(deviceId: string, type: string, input: Record<string, unknown>): Promise<MeshTaskResult>
  hardwareInfo(): Promise<HardwareInfo>
  ollamaStatus(): Promise<OllamaStatus>
  ollamaStart(): Promise<OllamaStatus>
  ollamaChat(requestId: string, model: string, messages: OllamaChatMessage[]): Promise<boolean>
  ollamaCancel(requestId: string): Promise<boolean>
  onOllamaEvent(callback: (event: OllamaStreamEvent) => void): () => void
  ollamaPull(requestId: string, name: string): Promise<boolean>
  ollamaPullCancel(requestId: string): Promise<boolean>
  ollamaDelete(name: string): Promise<boolean>
  onOllamaPullEvent(callback: (event: OllamaPullEvent) => void): () => void
  setModelPreference(
    preference: 'local' | 'cloud',
    localModel: string,
  ): Promise<PublicSettings>
  comicStatus(): Promise<ComicProjectInfo>
  comicRoot(): Promise<string>
  setComicRoot(path: string): Promise<string>
  listComicProjects(): Promise<ComicProjectSummary[]>
  createComicProject(input: CreateComicProjectInput): Promise<ComicProjectInfo>
  suggestComic(title: string): Promise<ComicSuggestion>
  activateComicProject(id: string): Promise<ComicProjectInfo>
  runComic(): Promise<ComicProjectInfo>
  runComicStage(stage: string): Promise<ComicProjectInfo>
  openComicProject(): Promise<boolean>
  openComicOutput(): Promise<boolean>
  revealComicOutput(): Promise<boolean>
  addMemory(title: string, content: string): Promise<Memory>
  deleteMemory(id: string): Promise<boolean>
  onOpenCommand(callback: () => void): () => void
  onOpenTasks(callback: () => void): () => void
  ensureDualAi(): Promise<DualAiStatus>
  dualAiStatus(): Promise<DualAiStatus>
  stopDualAi(): Promise<boolean>
  openExternal(url: string): Promise<boolean>
}
