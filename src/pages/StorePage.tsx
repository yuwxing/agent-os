import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Check,
  FolderOpen,
  Globe,
  Loader2,
  Play,
  Plug,
  Power,
  Trash2,
  RefreshCw,
  Search,
  Store,
  Wrench,
} from 'lucide-react'
import type { Agent, LocalSkill, McpCallResult, McpServerInfo, McpToolInfo, RemoteSkillIndex, SkillPackageInfo } from '../lib/types'
import { getBridge } from '../lib/api'
import { McpToolDialog } from '../components/McpToolDialog'
import { SkillInstallDialog } from '../components/SkillInstallDialog'
import { SkillRunnerDialog } from '../components/SkillRunnerDialog'

type Tab = 'skills' | 'remote' | 'mcp'

function errText(error: unknown): string {
  return error instanceof Error ? error.message : String(error ?? '未知错误')
}

export function StorePage({ agents }: { agents: Agent[] }) {
  const [tab, setTab] = useState<Tab>('skills')
  const [skills, setSkills] = useState<LocalSkill[]>([])
  const [skillsLoading, setSkillsLoading] = useState(true)
  const [skillsError, setSkillsError] = useState('')
  const [query, setQuery] = useState('')
  const [runnerSkill, setRunnerSkill] = useState<LocalSkill | null>(null)
  const [installInfo, setInstallInfo] = useState<SkillPackageInfo | null>(null)
  const [installBusy, setInstallBusy] = useState(false)
  const [skillBusy, setSkillBusy] = useState('')
  const [remoteUrl, setRemoteUrl] = useState('')
  const [remoteIndex, setRemoteIndex] = useState<RemoteSkillIndex | null>(null)
  const [remoteLoading, setRemoteLoading] = useState(false)
  const [remoteError, setRemoteError] = useState('')
  const [remoteBusy, setRemoteBusy] = useState('')
  const [installSource, setInstallSource] = useState<'local' | 'remote'>('local')

  const [servers, setServers] = useState<McpServerInfo[]>([])
  const [mcpLoading, setMcpLoading] = useState(true)
  const [mcpError, setMcpError] = useState('')
  const [connecting, setConnecting] = useState('')
  const [selectedServerId, setSelectedServerId] = useState('')
  const [tools, setTools] = useState<Record<string, McpToolInfo[]>>({})

  const [dialogServer, setDialogServer] = useState<McpServerInfo | null>(null)
  const [dialogTool, setDialogTool] = useState<McpToolInfo | null>(null)
  const [callBusy, setCallBusy] = useState(false)
  const [callResult, setCallResult] = useState<McpCallResult | null>(null)
  const [callError, setCallError] = useState('')

  async function loadSkills() {
    setSkillsLoading(true)
    setSkillsError('')
    try {
      setSkills(await getBridge().listSkills())
    } catch (error) {
      setSkillsError(errText(error))
    } finally {
      setSkillsLoading(false)
    }
  }

  async function pickAndInspect(mode: 'folder' | 'zip') {
    setSkillsError('')
    try {
      const path = await getBridge().pickSkillPackage(mode)
      if (!path) return
      const info = await getBridge().inspectSkillPackage(path)
      setInstallSource('local')
      setInstallInfo(info)
    } catch (error) {
      setSkillsError(errText(error))
    }
  }

  async function loadRemote(url = remoteUrl) {
    const target = url.trim()
    if (!target) return
    setRemoteLoading(true)
    setRemoteError('')
    try {
      const index = await getBridge().fetchRemoteSkills(target)
      setRemoteIndex(index)
      setRemoteUrl(target)
      window.localStorage.setItem('agent-os-skill-market-url', target)
    } catch (error) {
      setRemoteError(errText(error))
    } finally {
      setRemoteLoading(false)
    }
  }

  async function prepareRemote(entry: RemoteSkillIndex['skills'][number]) {
    setRemoteBusy(entry.id)
    setRemoteError('')
    try {
      const info = await getBridge().prepareRemoteSkill(entry.url, entry.sha256, entry.size)
      setInstallSource('remote')
      setInstallInfo(info)
    } catch (error) {
      setRemoteError(errText(error))
    } finally {
      setRemoteBusy('')
    }
  }

  function closeInstallDialog() {
    if (installBusy) return
    if (installInfo && installSource === 'remote') {
      void getBridge().discardSkillPackage(installInfo.token)
    }
    setInstallInfo(null)
  }

  async function installPackage() {
    if (!installInfo) return
    setInstallBusy(true)
    setSkillsError('')
    try {
      const result = await getBridge().installSkill(installInfo.token)
      setInstallInfo(null)
      await loadSkills()
      if (!result.ok) setSkillsError(result.message)
    } catch (error) {
      setSkillsError(errText(error))
    } finally {
      setInstallBusy(false)
    }
  }

  async function toggleSkill(skill: LocalSkill) {
    setSkillBusy(skill.path)
    setSkillsError('')
    try {
      await getBridge().setSkillEnabled(skill.path, skill.enabled !== true)
      await loadSkills()
    } catch (error) {
      setSkillsError(errText(error))
    } finally {
      setSkillBusy('')
    }
  }

  async function removeSkill(skill: LocalSkill) {
    if (!window.confirm(`卸载技能「${skill.name}」？会先备份到 Agent OS 备份目录。`)) return
    setSkillBusy(skill.path)
    setSkillsError('')
    try {
      await getBridge().uninstallSkill(skill.path)
      await loadSkills()
    } catch (error) {
      setSkillsError(errText(error))
    } finally {
      setSkillBusy('')
    }
  }

  useEffect(() => {
    let alive = true
    void loadSkills()
    void getBridge()
      .listMcpServers()
      .then((list) => {
        if (alive) setServers(list)
      })
      .catch((error) => {
        if (alive) setMcpError(errText(error))
      })
      .finally(() => {
        if (alive) setMcpLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    const saved = window.localStorage.getItem('agent-os-skill-market-url')
    if (saved) setRemoteUrl(saved)
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return skills
    return skills.filter(
      (skill) =>
        skill.name.toLowerCase().includes(q) ||
        skill.description.toLowerCase().includes(q) ||
        skill.path.toLowerCase().includes(q),
    )
  }, [skills, query])

  const withScripts = skills.filter((skill) => skill.hasScripts).length

  async function openFolder(path: string) {
    try {
      await getBridge().openSkillFolder(path)
    } catch (error) {
      setSkillsError(errText(error))
    }
  }

  async function connect(serverId: string) {
    setConnecting(serverId)
    setMcpError('')
    try {
      const info = await getBridge().connectMcp(serverId)
      setServers((prev) => prev.map((item) => (item.id === serverId ? info : item)))
      if (info.error) {
        setMcpError(info.error)
        return
      }
      const list = await getBridge().listMcpTools(serverId)
      setTools((prev) => ({ ...prev, [serverId]: list }))
      setSelectedServerId(serverId)
    } catch (error) {
      setMcpError(errText(error))
    } finally {
      setConnecting('')
    }
  }

  async function loadTools(serverId: string) {
    setSelectedServerId(serverId)
    if (tools[serverId]) return
    try {
      const list = await getBridge().listMcpTools(serverId)
      setTools((prev) => ({ ...prev, [serverId]: list }))
    } catch (error) {
      setMcpError(errText(error))
    }
  }

  function openTool(server: McpServerInfo, tool: McpToolInfo) {
    setDialogServer(server)
    setDialogTool(tool)
    setCallResult(null)
    setCallError('')
  }

  async function runTool(args: Record<string, unknown>) {
    if (!dialogServer || !dialogTool) return
    setCallBusy(true)
    setCallError('')
    try {
      const result = await getBridge().callMcp(dialogServer.id, dialogTool.name, args, true)
      setCallResult(result)
      if (!result.ok) setCallError(result.error ?? '工具返回错误')
    } catch (error) {
      setCallError(errText(error))
    } finally {
      setCallBusy(false)
    }
  }

  const selectedServer = servers.find((server) => server.id === selectedServerId) ?? null

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Agent / Skill 中心</h2>
          <p className="text-sm text-slate-500">本地技能、在线 MCP 工具和真实任务调用入口。</p>
        </div>
        <div className="flex rounded-full border border-slate-200 bg-white p-1">
          <button
            onClick={() => setTab('skills')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
              tab === 'skills' ? 'bg-blue-50 text-blue-700' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            本地技能 {skills.length}
          </button>
          <button
            onClick={() => {
              setTab('remote')
              if (remoteUrl && !remoteIndex) void loadRemote(remoteUrl)
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
              tab === 'remote' ? 'bg-violet-50 text-violet-700' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            远程技能 {remoteIndex ? remoteIndex.skills.length : '·'}
          </button>
          <button
            onClick={() => setTab('mcp')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
              tab === 'mcp' ? 'bg-emerald-50 text-emerald-700' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            MCP 工具 {servers.filter((server) => server.connected).length}/{servers.length}
          </button>
        </div>
      </div>

      {tab === 'skills' && (
        <>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[220px] flex-1">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索技能名称、说明或路径…"
                  className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-400"
                />
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs text-slate-600">
                共 {skills.length} 个 · 已安装 {skills.filter((skill) => skill.managed).length} 个
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs text-slate-600">
                带脚本 {withScripts} 个
              </span>
              <button
                onClick={() => void pickAndInspect('folder')}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <FolderOpen size={12} /> 导入技能文件夹
              </button>
              <button
                onClick={() => void pickAndInspect('zip')}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                导入 ZIP
              </button>
              <button
                onClick={() => void loadSkills()}
                disabled={skillsLoading}
                className="rounded-full border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-40"
                title="刷新技能列表"
              >
                <RefreshCw size={13} className={skillsLoading ? 'animate-spin' : ''} />
              </button>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
              本地技能市场：从文件夹或 ZIP 导入技能包，安装到 Agent OS 技能目录。安装不会运行脚本；运行前仍需在技能详情中确认。
            </p>
          </div>

          {skillsError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {skillsError}
            </div>
          )}

          {skillsLoading ? (
            <div className="flex items-center justify-center py-16 text-sm text-slate-500">
              <Loader2 size={18} className="animate-spin" />
              <span className="ml-2">正在扫描本地技能…</span>
            </div>
          ) : filtered.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">
              没有找到匹配的技能。
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((skill) => (
                <article key={skill.path} className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-card ${skill.managed && skill.enabled === false ? 'opacity-60' : ''}`}>
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Wrench size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-slate-900">{skill.name}</p>
                        {skill.version && (
                          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-500">v{skill.version}</span>
                        )}
                        {skill.managed && (
                          <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-medium ${skill.enabled === false ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>
                            {skill.enabled === false ? '已停用' : '已启用'}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-3 text-xs leading-relaxed text-slate-600">
                        {skill.description || '没有说明'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">
                      {skill.managed ? 'Agent OS 已安装' : skill.source}
                    </span>
                    {skill.hasScripts ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] text-emerald-700">
                        有脚本 {skill.scriptCount}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">
                        仅说明
                      </span>
                    )}
                    {skill.requiresBins.map((bin) => (
                      <span key={bin} className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] text-amber-700">
                        需要 {bin}
                      </span>
                    ))}
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <p className="truncate text-[10px] text-slate-400" title={skill.path}>
                      {skill.path}
                    </p>
                    <div className="flex shrink-0 items-center gap-1">
                      {skill.managed && (
                        <button
                          onClick={() => void toggleSkill(skill)}
                          disabled={skillBusy === skill.path}
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2 py-1 text-[10px] text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                          title={skill.enabled === false ? '启用技能' : '停用技能'}
                        >
                          <Power size={11} /> {skill.enabled === false ? '启用' : '停用'}
                        </button>
                      )}
                      <button
                        onClick={() => setRunnerSkill(skill)}
                        disabled={skill.managed && skill.enabled === false}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[10px] text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        {skill.hasScripts ? <Play size={11} /> : <BookOpen size={11} />}
                        {skill.managed && skill.enabled === false ? '已停用' : skill.hasScripts ? '运行' : '说明'}
                      </button>
                      <button
                        onClick={() => void openFolder(skill.path)}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[10px] text-slate-600 hover:bg-slate-50"
                      >
                        <FolderOpen size={11} /> 打开
                      </button>
                      {skill.managed && (
                        <button
                          onClick={() => void removeSkill(skill)}
                          disabled={skillBusy === skill.path}
                          className="rounded-full p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                          title="卸载技能"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600 shadow-card">
            <p className="font-semibold text-slate-800">关于“直接调用”</p>
            <p className="mt-1">
              带脚本的技能（如 imagegen、screenshot、novel-*）可以走受控执行；纯说明技能（如 aspnet-core、security-*）需要交给模型或本地 Agent。下一步会加“委派给 Codex/Claude/OpenCode”和 Skill 脚本执行。
            </p>
          </div>
        </>
      )}

      {tab === 'remote' && (
        <>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[280px] flex-1">
                <Globe size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={remoteUrl}
                  onChange={(event) => setRemoteUrl(event.target.value)}
                  placeholder="https://example.com/skills/index.json"
                  className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-violet-400"
                />
              </div>
              <button
                onClick={() => void loadRemote()}
                disabled={remoteLoading || !remoteUrl.trim()}
                className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-40"
              >
                {remoteLoading ? <Loader2 size={12} className="animate-spin" /> : <Globe size={12} />}
                {remoteLoading ? '加载中…' : '加载市场'}
              </button>
              <button
                onClick={() => void loadRemote()}
                disabled={remoteLoading || !remoteUrl.trim()}
                className="rounded-full border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-40"
                title="刷新远程市场"
              >
                <RefreshCw size={13} />
              </button>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
              只允许 HTTPS 技能源；localhost 可用 HTTP 调试。下载后必须通过 SHA256 校验，校验失败会拒绝安装。
            </p>
            {remoteError && (
              <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                {remoteError}
              </div>
            )}
          </div>

          {remoteLoading ? (
            <div className="flex items-center justify-center py-16 text-sm text-slate-500">
              <Loader2 size={18} className="animate-spin" />
              <span className="ml-2">正在加载远程技能市场…</span>
            </div>
          ) : !remoteIndex ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center">
              <Globe size={26} className="mx-auto text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">还没有加载远程技能市场</p>
              <p className="mt-1 text-xs text-slate-400">填入技能索引 URL，点击「加载市场」。</p>
            </div>
          ) : remoteIndex.skills.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">
              这个技能源里没有可用技能。
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {remoteIndex.skills.map((entry) => {
                const installed = skills.find((skill) => skill.name === entry.name)
                let host = ''
                try { host = new URL(entry.url).hostname } catch { host = '' }
                return (
                  <article key={entry.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
                    <div className="flex items-start gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                        <Globe size={16} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-bold text-slate-900">{entry.name}</p>
                          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] text-slate-500">v{entry.version}</span>
                          {installed && (
                            <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700">
                              已安装 {installed.version ? `v${installed.version}` : ''}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-3 text-xs leading-relaxed text-slate-600">{entry.description || '没有说明'}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {host && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">{host}</span>}
                      {entry.size > 0 && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">{(entry.size / 1024 / 1024).toFixed(1)} MB</span>}
                      {entry.requiresBins.map((bin) => (
                        <span key={bin} className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] text-amber-700">需要 {bin}</span>
                      ))}
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <p className="truncate text-[10px] text-slate-400" title={entry.sha256}>SHA256 {entry.sha256.slice(0, 12)}…</p>
                      <button
                        onClick={() => void prepareRemote(entry)}
                        disabled={Boolean(remoteBusy)}
                        className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[10px] font-medium text-violet-700 hover:bg-violet-100 disabled:opacity-40"
                      >
                        {remoteBusy === entry.id ? <Loader2 size={11} className="animate-spin" /> : <Play size={11} />}
                        {remoteBusy === entry.id ? '下载校验中…' : installed ? '查看安装' : '预览安装'}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800">
            <p className="font-semibold">远程技能安全边界</p>
            <p className="mt-1">只从 HTTPS 源下载；强制 SHA256 校验；安装前预览脚本、依赖和权限；安装不会自动运行。</p>
          </div>
        </>
      )}
      {tab === 'mcp' && (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500">先连接服务，再选择工具调用。每次调用都需要你确认。</p>
            <button
              onClick={() => {
                setMcpLoading(true)
                void getBridge()
                  .listMcpServers()
                  .then(setServers)
                  .catch((error) => setMcpError(errText(error)))
                  .finally(() => setMcpLoading(false))
              }}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw size={12} /> 刷新
            </button>
          </div>

          {mcpError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {mcpError}
            </div>
          )}

          {mcpLoading ? (
            <div className="flex items-center justify-center py-10 text-sm text-slate-500">
              <Loader2 size={18} className="animate-spin" />
              <span className="ml-2">正在读取 MCP 服务…</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {servers.map((server) => {
                const serverTools = tools[server.id] ?? []
                const active = selectedServerId === server.id
                return (
                  <article
                    key={server.id}
                    className={`rounded-2xl border bg-white p-4 shadow-card ${
                      active ? 'border-emerald-300 ring-2 ring-emerald-100' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                        {server.transport === 'http' ? <Globe size={16} /> : server.id === 'web' ? <Search size={16} /> : <Plug size={16} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-900">{server.name}</p>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">
                            {server.transport === 'http' ? '远程' : server.transport === 'stdio' ? '本地' : '内置'}
                          </span>
                          {server.connected && (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] text-emerald-700">
                              已连接 {server.toolCount} 工具
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">{server.description}</p>
                        {server.error && (
                          <p className="mt-1 flex items-start gap-1 text-[11px] text-rose-600">
                            <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {server.error}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {!server.connected || server.error ? (
                        <button
                          onClick={() => void connect(server.id)}
                          disabled={connecting === server.id}
                          className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                        >
                          {connecting === server.id ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <Plug size={12} />
                          )}
                          {connecting === server.id ? '连接中…' : '连接'}
                        </button>
                      ) : (
                        <button
                          onClick={() => void loadTools(server.id)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                        >
                          <Wrench size={12} /> 查看工具
                        </button>
                      )}
                      {server.url && (
                        <span className="truncate rounded-full bg-slate-50 px-2.5 py-1.5 text-[10px] text-slate-400">
                          {server.url}
                        </span>
                      )}
                    </div>

                    {active && serverTools.length > 0 && (
                      <div className="mt-3 space-y-1.5">
                        {serverTools.map((tool) => (
                          <button
                            key={tool.name}
                            onClick={() => openTool(server, tool)}
                            className="flex w-full items-start gap-2 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2 text-left hover:border-emerald-200 hover:bg-emerald-50/40"
                          >
                            <Play size={12} className="mt-1 shrink-0 text-emerald-600" />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-slate-800">{tool.name}</p>
                              <p className="line-clamp-2 text-[10px] leading-relaxed text-slate-500">
                                {tool.description || '无说明'}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}

          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle size={14} /> 外部工具安全
            </div>
            <p className="mt-1">
              远程 MCP 的返回内容不可信；本地 filesystem MCP 只能访问 Agent OS 工作区。所有调用都会记录审计，且每次都需要你勾选确认。
            </p>
          </div>
        </>
      )}

      <SkillInstallDialog
        info={installInfo}
        busy={installBusy}
        onClose={closeInstallDialog}
        onInstall={() => void installPackage()}
      />

      <SkillRunnerDialog
        skill={runnerSkill}
        onClose={() => setRunnerSkill(null)}
      />

      <McpToolDialog
        open={Boolean(dialogServer && dialogTool)}
        server={dialogServer}
        tool={dialogTool}
        busy={callBusy}
        result={callResult}
        error={callError}
        onClose={() => {
          if (callBusy) return
          setDialogServer(null)
          setDialogTool(null)
          setCallResult(null)
          setCallError('')
        }}
        onRun={(args) => void runTool(args)}
      />
    </div>
  )
}
