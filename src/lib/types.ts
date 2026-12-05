export type {
  Agent,
  AppInfo,
  AppWindowInfo,
  ArtifactInfo,
  AuditLog,
  Bootstrap,
  ComicProjectInfo,
  ComicProjectSummary,
  ComicSuggestion,
  ComicShotInput,
  ComicStageInfo,
  CreateComicProjectInput,
  CreateScreenplayInput,
  CreateTaskResult,
  ScreenplayProject,
  ScreenplayStep,
  FolderEntry,
  FolderListing,
  HardwareGpu,
  HardwareInfo,
  MeshDevice,
  MeshPairInput,
  MeshTaskResult,
  OllamaChatMessage,
  OllamaModelInfo,
  OllamaStatus,
  OllamaStreamEvent,
  OrganizationMode,
  OrganizationPreview,
  OrganizationResult,
  OrganizationSource,
  JobInfo,
  LocalSkill,
  SkillDetails,
  SkillPackageInfo,
  SkillRunResult,
  McpCallResult,
  McpServerInfo,
  McpToolInfo,
  Memory,
  MusicResult,
  PermissionAction,
  PublicSettings,
  RemoteSkillEntry,
  RemoteSkillIndex,
  RunImage,
  RunPythonResult,
  SaveSettingsInput,
  SecurityProfile,
  StepStatus,
  Task,
  TaskLog,
  TaskMode,
  TaskStatus,
  TaskStep,
  TestConnectionResult,
  ToolManifest,
  ToolRunResponse,
} from '../../shared/types'

export type Tab =
  | 'shell'
  | 'desktop'
  | 'dualai'
  | 'life'
  | 'tasks'
  | 'files'
  | 'models'
  | 'mesh'
  | 'comic'
  | 'team'
  | 'workflows'
  | 'workspace'
  | 'memory'
  | 'agentStore'
  | 'skillStore'
  | 'store'
  | 'security'
  | 'settings'
