import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import type { SkillRunResult } from '../../shared/types'
import { runProcess } from '../local/processRunner'
import { addAuditLog, getSetting } from '../database'
import { isManagedSkillPath, readInstalledMeta, readSkillDetails } from './skillService'

const RUNNABLE = new Set(['.py', '.js', '.mjs', '.cjs', '.ps1', '.sh'])

const SECRET_ENV = /API[_-]?KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|AUTH|COOKIE|PRIVATE[_-]?KEY|OPENAI|DEEPSEEK|OPENROUTER|GEMINI|ANTHROPIC|AZURE|AWS|GITHUB|OPENCODE/i
const RISK_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /rm\s+-rf\s+[\/~]/i, label: '递归删除根目录' },
  { pattern: /Remove-Item\b[^\n]*-Recurse/i, label: 'PowerShell 递归删除' },
  { pattern: /del\s+\/[sfq]/i, label: '强制删除文件' },
  { pattern: /format\s+[a-z]:/i, label: '格式化磁盘' },
  { pattern: /shutdown(\.exe)?\b/i, label: '关机/重启系统' },
  { pattern: /taskkill\b/i, label: '终止系统进程' },
  { pattern: /reg\s+add\b/i, label: '修改注册表' },
  { pattern: /net\s+user\b/i, label: '修改系统账户' },
  { pattern: /DROP\s+(DATABASE|TABLE)/i, label: '删除数据库' },
  { pattern: /Invoke-Expression|\biex\b/i, label: '执行动态代码' },
]

function sanitizeEnv(): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value === undefined) continue
    if (SECRET_ENV.test(key)) continue
    env[key] = value
  }
  env.AGENT_OS_SANDBOX = '1'
  env.PYTHONIOENCODING = 'utf-8'
  return env
}

function scanScriptRisk(content: string): string[] {
  return RISK_PATTERNS.filter((item) => item.pattern.test(content)).map((item) => item.label)
}


function runnerFor(script: string): { command: string; prefix: string[] } {
  const ext = extname(script).toLowerCase()
  if (ext === '.py') return { command: process.env.AGENT_OS_PYTHON || 'python', prefix: [] }
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
    return { command: process.env.AGENT_OS_NODE || 'node', prefix: [] }
  }
  if (ext === '.ps1') {
    return {
      command: 'powershell.exe',
      prefix: ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File'],
    }
  }
  if (ext === '.sh') return { command: 'bash', prefix: [] }
  throw new Error(`暂不直接执行 ${ext || '无扩展名'} 脚本`)
}

export async function runSkillScript(
  skillPath: string,
  script: string,
  inputArgs: string[] = [],
  timeoutMs = 120000,
): Promise<SkillRunResult> {
  const details = readSkillDetails(skillPath)
  const profile = String(getSetting('security_profile') || 'standard')
  if (profile === 'readonly') {
    addAuditLog({ actor: 'system', action: 'skill.run', target: details.name, params: '', approval: 'none', result: 'blocked:readonly' })
    throw new Error('当前为只读安全模式，技能脚本不能运行。请到安全中心切换为更高权限。')
  }
  if (isManagedSkillPath(details.path)) {
    const meta = readInstalledMeta(details.path)
    if (meta && meta.enabled === false) throw new Error('该技能已停用，请先在技能市场启用')
  }
  const normalized = String(script ?? '').replace(/\\/g, '/')
  if (!details.scripts.includes(normalized)) {
    throw new Error('脚本不在该技能的目录清单中')
  }
  const target = resolve(details.path, normalized)
  const root = resolve(details.path)
  if (target !== root && !target.startsWith(root + sep)) {
    throw new Error('脚本路径越界')
  }
  if (!existsSync(target) || !statSync(target).isFile()) throw new Error('脚本文件不存在')
  if (!RUNNABLE.has(extname(target).toLowerCase())) {
    throw new Error('该脚本类型暂不支持直接执行')
  }
  const scriptContent = readFileSync(target, 'utf8').slice(0, 400000)
  const risks = scanScriptRisk(scriptContent)
  if (risks.length > 0 && profile !== 'developer' && profile !== 'full') {
    addAuditLog({ actor: 'system', action: 'skill.run', target: details.name, params: risks.join(','), approval: 'none', result: 'blocked:risk' })
    throw new Error(`标准安全模式已阻止高风险脚本：${risks.join('、')}。如确认可信，请切换到开发者模式。`)
  }
  const args = (Array.isArray(inputArgs) ? inputArgs : [])
    .map((arg) => String(arg))
    .slice(0, 40)
    .map((arg) => arg.slice(0, 2000))
  const timeout = Math.max(1000, Math.min(300000, Number(timeoutMs) || 120000))
  const runner = runnerFor(target)
  const commandArgs = [...runner.prefix, target, ...args]
  const started = Date.now()
  const result = await runProcess({
    command: runner.command,
    args: commandArgs,
    cwd: details.path,
    timeoutMs: timeout,
    maxOutput: 60000,
    env: sanitizeEnv(),
  })
  const durationMs = Date.now() - started
  const ok = result.exitCode === 0 && !result.timedOut && !result.cancelled
  addAuditLog({
    actor: 'user',
    action: 'skill.run',
    target: `${details.name}:${normalized}`,
    params: args.join(' ').slice(0, 2000),
    approval: 'user',
    result: ok
      ? `ok:profile=${profile}${risks.length ? `:warn=${risks.join(',')}` : ''}`
      : result.timedOut ? 'timeout' : `failed:${result.exitCode ?? 'unknown'}`,
  })
  return {
    ok,
    exitCode: result.exitCode,
    stdout: result.stdout,
    stderr: result.stderr,
    durationMs,
    command: [runner.command, ...commandArgs].join(' '),
    error: result.error,
  }
}
