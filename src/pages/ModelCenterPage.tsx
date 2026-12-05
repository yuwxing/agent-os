import { useEffect, useRef, useState } from 'react'
import {
  Cloud,
  Cpu,
  Database,
  Download,
  HardDrive,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react'
import type {
  HardwareInfo,
  OllamaChatMessage,
  OllamaStatus,
  PublicSettings,
} from '../lib/types'
import { errorMessage, getBridge } from '../lib/api'

function sizeText(bytes: number): string {
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(0)} MB`
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`
}

export function ModelCenterPage({
  settings,
  onSettings,
  onRefresh,
}: {
  settings: PublicSettings
  onSettings: () => void
  onRefresh: () => void
}) {
  const [hardware, setHardware] = useState<HardwareInfo | null>(null)
  const [ollama, setOllama] = useState<OllamaStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedModel, setSelectedModel] = useState('')
  const [prompt, setPrompt] = useState('用一句话介绍你自己。')
  const [answer, setAnswer] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [pullName, setPullName] = useState('')
  const [pulling, setPulling] = useState(false)
  const [pullStatus, setPullStatus] = useState('')
  const [pullPercent, setPullPercent] = useState(0)
  const [deleting, setDeleting] = useState('')
  const [prefBusy, setPrefBusy] = useState(false)
  const [startingOllama, setStartingOllama] = useState(false)
  const requestId = useRef('')
  const pullId = useRef('')
  const answerRef = useRef('')

  async function refresh() {
    setLoading(true)
    setError('')
    try {
      const [hw, ol] = await Promise.all([
        getBridge().hardwareInfo(),
        getBridge().ollamaStatus(),
      ])
      setHardware(hw)
      setOllama(ol)
      setSelectedModel((current) => current || ol.models[0]?.name || '')
      if (ol.error && !ol.running) setError(ol.error)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setLoading(false)
    }
  }

  async function startOllama() {
    setStartingOllama(true)
    setError('')
    try {
      const status = await getBridge().ollamaStart()
      setOllama(status)
      setSelectedModel((current) => current || status.models[0]?.name || '')
      if (!status.running) setError(status.error || 'Ollama 服务未能启动')
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setStartingOllama(false)
    }
  }
  useEffect(() => {
    void refresh()
  }, [])

  useEffect(() => {
    const off = getBridge().onOllamaEvent((event) => {
      if (event.requestId !== requestId.current) return
      if (event.type === 'token') {
        answerRef.current += event.token
        setAnswer(answerRef.current)
      } else if (event.type === 'done') {
        setStreaming(false)
      } else {
        setError(event.error)
        setStreaming(false)
      }
    })
    return () => {
      off()
    }
  }, [])

  async function send() {
    const text = prompt.trim()
    if (!text || !selectedModel || streaming) return
    const id = crypto.randomUUID()
    requestId.current = id
    answerRef.current = ''
    setAnswer('')
    setError('')
    setStreaming(true)
    const messages: OllamaChatMessage[] = [{ role: 'user', content: text }]
    try {
      await getBridge().ollamaChat(id, selectedModel, messages)
    } catch (cause) {
      setError(errorMessage(cause))
      setStreaming(false)
    }
  }

  async function cancel() {
    if (requestId.current) await getBridge().ollamaCancel(requestId.current)
    setStreaming(false)
  }

  useEffect(() => {
    const off = getBridge().onOllamaPullEvent((event) => {
      if (event.requestId !== pullId.current) return
      if (event.type === 'progress') {
        setPullStatus(event.status)
        setPullPercent(event.percent)
      } else if (event.type === 'done') {
        setPulling(false)
        setPullStatus('下载完成')
        setPullPercent(100)
        void refresh()
        onRefresh()
      } else {
        setError(event.error)
        setPulling(false)
      }
    })
    return () => {
      off()
    }
  }, [onRefresh])

  async function pull() {
    const name = pullName.trim()
    if (!name || pulling) return
    const id = crypto.randomUUID()
    pullId.current = id
    setPulling(true)
    setPullPercent(0)
    setPullStatus('准备下载')
    setError('')
    const ok = await getBridge().ollamaPull(id, name)
    if (!ok) setPulling(false)
  }

  async function cancelPull() {
    if (pullId.current) await getBridge().ollamaPullCancel(pullId.current)
    setPulling(false)
    setPullStatus('已取消')
  }

  async function removeModel(name: string) {
    if (!window.confirm(`删除本地模型 ${name}？这会删除模型文件。`)) return
    setDeleting(name)
    setError('')
    try {
      await getBridge().ollamaDelete(name)
      await refresh()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setDeleting('')
    }
  }

  async function useModel(preference: 'local' | 'cloud') {
    setPrefBusy(true)
    setError('')
    try {
      await getBridge().setModelPreference(preference, preference === 'local' ? selectedModel : '')
      onRefresh()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setPrefBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">模型中心</h2>
          <p className="text-sm text-slate-500">真实硬件检测、真实 Ollama 状态、本地模型流式问答；不可用时不伪造。</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => void refresh()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:border-blue-300 disabled:opacity-40"
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} 重新检测
          </button>
          <button
            onClick={onSettings}
            className="rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            配置模型
          </button>
        </div>
      </div>

      {error && <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">{error}</p>}

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><Cloud size={18} /></span>
            <div>
              <h3 className="text-sm font-bold text-slate-900">云端模型</h3>
              <p className="text-xs text-slate-500">当前任务规划与文本步骤使用的模型</p>
            </div>
          </div>
          <dl className="mt-4 space-y-2 text-xs">
            <div className="flex justify-between gap-3"><dt className="text-slate-500">服务商</dt><dd className="font-medium text-slate-800">{settings.provider}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-500">模型</dt><dd className="font-medium text-slate-800">{settings.model}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-500">地址</dt><dd className="truncate font-medium text-slate-700">{settings.baseUrl}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-500">API Key</dt><dd className={settings.hasApiKey ? 'font-medium text-emerald-700' : 'font-medium text-amber-700'}>{settings.hasApiKey ? '已加密配置' : '未配置 / 本地模型不需要'}</dd></div>
          </dl>
          <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
            当前任务路由：优先使用这份配置；Ollama 本地接口为 `http://127.0.0.1:11434/v1` 时，没有 Key 也可以执行。
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><Cpu size={18} /></span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">本地模型</h3>
                <p className="text-xs text-slate-500">Ollama {ollama?.version ? `v${ollama.version}` : ''}</p>
              </div>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${ollama?.running ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
              {ollama?.running ? '服务运行中' : ollama?.installed ? '已安装，服务未运行' : '未检测到'}
            </span>
          </div>
          {ollama?.running ? (
            <div className="mt-3 space-y-2">
              {ollama.models.map((model) => (
                <div key={model.name} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-800">{model.name}</p>
                    <p className="text-[10px] text-slate-400">
                      {model.parameterSize || '参数未知'} · {model.quantization || '量化未知'} · {sizeText(model.size)}
                      {model.contextLength ? ` · ${model.contextLength} ctx` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {model.capabilities.slice(0, 3).map((cap) => (
                      <span key={cap} className="rounded-full bg-white px-1.5 py-0.5 text-[9px] text-slate-500 ring-1 ring-slate-200">{cap}</span>
                    ))}
                    <button
                      onClick={() => void removeModel(model.name)}
                      disabled={Boolean(deleting) || pulling}
                      title="删除本地模型"
                      className="rounded-full p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                    >
                      {deleting === model.name ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                    </button>
                  </div>
                </div>
              ))}
              {ollama.models.length === 0 && <p className="text-xs text-slate-400">Ollama 已运行，但还没有安装模型。</p>}
            </div>
          ) : (
            <div className="mt-3 rounded-2xl border border-dashed border-slate-200 px-4 py-4 text-xs leading-relaxed text-slate-500">
              <p>{ollama?.installed ? 'Ollama 已安装，但本地服务没有响应。' : '没有检测到 Ollama。安装并启动后，这里会显示真实模型列表。'}</p>
              {ollama?.installed && (
                <button
                  onClick={() => void startOllama()}
                  disabled={startingOllama}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {startingOllama ? <Loader2 size={12} className="animate-spin" /> : null}
                  {startingOllama ? '正在启动…' : '启动 Ollama 服务'}
                </button>
              )}
            </div>
          )}

          <div className="mt-4 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-slate-500">任务使用</span>
              <button
                onClick={() => void useModel('local')}
                disabled={prefBusy || !selectedModel}
                className={`rounded-full px-3 py-1 text-[10px] font-medium ${settings.modelPreference === 'local' ? 'bg-emerald-600 text-white' : 'border border-slate-200 text-slate-600'} disabled:opacity-40`}
              >
                本地模型
              </button>
              <button
                onClick={() => void useModel('cloud')}
                disabled={prefBusy}
                className={`rounded-full px-3 py-1 text-[10px] font-medium ${settings.modelPreference === 'cloud' ? 'bg-blue-600 text-white' : 'border border-slate-200 text-slate-600'} disabled:opacity-40`}
              >
                云端模型
              </button>
              <span className="text-[10px] text-slate-400">
                当前：{settings.modelPreference === 'local' ? `本地 ${settings.localModel || selectedModel || ''}` : '云端'}
              </span>
            </div>

            <div className="mt-3 flex gap-2">
              <input
                value={pullName}
                onChange={(event) => setPullName(event.target.value)}
                placeholder="拉取模型，例如 qwen2.5:0.5b"
                disabled={pulling}
                className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-emerald-400 disabled:opacity-50"
              />
              <button
                onClick={() => void pull()}
                disabled={pulling || !pullName.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-medium text-white hover:bg-slate-900 disabled:opacity-40"
              >
                {pulling ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} 拉取
              </button>
              {pulling && (
                <button onClick={() => void cancelPull()} className="rounded-xl border border-slate-200 px-2 py-2 text-xs text-slate-500 hover:bg-slate-50">
                  取消
                </button>
              )}
            </div>
            {(pulling || pullStatus) && (
              <div className="mt-2">
                <div className="flex justify-between text-[10px] text-slate-500"><span>{pullStatus || '下载中'}</span><span>{pullPercent}%</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${pullPercent}%` }} />
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-700"><HardDrive size={18} /></span>
            <div>
              <h3 className="text-sm font-bold text-slate-900">本机硬件</h3>
              <p className="text-xs text-slate-500">真实检测；失败时显示未知，不编造</p>
            </div>
          </div>
          {hardware ? (
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between gap-3"><span className="text-slate-500">系统</span><span className="text-right font-medium text-slate-800">{hardware.os}</span></div>
              <div className="flex justify-between gap-3"><span className="text-slate-500">CPU</span><span className="text-right font-medium text-slate-800">{hardware.cpu}</span></div>
              <div className="flex justify-between gap-3"><span className="text-slate-500">核心 / 线程</span><span className="font-medium text-slate-800">{hardware.cores || '未知'} / {hardware.threads}</span></div>
              <div className="flex justify-between gap-3"><span className="text-slate-500">内存</span><span className="font-medium text-slate-800">{hardware.memoryGB} GB</span></div>
              <div className="flex justify-between gap-3"><span className="text-slate-500">磁盘</span><span className="font-medium text-slate-800">{hardware.diskFreeGB} GB 可用 / {hardware.diskTotalGB} GB</span></div>
              {hardware.gpus.length > 0 ? (
                hardware.gpus.map((gpu) => (
                  <div key={`${gpu.name}-${gpu.driver}`} className="flex justify-between gap-3">
                    <span className="text-slate-500">GPU</span>
                    <span className="text-right font-medium text-slate-800">{gpu.name} · {gpu.memoryMB} MB · {gpu.driver}</span>
                  </div>
                ))
              ) : (
                <div className="flex justify-between gap-3"><span className="text-slate-500">GPU</span><span className="text-slate-400">未检测到</span></div>
              )}
            </div>
          ) : (
            <p className="mt-3 text-xs text-slate-400">检测中…</p>
          )}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><Database size={18} /></span>
            <div>
              <h3 className="text-sm font-bold text-slate-900">图片 / 视频模型</h3>
              <p className="text-xs text-slate-500">Seedream / Seedance 接入点，真实调用尚未启用</p>
            </div>
          </div>
          <div className="mt-3 space-y-2 text-xs">
            <div className="flex justify-between gap-3"><span className="text-slate-500">Seedream</span><span className="text-right font-medium text-slate-800">{settings.seedreamModel || '未配置'}</span></div>
            <div className="flex justify-between gap-3"><span className="text-slate-500">Seedance</span><span className="text-right font-medium text-slate-800">{settings.seedanceModel || '未配置'}</span></div>
            <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
              <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" />
              当前不会自动调用付费图片/视频接口。没有真实接入时不会显示生成成功。
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">本地模型问答</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {ollama?.running
                ? ollama.models.length
                  ? '真实调用 Ollama，流式返回；断网时可用。'
                  : 'Ollama 已运行，但还没有模型，请先拉取一个本地模型。'
                : ollama?.installed
                  ? 'Ollama 已安装但服务未启动，本地模型暂时不可用。'
                  : '未检测到 Ollama，本地模型不可用。'}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
              ollama?.running && ollama.models.length
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            <Sparkles size={11} /> {ollama?.running ? (ollama.models.length ? '本地可用' : '无模型') : '未就绪'}
          </span>
        </div>
        <div className="mt-3 grid gap-3 lg:grid-cols-[220px_1fr]">
          <div className="space-y-2">
            <label className="block text-[11px] font-semibold text-slate-600">模型</label>
            <select
              value={selectedModel}
              onChange={(event) => setSelectedModel(event.target.value)}
              disabled={streaming}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-emerald-400 disabled:opacity-50"
            >
              {ollama?.models.map((model) => <option key={model.name} value={model.name}>{model.name}</option>)}
              {!ollama?.models.length && <option value="">没有可用模型</option>}
            </select>
            <p className="text-[10px] leading-relaxed text-slate-400">模型来自 Ollama `/api/tags`，不是静态列表。</p>
          </div>
          <div>
            <textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              rows={3}
              className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs leading-relaxed outline-none focus:border-emerald-400 focus:bg-white"
              placeholder="问本地模型一个问题…"
            />
            <div className="mt-2 flex gap-2">
              <button
                onClick={() => void send()}
                disabled={streaming || !selectedModel || !prompt.trim()}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
              >
                {streaming ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />} 发送
              </button>
              {streaming && (
                <button onClick={() => void cancel()} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50">
                  <Square size={12} /> 停止
                </button>
              )}
            </div>
            <div className="mt-3 min-h-[90px] rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
              {answer || (streaming ? '等待模型输出…' : '回答会显示在这里。')}
            </div>
          </div>
        </div>
      </section>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-[11px] leading-relaxed text-slate-500 shadow-card">
        <div className="flex items-center gap-1.5 font-semibold text-slate-700"><HardDrive size={14} /> 离线边界</div>
        <p className="mt-1">Ollama 本地服务在断网时可用；云端模型和联网搜索不可用。当前不会自动把本地文件或对话上传到云端。</p>
      </div>
    </div>
  )
}
