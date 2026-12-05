import { existsSync, statSync } from 'node:fs'
import type { CreateTaskResult, PlanResult, Task, TaskStep, ToolRunResponse } from '../../shared/types'
import {
  addAuditLog,
  addTaskLog,
  createTaskRow,
  getTask,
  replaceTaskPlan,
  setStepStatus,
  setTaskFailed,
  setTaskStatus,
  updateTaskGoal,
} from '../database'
import type { ToolManifest } from '../../shared/types'
import { getLocalRuntime } from '../local/localRuntime'
import { listArtifacts } from '../local/repository'
import { completeChat, demoPlan, isLocalEndpoint, planTask } from './modelClient'
import { getModelConfig } from './settingsService'
import { extractUrls, readUrlText } from './webService'

async function enrichGoalWithLinks(taskId: string, goal: string): Promise<string> {
  if (goal.includes('【链接读取：')) return goal
  const urls = extractUrls(goal)
  if (urls.length === 0) return goal

  const sections: string[] = []
  for (const url of urls.slice(0, 2)) {
    const result = await readUrlText(url, { maxChars: 6000 })
    if (result.ok) {
      sections.push(`【链接读取：${url}】\n${result.text}`)
      addTaskLog(taskId, 'info', `已读取链接内容：${url}`)
      addAuditLog({
        taskId,
        actor: 'system',
        action: 'web.read-link',
        target: url,
        approval: 'not_required',
        result: 'ok',
      })
    } else {
      addTaskLog(taskId, 'warn', `链接读取失败（${url}）：${result.error ?? '未知原因'}`)
      addAuditLog({
        taskId,
        actor: 'system',
        action: 'web.read-link',
        target: url,
        approval: 'not_required',
        result: `failed: ${result.error ?? '未知原因'}`,
      })
    }
  }

  if (sections.length === 0) return goal
  const context = sections.join('\n\n').slice(0, 12000)
  return `${goal}\n\n---\n以下是从任务链接读取到的公开内容，供规划参考；如果与目标无关，请忽略。\n\n${context}`
}

async function planForTask(taskId: string, goal: string): Promise<CreateTaskResult> {
  const config = getModelConfig()
  const canUseModel = Boolean(config.apiKey) || isLocalEndpoint(config.baseUrl)

  if (!canUseModel) {
    const task = replaceTaskPlan(taskId, demoPlan(goal), 'demo', '演示模式')
    addAuditLog({
      taskId,
      actor: 'system',
      action: 'task.plan',
      target: goal,
      params: 'demo',
      approval: 'not_required',
      result: 'ok',
    })
    return { task }
  }

  let tools: ToolManifest[] = []
  try {
    tools = getLocalRuntime().listTools()
  } catch {
    tools = []
  }

  let plan: PlanResult
  try {
    plan = await planTask(goal, config, tools)
  } catch (error) {
    const current = getTask(taskId)
    if (!current) throw error
    if (current.status !== 'planning') return { task: current }
    const message = error instanceof Error ? error.message : '模型调用失败'
    const task = replaceTaskPlan(taskId, demoPlan(goal), 'demo_fallback', config.model, `模型调用失败：${message}`)
    addAuditLog({
      taskId,
      actor: 'system',
      action: 'task.plan',
      target: goal,
      params: config.model,
      approval: 'not_required',
      result: 'fallback_to_demo',
    })
    return { task, warning: `模型调用失败：${message}。已改用演示计划，未执行任何真实操作。` }
  }

  const current = getTask(taskId)
  if (!current) throw new Error('任务不存在')
  if (current.status !== 'planning') return { task: current }
  const task = replaceTaskPlan(taskId, plan, 'ai', config.model)
  addAuditLog({
    taskId,
    actor: 'system',
    action: 'task.plan',
    target: goal,
    params: config.model,
    approval: 'not_required',
    result: 'ok',
  })
  return { task }
}

