import { app } from 'electron'
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import type { MusicResult } from '../../shared/types'
import { addAuditLog, addTaskLog, getTask, setTaskStatus } from '../database'

const SR = 22050
const DURATION = 64
const BEAT = 1
const AUDIO_EXTENSIONS = new Set(['.wav', '.mp3', '.ogg', '.m4a'])

const NOTES: Record<string, number> = {
  A2: 110,
  E3: 164.81,
  A3: 220,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  G4: 392,
  A4: 440,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  G5: 783.99,
  A5: 880,
}

function addPluck(
  buffer: Float32Array,
  startSec: number,
  note: string,
  durationSec: number,
  amp: number,
  brightness = 1,
): void {
  const freq = NOTES[note] ?? NOTES.A3
  const start = Math.max(0, Math.floor(startSec * SR))
  const length = Math.min(Math.floor(durationSec * SR), buffer.length - start)
  if (length <= 0) return
  let phase = 0
  for (let i = 0; i < length; i += 1) {
    const t = i / SR
    const attack = 1 - Math.exp(-t * 180)
    const decay = Math.exp(-t * 3.2)
    const bend = 1 + 0.008 * Math.exp(-t * 18) - 0.003 * Math.min(1, t / 1.2)
    phase += (2 * Math.PI * freq * bend) / SR
    const body =
      Math.sin(phase) * 0.62 +
      Math.sin(phase * 2.01) * 0.22 * Math.exp(-t * 2.4) * brightness +
      Math.sin(phase * 3.02) * 0.12 * Math.exp(-t * 3.1) * brightness
    const noise = (Math.random() * 2 - 1) * 0.02 * Math.exp(-t * 80)
    buffer[start + i] += (body + noise) * amp * attack * decay
  }
}

function addXun(buffer: Float32Array, startSec: number, note: string, durationSec: number, amp: number): void {
  const freq = NOTES[note] ?? NOTES.A3
  const start = Math.max(0, Math.floor(startSec * SR))
  const length = Math.min(Math.floor(durationSec * SR), buffer.length - start)
  if (length <= 0) return
  let phase = 0
  for (let i = 0; i < length; i += 1) {
    const t = i / SR
    const attack = Math.min(1, t / 0.5)
    const release = Math.min(1, (durationSec - t) / 0.8)
    const env = Math.max(0, Math.min(attack, release))
    const vibrato = 1 + Math.sin(2 * Math.PI * 5.1 * t) * 0.004
    phase += (2 * Math.PI * freq * vibrato) / SR
    const breath = Math.sin(phase) * 0.8 + Math.sin(phase * 2) * 0.12
    const noise = (Math.random() * 2 - 1) * 0.018
    buffer[start + i] += (breath + noise) * amp * env
  }
}

function addPad(buffer: Float32Array, startSec: number, durationSec: number, amp: number): void {
  const start = Math.max(0, Math.floor(startSec * SR))
  const length = Math.min(Math.floor(durationSec * SR), buffer.length - start)
  if (length <= 0) return
  for (let i = 0; i < length; i += 1) {
    const t = i / SR
    const attack = Math.min(1, t / 2.5)
    const release = Math.min(1, (durationSec - t) / 3)
    const env = Math.max(0, Math.min(attack, release))
    const low = Math.sin(2 * Math.PI * 110 * t) * 0.5
    const fifth = Math.sin(2 * Math.PI * 164.81 * t + 0.3) * 0.3
    const air = Math.sin(2 * Math.PI * 220 * t + 1.1) * 0.08
    buffer[start + i] += (low + fifth + air) * amp * env
  }
}

