import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Loader2,
  Network,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import type { MeshDevice, MeshTaskResult } from '../lib/types'
import { errorMessage, getBridge } from '../lib/api'

function timeText(value: string): string {
  if (!value) return '未知'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN')
}

export function MeshPage() {
  const [devices, setDevices] = useState<MeshDevice[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [showPair, setShowPair] = useState(false)
  const [pairing, setPairing] = useState(false)
  const [form, setForm] = useState({ name: '家庭服务器', url: 'http://127.0.0.1:47831', secret: '' })
  const [result, setResult] = useState<MeshTaskResult | null>(null)

  async function refresh(network = false) {
    setLoading(true)
    setError('')
    try {
      setDevices(await getBridge().meshDevices(network))
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refresh(false)
  }, [])

  async function pair() {
    if (!form.url.trim() || !form.secret.trim()) {
      setError('请填写设备地址和配对密钥')
      return
    }
    setPairing(true)
    setError('')
    try {
      await getBridge().pairMeshDevice({
        url: form.url.trim(),
        name: form.name.trim(),
        secret: form.secret.trim(),
      })
      setShowPair(false)
      setForm((current) => ({ ...current, secret: '' }))
      await refresh(false)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setPairing(false)
    }
  }

  async function run(device: MeshDevice, type: string) {
    setBusy(`${device.id}:${type}`)
    setError('')
    setResult(null)
    try {
      const next = await getBridge().runMeshTask(
        device.id,
        type,
        type === 'llm.chat'
          ? { model: device.models[0] || '', prompt: '只回复：家庭服务器已连接' }
          : {},
      )
      setResult(next)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy('')
    }
  }

  async function toggle(device: MeshDevice) {
    try {
      await getBridge().setMeshDeviceEnabled(device.id, !device.enabled)
      await refresh(false)
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  async function remove(device: MeshDevice) {
    if (!window.confirm(`移除设备「${device.name}」？不会删除设备上的文件。`)) return
    try {
      await getBridge().removeMeshDevice(device.id)
      await refresh(false)
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">设备网络</h2>
          <p className="text-sm text-slate-500">本机 + 局域网节点；真实心跳、能力和任务结果，不伪造在线状态。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowPair(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Plus size={14} /> 添加设备
          </button>
          <button
            onClick={() => void refresh(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:border-emerald-300 disabled:opacity-40"
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} 刷新/心跳
          </button>
        </div>
      </div>

      {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
      {result && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          <p className="font-semibold">{result.status === 'succeeded' ? '任务成功' : '任务失败'} · {result.type}</p>
          <p className="mt-1 whitespace-pre-wrap break-all">{result.result || result.error || result.summary}</p>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        {devices.map((device) => (
          <section key={device.id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className={`flex h-10 w-10 items-center justify-center rounded-2xl ${device.online ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                  {device.platform === 'windows' ? <Cpu size={18} /> : <Server size={18} />}
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{device.name}</h3>
                  <p className="text-[11px] text-slate-500">{device.platform} · {device.hostname || '未知主机'}</p>
                </div>
              </div>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold ${device.online ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                {device.online ? <Wifi size={11} /> : <WifiOff size={11} />}
                {device.online ? '在线' : '离线'}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-500">
              <div className="rounded-xl bg-slate-50 px-3 py-2">CPU：{device.hardware.cpu || '未知'}</div>
              <div className="rounded-xl bg-slate-50 px-3 py-2">内存：{device.hardware.memoryGB || 0} GB</div>
              <div className="rounded-xl bg-slate-50 px-3 py-2">核心/线程：{device.hardware.cores || 0}/{device.hardware.threads || 0}</div>
              <div className="rounded-xl bg-slate-50 px-3 py-2">GPU：{device.hardware.gpus.join('、') || '未上报'}</div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {device.capabilities.map((cap) => (
                <span key={cap} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">{cap}</span>
              ))}
              {device.capabilities.length === 0 && <span className="text-[10px] text-slate-400">未上报能力</span>}
            </div>
            <p className="mt-2 truncate text-[10px] text-slate-400">模型：{device.models.join('、') || '无'} · 最近心跳：{timeText(device.lastSeen)}</p>
            <p className="truncate text-[10px] text-slate-400">地址：{device.local ? '本机节点' : device.url}</p>
            {device.error && <p className="mt-2 text-[10px] text-rose-600">{device.error}</p>}

            <div className="mt-3 flex flex-wrap gap-2">
              {device.enabled && device.online && (
                <>
                  <button onClick={() => void run(device, 'ping')} disabled={Boolean(busy)} className="rounded-full border border-slate-200 px-3 py-1.5 text-[11px] text-slate-600 hover:border-emerald-300 disabled:opacity-40">
                    {busy === `${device.id}:ping` ? '执行中…' : 'Ping'}
                  </button>
                  <button onClick={() => void run(device, 'model.list')} disabled={Boolean(busy)} className="rounded-full border border-slate-200 px-3 py-1.5 text-[11px] text-slate-600 hover:border-emerald-300 disabled:opacity-40">
                    查询模型
                  </button>
                  {!device.local && device.models.length > 0 && (
                    <button onClick={() => void run(device, 'llm.chat')} disabled={Boolean(busy)} className="rounded-full border border-slate-200 px-3 py-1.5 text-[11px] text-slate-600 hover:border-emerald-300 disabled:opacity-40">
                      远程问答
                    </button>
                  )}
                </>
              )}
              {!device.local && (
                <button onClick={() => void toggle(device)} className="rounded-full border border-slate-200 px-3 py-1.5 text-[11px] text-slate-500 hover:border-amber-300">
                  {device.enabled ? '暂停' : '启用'}
                </button>
              )}
              {!device.local && (
                <button onClick={() => void remove(device)} className="rounded-full p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          </section>
        ))}
        {!loading && devices.length === 0 && <p className="text-xs text-slate-400">还没有设备。</p>}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-[11px] leading-relaxed text-slate-500 shadow-card">
        <div className="flex items-center gap-1.5 font-semibold text-slate-700"><ShieldCheck size={14} /> 第一阶段边界</div>
        <p className="mt-1">仅支持本机或局域网地址，设备必须持有配对密钥；不开放公网、不共享磁盘、不发送 API Key/Cookie。家庭服务器节点通过 `MESH_SECRET` 启动。</p>
      </div>

      {showPair && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">添加局域网设备</h3>
                <p className="mt-0.5 text-xs text-slate-500">家庭服务器先运行 Node，并设置 MESH_SECRET。</p>
              </div>
              <button onClick={() => setShowPair(false)} className="rounded-full p-1 text-slate-400 hover:bg-slate-100"><X size={15} /></button>
            </div>
            <div className="mt-4 space-y-3">
              <label className="block text-xs font-semibold text-slate-600">设备名称
                <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-400" />
              </label>
              <label className="block text-xs font-semibold text-slate-600">设备地址
                <input value={form.url} onChange={(event) => setForm({ ...form, url: event.target.value })} placeholder="http://192.168.1.10:47831" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-400" />
              </label>
              <label className="block text-xs font-semibold text-slate-600">配对密钥
                <input type="password" value={form.secret} onChange={(event) => setForm({ ...form, secret: event.target.value })} placeholder="与 MESH_SECRET 相同" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-400" />
              </label>
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">密钥只加密保存在本机，不会发给其他设备；第一阶段只允许局域网/本机地址。</p>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setShowPair(false)} className="rounded-full px-3 py-1.5 text-xs text-slate-500">取消</button>
              <button onClick={() => void pair()} disabled={pairing} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-40">
                {pairing ? <Loader2 size={13} className="animate-spin" /> : null} 连接设备
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