export async function createTask(goal: string): Promise<CreateTaskResult> {
  const text = String(goal ?? '').trim()
  if (text.length < 2) throw new Error('请至少输入 2 个字符的任务目标')
  if (text.length > 4000) throw new Error('任务目标不能超过 4000 个字符')

  const task = createTaskRow(text)
  addAuditLog({
    taskId: task.id,
    actor: 'user',
    action: 'task.create',
    target: text,
    result: 'ok',
  })
  const enriched = await enrichGoalWithLinks(task.id, text)
  if (enriched !== text) updateTaskGoal(task.id, enriched)
  return planForTask(task.id, enriched)
}

export async function replanTask(id: string): Promise<CreateTaskResult> {
  const task = getTask(id)
  if (!task) throw new Error('任务不存在')
  if (task.status === 'completed' || task.status === 'cancelled') {
    throw new Error('已完成或已取消的任务不能重新规划')
  }
  setTaskStatus(id, 'planning')
  addTaskLog(id, 'info', '重新生成计划。')
  const enriched = await enrichGoalWithLinks(id, task.goal)
  if (enriched !== task.goal) updateTaskGoal(id, enriched)
  return planForTask(id, enriched)
}

export function approveTask(id: string): Task {
  const task = getTask(id)
  if (!task) throw new Error('任务不存在')
  if (task.status !== 'awaiting_approval') throw new Error('当前任务不在待确认状态')

  const updated = setTaskStatus(id, 'running')
  const first = updated.steps.find((step) => step.status === 'pending')
  if (first) setStepStatus(id, first.id, 'running')
  const toolSteps = updated.steps.filter((step) => step.kind === 'tool')
  addTaskLog(id, 'info', '你批准了计划，任务开始执行。')
  if (toolSteps.length > 0) {
    addTaskLog(id, 'info', `计划中的 ${toolSteps.length} 个工具步骤已随计划批准。`)
  }
  addAuditLog({
    taskId: id,
    actor: 'user',
    action: 'task.approve',
    target: task.title,
    approval: 'user',
    result: 'ok',
  })
  return getTask(id) as Task
}

export function completeStep(taskId: string, stepId: string): Task {
  const task = getTask(taskId)
  if (!task) throw new Error('任务不存在')
  if (task.status !== 'running') throw new Error('请先批准任务计划')

  const step = task.steps.find((item) => item.id === stepId)
  if (!step) throw new Error('步骤不存在')
  if (step.status === 'completed') return task

  setStepStatus(taskId, stepId, 'completed', `${step.agent}已完成：${step.title}。`)
  addTaskLog(taskId, 'info', `步骤完成：${step.title}`)
  addAuditLog({
    taskId,
    actor: 'user',
    action: 'task.step.complete',
    target: step.title,
    approval: 'manual',
    result: 'ok',
  })

  const after = getTask(taskId) as Task
  const next = after.steps.find((item) => item.status === 'pending')
  if (next) {
    setStepStatus(taskId, next.id, 'running')
    return getTask(taskId) as Task
  }

  const allDone = after.steps.every((item) => item.status === 'completed')
  if (allDone) {
    setTaskStatus(taskId, 'completed', '全部步骤已完成，等待你查看结果。')
    addTaskLog(taskId, 'info', '全部步骤完成，任务收尾。')
  }
  return getTask(taskId) as Task
}

