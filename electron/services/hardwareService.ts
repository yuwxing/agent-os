import { execFileSync } from 'node:child_process'
import { statfsSync } from 'node:fs'
import os from 'node:os'
import type { HardwareGpu, HardwareInfo } from '../../shared/types'

function physicalCores(): number {
  try {
    const output = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', '(Get-CimInstance Win32_Processor | Select-Object -First 1).NumberOfCores'],
      { encoding: 'utf8', timeout: 5000, windowsHide: true },
    )
    const value = Number(output.trim())
    return Number.isFinite(value) && value > 0 ? value : 0
  } catch {
    return 0
  }
}

function gpus(): HardwareGpu[] {
  try {
    const output = execFileSync(
      'nvidia-smi',
      ['--query-gpu=name,memory.total,driver_version', '--format=csv,noheader'],
      { encoding: 'utf8', timeout: 5000, windowsHide: true },
    )
    return output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [name, memory, driver] = line.split(',').map((part) => part.trim())
        return { name, memoryMB: Number.parseInt(memory, 10) || 0, driver }
      })
  } catch {
    return []
  }
}

function disk(): { freeGB: number; totalGB: number } {
  try {
    const stats = statfsSync('C:\\')
    const blockSize = Number(stats.bsize)
    const free = Number(stats.bavail) * blockSize
    const total = Number(stats.blocks) * blockSize
    return {
      freeGB: Math.round((free / 1024 ** 3) * 10) / 10,
      totalGB: Math.round((total / 1024 ** 3) * 10) / 10,
    }
  } catch {
    return { freeGB: 0, totalGB: 0 }
  }
}

export function getHardwareInfo(): HardwareInfo {
  const cpu = os.cpus()[0]
  const diskInfo = disk()
  return {
    os: `${os.type()} ${os.release()} ${os.arch()}`,
    cpu: cpu?.model ?? '未知',
    cores: physicalCores(),
    threads: os.cpus().length,
    memoryGB: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
    gpus: gpus(),
    diskFreeGB: diskInfo.freeGB,
    diskTotalGB: diskInfo.totalGB,
    error: '',
  }
}
