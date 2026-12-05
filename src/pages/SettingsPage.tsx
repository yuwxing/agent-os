import { useEffect, useState } from 'react'
import { Bot, Check, KeyRound, Loader2, ShieldCheck, Wifi } from 'lucide-react'
import type { PublicSettings, SaveSettingsInput, TestConnectionResult } from '../lib/types'
import { UpdatePanel } from '../components/UpdatePanel'

const PROVIDER_PRESETS = [
  {
    label: 'DeepSeek',
    provider: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  {
    label: 'Ollama 本地',
    provider: 'Ollama 本地',
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'qwen2.5-coder:7b',
  },
  {
    label: '豆包（火山方舟）',
    provider: '豆包（火山方舟）',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    model: 'ep-你的推理接入点ID',
  },
  {
    label: 'OpenAI',
    provider: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
]

export function SettingsPage({
  settings,
  busy,
  onSave,
  onTest,
}: {
  settings: PublicSettings
  busy: boolean
  onSave: (input: SaveSettingsInput) => Promise<void>
  onTest: () => Promise<TestConnectionResult>
}) {
  const [provider, setProvider] = useState(settings.provider)
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl)
  const [model, setModel] = useState(settings.model)
  const [temperature, setTemperature] = useState(String(settings.temperature))
  const [maxTokens, setMaxTokens] = useState(String(settings.maxTokens))
  const [apiKey, setApiKey] = useState('')
  const [seedreamModel, setSeedreamModel] = useState(settings.seedreamModel)
  const [seedanceModel, setSeedanceModel] = useState(settings.seedanceModel)
  const [autostart, setAutostart] = useState(settings.autostart)
  const [message, setMessage] = useState('')
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null)

  useEffect(() => {
    setProvider(settings.provider)
    setBaseUrl(settings.baseUrl)
    setModel(settings.model)
    setTemperature(String(settings.temperature))
    setMaxTokens(String(settings.maxTokens))
    setSeedreamModel(settings.seedreamModel)
    setSeedanceModel(settings.seedanceModel)
    setAutostart(settings.autostart)
  }, [settings])

  async function save() {
    setMessage('')
    try {
      await onSave({
        provider,
        baseUrl,
        model,
        temperature: Number(temperature),
        maxTokens: Number(maxTokens),
        apiKey: apiKey.trim() || undefined,
        seedreamModel: seedreamModel.trim(),
        seedanceModel: seedanceModel.trim(),
        autostart,
      })
      setApiKey('')
      setMessage('设置已保存。API Key 由 Windows 安全存储加密，不会显示在界面上。')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '保存失败')
    }
  }

  async function test() {
    setTesting(true)
    setTestResult(null)
    try {
      setTestResult(await onTest())
    } catch (error) {
      setTestResult({ ok: false, message: error instanceof Error ? error.message : '测试失败' })
    } finally {
      setTesting(false)
    }
  }

  async function clearKey() {
    if (!window.confirm('确定清除已保存的 API Key 吗？清除后会回到演示模式。')) return
    setMessage('')
    try {
      await onSave({
        provider,
        baseUrl,
        model,
        temperature: Number(temperature),
        maxTokens: Number(maxTokens),
        apiKey: '',
        clearApiKey: true,
        autostart,
      })
      setApiKey('')
      setMessage('已清除 API Key，当前回到演示模式。')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '清除失败')
    }
  }

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">系统设置</h2>
        <p className="text-sm text-slate-500">连接你自己的 OpenAI 兼容模型服务。不配置也能使用演示模式。</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="mb-4 flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <KeyRound size={17} />
          </span>
          <div>
            <p className="text-sm font-bold text-slate-900">AI 模型连接</p>
            <p className="text-xs text-slate-500">支持 DeepSeek、豆包（火山方舟）等 OpenAI 兼容的 Chat Completions API</p>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-slate-500">快速选择</span>
          {PROVIDER_PRESETS.map((preset) => (
            <button
              key={preset.label}
              onClick={() => {
                setProvider(preset.provider)
                setBaseUrl(preset.baseUrl)
                setModel(preset.model)
                setMessage('')
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                baseUrl === preset.baseUrl
                  ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 text-slate-600 hover:border-emerald-300 hover:text-emerald-800'
              }`}
            >
              <Bot size={13} />
              {preset.label}
            </button>
          ))}
        </div>

        {provider.includes('豆包') && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-[11px] leading-relaxed text-emerald-900">
            豆包使用火山方舟的 OpenAI 兼容接口。模型名称填方舟控制台里的「推理接入点 ID」（通常以 ep- 开头），API Key 填火山方舟的 API Key。
          </div>
        )}

        {baseUrl.includes('11434') && (
          <div className="mb-4 rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2.5 text-[11px] leading-relaxed text-sky-900">
            Ollama 本地模型不需要 API Key。先在本机运行 Ollama，模型名称填写 `ollama list` 中的名称；当前离线也可以使用。
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">服务名称</span>
            <input
              value={provider}
              onChange={(event) => setProvider(event.target.value)}
              placeholder="例如：DeepSeek"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">模型名称</span>
            <input
              value={model}
              onChange={(event) => setModel(event.target.value)}
              placeholder="例如：deepseek-chat"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
            />
          </label>
          <label className="block md:col-span-2">
            <span className="text-xs font-semibold text-slate-600">API Base URL</span>
            <input
              value={baseUrl}
              onChange={(event) => setBaseUrl(event.target.value)}
              placeholder="https://api.deepseek.com/v1"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Temperature</span>
            <input
              type="number"
              min={0}
              max={2}
              step={0.1}
              value={temperature}
              onChange={(event) => setTemperature(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Max Tokens</span>
            <input
              type="number"
              min={64}
              max={8192}
              step={64}
              value={maxTokens}
              onChange={(event) => setMaxTokens(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
            />
          </label>
          <label className="block md:col-span-2">
            <span className="text-xs font-semibold text-slate-600">
              API Key
              <span className="ml-2 font-normal text-slate-400">
                {settings.hasApiKey ? '已配置，留空保持不变' : '未配置，当前是演示模式'}
              </span>
            </span>
            <input
              type="password"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder="粘贴新的 API Key（不会显示）"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
            />
          </label>
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <p className="text-xs font-semibold text-slate-700">图片 / 视频模型接入点</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            用于 AI 漫剧：Seedream 生成定妆图和关键帧，Seedance 生成动态镜头。
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-slate-600">Seedream 接入点 ID</span>
              <input
                value={seedreamModel}
                onChange={(event) => setSeedreamModel(event.target.value)}
                placeholder="ep-..."
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-600">Seedance 接入点 ID</span>
              <input
                value={seedanceModel}
                onChange={(event) => setSeedanceModel(event.target.value)}
                placeholder="ep-..."
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400"
              />
            </label>
          </div>
          <p className="mt-2 text-[11px] text-slate-400">只填推理接入点 ID；API Key 使用上方同一个火山方舟 Key。</p>
        </div>

        <label className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-3 text-xs text-slate-600">
          <input
            type="checkbox"
            checked={autostart}
            onChange={(event) => setAutostart(event.target.checked)}
            className="mt-0.5"
          />
          <span>
            开机自动启动 Agent OS
            <span className="mt-0.5 block text-[11px] text-slate-400">默认关闭；仅安装后的正式版本生效。</span>
          </span>
        </label>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            onClick={save}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
          >
            <Check size={15} /> 保存设置
          </button>
          <button
            onClick={test}
            disabled={testing || busy}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            {testing ? <Loader2 size={15} className="animate-spin" /> : <Wifi size={15} />}
            {testing ? '正在测试…' : '测试连接'}
          </button>
          {settings.hasApiKey && (
            <button
              onClick={clearKey}
              disabled={busy}
              className="rounded-full border border-slate-200 px-3 py-2 text-xs text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
            >
              清除已保存的密钥
            </button>
          )}
        </div>

        {message && <p className="mt-3 text-xs text-slate-600">{message}</p>}

        {testResult && (
          <div
            className={`mt-3 rounded-xl px-3 py-2 text-xs ${
              testResult.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
            }`}
          >
            <p className="font-semibold">{testResult.ok ? '连接成功' : '连接失败'}</p>
            <p className="mt-0.5 break-all">{testResult.message}</p>
            {typeof testResult.latencyMs === 'number' && (
              <p className="mt-0.5 text-[11px] opacity-70">耗时 {testResult.latencyMs} ms</p>
            )}
          </div>
        )}
      </div>

      <UpdatePanel />

      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600 shadow-card">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <ShieldCheck size={16} className="text-emerald-600" /> 安全说明
        </div>
        <p className="mt-2">
          API Key 只通过 Electron 主进程的 safeStorage 加密保存，不会出现在页面、日志或源码中。模型服务商仍会按其政策处理你发送的提示词。
        </p>
        <p className="mt-1">
          没有 API Key 时，任务会明确标记为“演示模式”；配置了 Key 但调用失败时，会显示失败原因并使用演示计划，不会假装模型已经执行。
        </p>
      </div>
    </div>
  )
}