function buildStepMessages(task: Task, step: TaskStep) {
  const previous = task.steps
    .filter((item) => item.status === 'completed' && item.result)
    .map((item) => `【${item.title}｜${item.agent}】\n${item.result}`)
    .join('\n\n')
  const isFinal = step.id === task.steps[task.steps.length - 1]?.id
  const needsCode = step.agent === '程序员' && /脚本|代码|运行|绘制|图片/.test(step.title)
  const needsCheck = isFinal && /检查|效果|调整/.test(step.title)
  const system = [
    `你是 Agent OS 的${step.agent}。`,
    `用户目标：${task.goal}`,
    '已经完成的内容：',
    previous || '（暂无）',
    `当前步骤：${step.title}`,
    '请直接输出可交付的中文内容，不要输出 JSON，不要解释你正在做什么。',
    '如果缺少事实信息，请明确写“待补充”，不要编造。',
    '不要声称执行了未授权的文件、命令或系统操作。',
    needsCode
      ? '只输出一个 ```python 代码块，不要写解释，不要给多个方案。脚本必须完整可运行、不超过 120 行，使用 PIL/Pillow 保存 PNG 到当前目录并自动退出；不要使用 tkinter，不要打开浏览器或阻塞窗口。'
      : '',
    needsCheck
      ? '如果当前目录已有生成图片，请输出一个简短的 ```python 代码块，用 PIL 打开当前目录最新的 PNG，检查尺寸和颜色数量并 print 结果；不要写长篇静态分析，不要假设你已经看到了画面。'
      : '',
    isFinal && !needsCheck
      ? '这是最后一步：请基于以上内容输出最终成稿，标题清晰、分段合理，适合直接提交。'
      : '',
  ]
    .filter(Boolean)
    .join('\n')

  return [
    { role: 'system' as const, content: system },
    { role: 'user' as const, content: `请完成步骤「${step.title}」。` },
  ]
}

function demoStepResult(task: Task, step: TaskStep, index: number): string {
  const lines = [
    `（演示模式）${step.agent}的步骤说明：${step.title}`,
    '未配置 API Key，本步骤没有调用模型，因此没有生成真实正文。',
    '配置模型后，点击“用 AI 重新生成结果”即可得到实际内容。',
  ]
  if (index === task.steps.length - 1) {
    lines.push('最终成稿会在真实执行后显示在这里。')
  }
  return lines.join('\n')
}

function toolDataText(data: unknown): string {
  if (!data || typeof data !== 'object') return ''
  const text = (data as { text?: unknown }).text
  if (typeof text === 'string' && text.trim()) return text
  try {
    const json = JSON.stringify(data, null, 2)
    return json.length <= 6000 ? json : ''
  } catch {
    return ''
  }
}

function verifyTaskResult(task: Task): { ok: boolean; message: string } {
  const incomplete = task.steps.filter((step) => step.status !== 'completed')
  if (incomplete.length > 0) {
    return { ok: false, message: `还有 ${incomplete.length} 个步骤未完成` }
  }
  const empty = task.steps.filter((step) => step.kind === 'text' && !step.result.trim())
  if (empty.length > 0) {
    return { ok: false, message: `有 ${empty.length} 个文本步骤没有输出` }
  }
  if (task.mode !== 'ai') {
    return { ok: true, message: '演示模式：未调用真实模型，结果仅供预览' }
  }

  const artifacts = listArtifacts(500).filter((artifact) => artifact.taskId === task.id)
  const tools = new Map(getLocalRuntime().listTools().map((tool) => [tool.toolId, tool]))
  const expectsArtifact = task.steps.some((step) => tools.get(step.toolId)?.producesArtifacts)
  if (expectsArtifact && artifacts.length === 0) {
    return { ok: false, message: '工具步骤声称成功，但没有找到成果文件' }
  }
  for (const artifact of artifacts) {
    if (!existsSync(artifact.path)) {
      return { ok: false, message: `成果文件不存在：${artifact.path}` }
    }
    try {
      if (statSync(artifact.path).size <= 0) {
        return { ok: false, message: `成果文件为空：${artifact.path}` }
      }
    } catch {
      return { ok: false, message: `成果文件无法读取：${artifact.path}` }
    }
  }
  return {
    ok: true,
    message: artifacts.length > 0
      ? `结构校验通过；${artifacts.length} 个成果文件存在且非空；语义正确性仍需人工复核`
      : '结构校验通过；语义正确性仍需人工复核',
  }
}