function addBell(buffer: Float32Array, startSec: number, note: string, amp: number): void {
  const freq = NOTES[note] ?? NOTES.A5
  const start = Math.max(0, Math.floor(startSec * SR))
  const length = Math.min(Math.floor(2.2 * SR), buffer.length - start)
  for (let i = 0; i < length; i += 1) {
    const t = i / SR
    const env = Math.exp(-t * 3.6) * (1 - Math.exp(-t * 120))
    buffer[start + i] +=
      (Math.sin(2 * Math.PI * freq * t) * 0.7 + Math.sin(2 * Math.PI * freq * 2.4 * t) * 0.2) * amp * env
  }
}

function addSe(buffer: Float32Array, startSec: number, notes: string[], amp: number): void {
  notes.forEach((note, index) => {
    addPluck(buffer, startSec + index * 0.16, note, 3.4, amp * (1 - index * 0.08), 0.7)
  })
}

function applyReverb(buffer: Float32Array): void {
  const taps = [0.029, 0.043, 0.061, 0.089]
  for (const tap of taps) {
    const delay = Math.floor(tap * SR)
    for (let i = delay; i < buffer.length; i += 1) {
      buffer[i] += buffer[i - delay] * 0.2
    }
  }
}

function writeWav(samples: Float32Array): Buffer {
  const dataSize = samples.length * 2
  const buffer = Buffer.alloc(44 + dataSize)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + dataSize, 4)
  buffer.write('WAVE', 8)
  buffer.write('fmt ', 12)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(SR, 24)
  buffer.writeUInt32LE(SR * 2, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(dataSize, 40)
  for (let i = 0; i < samples.length; i += 1) {
    const value = Math.max(-1, Math.min(1, samples[i]))
    buffer.writeInt16LE(Math.round(value * 32767), 44 + i * 2)
  }
  return buffer
}

function compose(): Float32Array {
  const buffer = new Float32Array(SR * DURATION)
  addPad(buffer, 0, DURATION, 0.045)

  // 引子：埙
  addXun(buffer, 0.4, 'A4', 2.4, 0.1)
  addXun(buffer, 2.4, 'E4', 1.4, 0.08)
  addXun(buffer, 3.8, 'D4', 1.6, 0.075)
  addPluck(buffer, 1.2, 'A3', 4.2, 0.18)
  addPluck(buffer, 4.2, 'E4', 3.6, 0.12)

  const sections = [
    {
      start: 6,
      notes: [
        [0, 'A3', 2],
        [2, 'C4', 1],
        [3, 'D4', 1],
        [4, 'E4', 2],
        [6, 'D4', 1],
        [7, 'C4', 1],
        [8, 'A3', 3],
        [11, 'C4', 1],
        [12, 'D4', 2],
        [14, 'A3', 2],
      ] as Array<[number, string, number]>,
    },
    {
      start: 26,
      notes: [
        [0, 'E4', 2],
        [2, 'G4', 1],
        [3, 'A4', 1],
        [4, 'G4', 2],
        [6, 'E4', 1],
        [7, 'D4', 1],
        [8, 'C4', 3],
        [11, 'D4', 1],
        [12, 'E4', 2],
        [14, 'A3', 2],
      ] as Array<[number, string, number]>,
    },
    {
      start: 44,
      notes: [
        [0, 'A3', 1],
        [1, 'C4', 1],
        [2, 'D4', 2],
        [4, 'E4', 1],
        [5, 'G4', 1],
        [6, 'A4', 2],
        [8, 'G4', 1],
        [9, 'E4', 1],
        [10, 'D4', 2],
        [12, 'C4', 2],
        [14, 'A3', 3],
      ] as Array<[number, string, number]>,
    },
  ]

  for (const section of sections) {
    for (const [beat, note, duration] of section.notes) {
      addPluck(buffer, section.start + beat * BEAT, note, Math.min(4.4, duration * BEAT * 1.35), 0.26)
    }
    addSe(buffer, section.start, ['A3', 'C4', 'E4', 'A4'], 0.1)
    addSe(buffer, section.start + 8 * BEAT, ['G4', 'E4', 'D4', 'A3'], 0.08)
    addBell(buffer, section.start + 15.5 * BEAT, 'A5', 0.05)
  }

  // 间奏：埙与瑟
  addXun(buffer, 22, 'A4', 1.6, 0.09)
  addXun(buffer, 23.4, 'G4', 1.4, 0.075)
  addSe(buffer, 22.2, ['A3', 'C4', 'E4'], 0.075)
  addXun(buffer, 42, 'E4', 1.2, 0.08)
  addXun(buffer, 43, 'D4', 1.2, 0.075)
  addSe(buffer, 42.2, ['G4', 'E4', 'C4'], 0.07)

  // 尾声
  addPluck(buffer, 60, 'A3', 4.6, 0.22)
  addPluck(buffer, 60.8, 'E4', 3.8, 0.14)
  addPluck(buffer, 62, 'A2', 5.0, 0.16)

  applyReverb(buffer)

  // 母带：淡入淡出、软限幅、归一化
  let peak = 0
  for (let i = 0; i < buffer.length; i += 1) peak = Math.max(peak, Math.abs(buffer[i]))
  const gain = peak > 0 ? 0.88 / peak : 1
  const fadeIn = 1.2 * SR
  const fadeOut = 4 * SR
  for (let i = 0; i < buffer.length; i += 1) {
    let value = Math.tanh(buffer[i] * gain * 1.1)
    if (i < fadeIn) value *= i / fadeIn
    if (i > buffer.length - fadeOut) value *= (buffer.length - i) / fadeOut
    buffer[i] = value
  }
  return buffer
}