export async function executeTask(id: string): Promise<Task> {
  const initial = getTask(id)
  if (!initial) throw new Error('任务不存在')
  if (initial.status === 'awaiting_approval') throw new Error('请先批准任务计划')
  if (initial.status === 'completed' || initial.status === 'cancelled') return initial
  if (initial.status === 'planning') throw new Error('任务仍在规划中')
  if (initial.steps.length === 0) throw new Error('任务没有可执行步骤，请先重新规划')

  if (initial.status === 'failed') {
    setTaskStatus(id, 'running')
  }

  const config = getModelConfig()
  const canUseModel = Boolean(config.apiKey) || isLocalEndpoint(config.baseUrl)
  const hasToolSteps = initial.steps.some((step) => step.kind === 'tool')
  addTaskLog(
    id,
    'info',
    canUseModel
      ? `开始执行计划（${config.model}${hasToolSteps ? '，含工具步骤' : ''}）。`
      : '开始演示执行（未配置 API Key）。',
  )

  const steps = initial.steps
  for (let index = 0; index < steps.length; index += 1) {
    const latest = getTask(id)
    if (!latest) throw new Error('任务不存在')
    if (latest.status === 'cancelled') return latest
    const step = latest.steps[index]
    if (!step || step.status === 'completed') continue

    setStepStatus(id, step.id, 'running')
    addTaskLog(id, 'info', `${step.agent}开始：${step.title}`)

    if (step.kind === 'tool' && step.toolId) {
      addTaskLog(id, 'info', `${step.agent}开始调用工具：${step.toolId}`)
      try {
        let response: ToolRunResponse | null = null
        for (let attempt = 1; attempt <= 3; attempt += 1) {
          response = await getLocalRuntime().runTool(step.toolId, step.toolInput, true, {
            taskId: id,
            stepId: step.id,
          })
          if (response.result.ok) break
          const current = getTask(id)
          if (current?.status === 'cancelled') return current
          const retryable = response.result.error?.retryable === true
          if (!retryable || attempt === 3) break
          addTaskLog(
            id,
            'warn',
            `工具失败，准备第 ${attempt + 1} 次重试：${response.result.error?.message ?? response.result.summary}`,
          )
          await new Promise((resolve) => setTimeout(resolve, attempt * 1000))
        }
        if (!response) throw new Error('工具没有返回结果')
        const after = getTask(id)
        if (!after) throw new Error('任务不存在')
        if (after.status === 'cancelled') return after
        if (!response.result.ok) {
          const message = response.result.error?.message ?? response.result.summary
          setStepStatus(id, step.id, 'failed', response.result.summary, message)
          setTaskFailed(id, `${step.title} 工具执行失败：${message}`)
          return getTask(id) as Task
        }
        const artifacts = (response.result.artifacts ?? [])
          .map((artifact) => artifact.path)
          .filter((path) => !response.result.summary.includes(path))
          .join('\n')
        const detail = toolDataText(response.result.data)
        setStepStatus(
          id,
          step.id,
          'completed',
          `${response.result.summary}${detail ? `\n\n${detail}` : ''}${artifacts ? `\n\n成果文件：\n${artifacts}` : ''}`,
        )
        addTaskLog(id, 'info', `工具完成：${step.toolId}`)
        continue
      } catch (error) {
        const after = getTask(id)
        if (after?.status === 'cancelled') return after
        const message = error instanceof Error ? error.message : '工具执行失败'
        setStepStatus(id, step.id, 'failed', '', message)
        setTaskFailed(id, `${step.title} 工具执行失败：${message}`)
        return getTask(id) as Task
      }
    }

    try {
      const needsCode = step.agent === '程序员' && /脚本|代码|运行|绘制|图片/.test(step.title)
      const maxTokens = needsCode ? Math.max(config.maxTokens, 4096) : config.maxTokens
      const output = canUseModel
        ? await completeChat(config, buildStepMessages(latest, step), maxTokens, 120000)
        : demoStepResult(latest, step, index)

      const after = getTask(id)
      if (!after) throw new Error('任务不存在')
      if (after.status === 'cancelled') return after

      setStepStatus(id, step.id, 'completed', output.trim())
      addTaskLog(id, 'info', `${step.agent}完成：${step.title}`)
      addAuditLog({
        taskId: id,
        actor: canUseModel ? 'model' : 'system',
        action: 'task.step.execute',
        target: step.title,
        params: canUseModel ? config.model : 'demo',
        approval: 'task_approved',
        result: 'ok',
      })
    } catch (error) {
      const after = getTask(id)
      if (after?.status === 'cancelled') return after
      const message = error instanceof Error ? error.message : '步骤执行失败'
      setStepStatus(id, step.id, 'failed', '', message)
      setTaskFailed(id, `${step.title} 执行失败：${message}`)
      addAuditLog({
        taskId: id,
        actor: 'system',
        action: 'task.step.execute',
        target: step.title,
        params: canUseModel ? config.model : 'demo',
        approval: 'task_approved',
        result: `failed: ${message}`,
      })
      return getTask(id) as Task
    }
  }

  const finalTask = getTask(id) as Task
  const verification = verifyTaskResult(finalTask)
  if (!verification.ok) {
    setTaskFailed(id, `结果校验失败：${verification.message}`)
    addTaskLog(id, 'error', `结果校验失败：${verification.message}`)
    addAuditLog({
      taskId: id,
      actor: 'system',
      action: 'task.verify',
      target: finalTask.title,
      approval: 'not_required',
      result: `failed: ${verification.message}`,
    })
    return getTask(id) as Task
  }
  const lastResult = finalTask.steps[finalTask.steps.length - 1]?.result?.trim() ?? ''
  const combined = finalTask.steps
    .map((step, index) => `${index + 1}. ${step.title}\n${step.result}`)
    .join('\n\n')
  setTaskStatus(id, 'completed', `${lastResult || combined}\n\n自动校验：${verification.message}`)
  addTaskLog(id, 'info', '全部步骤执行完成，结果已保存。')
  addTaskLog(id, 'info', `自动校验：${verification.message}`)
  addAuditLog({
    taskId: id,
    actor: 'system',
    action: 'task.verify',
    target: finalTask.title,
    approval: 'not_required',
    result: 'ok',
  })
  addAuditLog({
    taskId: id,
    actor: 'system',
    action: 'task.complete',
    target: finalTask.title,
    approval: 'task_approved',
    result: 'ok',
  })
  return getTask(id) as Task
}

export async function regenerateTask(id: string): Promise<Task> {
  const task = getTask(id)
  if (!task) throw new Error('任务不存在')
  if (task.status === 'planning' || task.status === 'running') {
    throw new Error('任务正在执行中，请等待完成或先取消')
  }
  if (task.steps.length === 0) throw new Error('任务没有可执行步骤，请先重新规划')

  for (const step of task.steps) {
    setStepStatus(id, step.id, 'pending', '', '')
  }
  setTaskStatus(id, 'running')
  addTaskLog(id, 'info', '重新执行任务，开始生成结果。')
  return executeTask(id)
}

export function setTaskGoal(id: string, goal: string): Task {
  const text = String(goal ?? '').trim()
  if (text.length < 2) throw new Error('任务目标至少需要 2 个字符')
  if (text.length > 12000) throw new Error('任务目标不能超过 12000 个字符')
  const task = getTask(id)
  if (!task) throw new Error('任务不存在')
  if (task.status === 'planning' || task.status === 'running') {
    throw new Error('任务执行中不能修改目标')
  }
  return updateTaskGoal(id, text)
}

export function cancelTask(id: string): Task {
  const task = getTask(id)
  if (!task) throw new Error('任务不存在')
  if (task.status === 'completed') throw new Error('已完成的任务不能取消')
  if (task.status === 'cancelled') return task

  setTaskStatus(id, 'cancelled')
  addTaskLog(id, 'warn', '任务已取消。')
  addAuditLog({
    taskId: id,
    actor: 'user',
    action: 'task.cancel',
    target: task.title,
    approval: 'user',
    result: 'cancelled',
  })
  return getTask(id) as Task
}