function workspaceRoot(): string {
  return join(app.getPath('userData'), 'workspace')
}

export function generateMusicForTask(
  taskId: string,
  options: { seconds?: number; mood?: string } = {},
): MusicResult {
  const task = getTask(taskId)
  if (!task) throw new Error('任务不存在')

  const directory = join(workspaceRoot(), taskId)
  mkdirSync(directory, { recursive: true })
  const filePath = join(directory, `music-${Date.now()}.wav`)
  const samples = compose()
  const wav = writeWav(samples)
  writeFileSync(filePath, wav)

  const dataUrl = `data:audio/wav;base64,${wav.toString('base64')}`
  const marker = `[[AUDIO:${filePath}]]`
  const baseResult = task.result.replace(/\n*\[\[AUDIO:[^\]]+\]\]\s*$/g, '').trimEnd()
  setTaskStatus(
    taskId,
    task.status === 'cancelled' ? 'cancelled' : task.status === 'completed' ? 'completed' : task.status,
    `${baseResult}\n\n${marker}`.trim(),
  )
  addTaskLog(taskId, 'info', `已生成配乐：${filePath}`)
  addAuditLog({
    taskId,
    actor: 'system',
    action: 'music.generate',
    target: filePath,
    params: options.mood ? options.mood.slice(0, 200) : '',
    approval: 'user',
    result: 'ok',
  })

  return {
    ok: true,
    path: filePath,
    dataUrl,
    durationSec: DURATION,
    size: wav.length,
  }
}

export function readAudioFile(pathArg: string): string {
  const workspace = resolve(workspaceRoot())
  const target = resolve(pathArg)
  if (!target.startsWith(workspace + sep)) throw new Error('只能读取 Agent OS 工作区内的音频')
  const ext = extname(target).toLowerCase()
  if (!AUDIO_EXTENSIONS.has(ext)) throw new Error('不支持的音频格式')
  const stat = statSync(target)
  if (!stat.isFile()) throw new Error('音频文件不存在')
  if (stat.size > 12 * 1024 * 1024) throw new Error('音频文件超过 12MB，不能在应用内播放')
  const buffer = readFileSync(target)
  const mime = ext === '.wav' ? 'audio/wav' : ext === '.mp3' ? 'audio/mpeg' : ext === '.ogg' ? 'audio/ogg' : 'audio/mp4'
  return `data:${mime};base64,${buffer.toString('base64')}`
}
