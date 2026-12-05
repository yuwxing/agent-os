import { existsSync, statSync, writeFileSync, readFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import type { ToolManifest, ToolResult } from '../../../shared/types'
import { OFFICE_HELPER_SCRIPT } from '../helpers/officeHelperScript'
import type { PathPolicy } from '../pathPolicy'
import { runProcess, type ProcessOptions, type ProcessResult } from '../processRunner'
import type { AdapterContext, LocalAdapter } from '../types'

const WORD_EXTENSIONS = new Set(['.docx', '.doc', '.dotx', '.dot', '.rtf'])
const EXCEL_EXTENSIONS = new Set(['.xlsx', '.xls', '.xlsm', '.xlsb'])
const PPT_EXTENSIONS = new Set(['.pptx', '.ppt', '.ppsx', '.potx'])

const TOOLS: ToolManifest[] = [
  {
    toolId: 'office.word.create',
    appId: 'office',
    name: 'Word 新建文档',
    description: '用 Microsoft Word 新建一个 .docx 文档，输出到 Agent OS 工作区。',
    category: 'office',
    permissionLevel: 2,
    sideEffects: ['write', 'process'],
    requiresApproval: true,
    timeoutMs: 180000,
    producesArtifacts: true,
    supportsProgress: true,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        content: { type: 'string' },
        outputName: { type: 'string' },
      },
      required: ['content'],
    },
  },
  {
    toolId: 'office.word.fill-template',
    appId: 'office',
    name: 'Word 填模板',
    description: '打开 Word 模板，替换指定占位符并另存为新文档。',
    category: 'office',
    permissionLevel: 2,
    sideEffects: ['read', 'write', 'process'],
    requiresApproval: true,
    timeoutMs: 180000,
    producesArtifacts: true,
    supportsProgress: true,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: {
        template: { type: 'string' },
        replacements: { type: 'object' },
        outputName: { type: 'string' },
      },
      required: ['template', 'replacements'],
    },
  },
  {
    toolId: 'office.word.export-pdf',
    appId: 'office',
    name: 'Word 转 PDF',
    description: '用 Microsoft Word 把文档导出为 PDF。',
    category: 'office',
    permissionLevel: 2,
    sideEffects: ['read', 'write', 'process'],
    requiresApproval: true,
    timeoutMs: 180000,
    producesArtifacts: true,
    supportsProgress: true,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: { file: { type: 'string' }, outputName: { type: 'string' } },
      required: ['file'],
    },
  },
  {
    toolId: 'office.excel.create',
    appId: 'office',
    name: 'Excel 新建表格',
    description: '用 Microsoft Excel 从二维数组新建 .xlsx 表格。',
    category: 'office',
    permissionLevel: 2,
    sideEffects: ['write', 'process'],
    requiresApproval: true,
    timeoutMs: 180000,
    producesArtifacts: true,
    supportsProgress: true,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: {
        sheetName: { type: 'string' },
        rows: { type: 'array' },
        outputName: { type: 'string' },
      },
      required: ['rows'],
    },
  },
  {
    toolId: 'office.excel.read-range',
    appId: 'office',
    name: 'Excel 读取表格',
    description: '用 Microsoft Excel 只读打开表格，返回 UsedRange 内容。',
    category: 'office',
    permissionLevel: 1,
    sideEffects: ['read', 'process'],
    requiresApproval: false,
    timeoutMs: 180000,
    producesArtifacts: false,
    supportsProgress: false,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: { file: { type: 'string' }, sheet: { type: 'string' } },
      required: ['file'],
    },
  },
  {
    toolId: 'office.ppt.create',
    appId: 'office',
    name: 'PowerPoint 新建设计演示',
    description: '用内置设计器（python-pptx）生成 16:9 设计版 PPTX，可选主题。',
    category: 'office',
    permissionLevel: 2,
    sideEffects: ['write', 'process'],
    requiresApproval: true,
    timeoutMs: 180000,
    producesArtifacts: true,
    supportsProgress: true,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        subtitle: { type: 'string' },
        theme: { type: 'string', enum: ['jade', 'ink', 'blue', 'sand'] },
        slides: { type: 'array' },
        outputName: { type: 'string' },
      },
      required: ['title', 'slides'],
    },
  },
  {
    toolId: 'office.ppt.export-pdf',
    appId: 'office',
    name: 'PowerPoint 转 PDF',
    description: '用 Microsoft PowerPoint 把演示文稿导出为 PDF。',
    category: 'office',
    permissionLevel: 2,
    sideEffects: ['read', 'write', 'process'],
    requiresApproval: true,
    timeoutMs: 180000,
    producesArtifacts: true,
    supportsProgress: true,
    supportsCancel: true,
    inputSchema: {
      type: 'object',
      properties: { file: { type: 'string' }, outputName: { type: 'string' } },
      required: ['file'],
    },
  },
]

interface OfficeResponse {
  ok: boolean
  data?: { output?: string; rows?: string[][]; sheet?: string }
  error?: string
  trace?: string
}

function safeName(value: unknown, fallback: string, extension: string): string {
  const raw = String(value ?? '').trim()
  if (!raw) return fallback
  const name = basename(raw)
  return extname(name) ? name : `${name}${extension}`
}

export class OfficeAdapter implements LocalAdapter {
  readonly appId = 'office'

  constructor(
    private policy: () => PathPolicy,
    private runner: (options: ProcessOptions) => Promise<ProcessResult> = runProcess,
    private python = process.env.AGENT_OS_PYTHON || 'python',
  ) {}

  tools(): ToolManifest[] {
    return TOOLS
  }

  async execute(
    toolId: string,
    input: Record<string, unknown>,
    ctx: AdapterContext,
  ): Promise<ToolResult> {
    const policy = this.policy()
    ctx.progress(10, '正在准备 Office 调用')
    const stamp = Date.now()

    if (toolId === 'office.word.create') {
      const content = String(input.content ?? '')
      if (!content.trim()) throw new Error('文档内容不能为空')
      const output = join(
        ctx.workspace,
        safeName(input.outputName, `word-${stamp}.docx`, '.docx'),
      )
      const data = await this.runOffice(ctx, 'word_create', {
        title: String(input.title ?? ''),
        content,
        output,
      })
      return this.artifactResult(ctx, data, 'Word 文档已生成')
    }

    if (toolId === 'office.word.fill-template') {
      const template = this.requireFile(policy, input.template, WORD_EXTENSIONS)
      const replacements =
        input.replacements && typeof input.replacements === 'object'
          ? (input.replacements as Record<string, unknown>)
          : {}
      const output = join(
        ctx.workspace,
        safeName(input.outputName, `${basename(template, extname(template))}-filled.docx`, '.docx'),
      )
      const data = await this.runOffice(ctx, 'word_fill', {
        template,
        replacements,
        output,
      })
      return this.artifactResult(ctx, data, 'Word 模板已填充')
    }

    if (toolId === 'office.word.export-pdf') {
      const file = this.requireFile(policy, input.file, WORD_EXTENSIONS)
      const output = join(
        ctx.workspace,
        safeName(input.outputName, `${basename(file, extname(file))}.pdf`, '.pdf'),
      )
      const data = await this.runOffice(ctx, 'word_pdf', { file, output })
      return this.artifactResult(ctx, data, 'Word 已导出 PDF')
    }

    if (toolId === 'office.excel.create') {
      const rows = Array.isArray(input.rows) ? input.rows : []
      if (rows.length === 0) throw new Error('表格至少需要一行数据')
      const normalized = rows.map((row) =>
        Array.isArray(row) ? row.map((value) => (value === null ? '' : value)) : [row],
      )
      const output = join(
        ctx.workspace,
        safeName(input.outputName, `excel-${stamp}.xlsx`, '.xlsx'),
      )
      const data = await this.runOffice(ctx, 'excel_create', {
        sheetName: String(input.sheetName ?? 'Sheet1'),
        rows: normalized,
        output,
      })
      return this.artifactResult(ctx, data, 'Excel 表格已生成')
    }

    if (toolId === 'office.excel.read-range') {
      const file = this.requireFile(policy, input.file, EXCEL_EXTENSIONS)
      const data = await this.runOffice(ctx, 'excel_read', {
        file,
        sheet: String(input.sheet ?? ''),
      })
      const rows = data.rows ?? []
      return {
        ok: true,
        summary: `已读取 ${rows.length} 行${data.sheet ? `（${data.sheet}）` : ''}`,
        data: { sheet: data.sheet ?? '', rows },
      }
    }

    if (toolId === 'office.ppt.create') {
      const title = String(input.title ?? '').trim()
      if (!title) throw new Error('演示标题不能为空')
      const slides = Array.isArray(input.slides) ? input.slides : []
      const output = join(
        ctx.workspace,
        safeName(input.outputName, `ppt-${stamp}.pptx`, '.pptx'),
      )
      const data = await this.runOffice(ctx, 'ppt_create', {
        title,
        subtitle: String(input.subtitle ?? ''),
        theme: String(input.theme ?? 'jade'),
        slides,
        output,
      })
      return this.artifactResult(ctx, data, 'PowerPoint 演示已生成')
    }

    if (toolId === 'office.ppt.export-pdf') {
      const file = this.requireFile(policy, input.file, PPT_EXTENSIONS)
      const output = join(
        ctx.workspace,
        safeName(input.outputName, `${basename(file, extname(file))}.pdf`, '.pdf'),
      )
      const data = await this.runOffice(ctx, 'ppt_pdf', { file, output })
      return this.artifactResult(ctx, data, 'PowerPoint 已导出 PDF')
    }

    throw new Error(`未知的 Office 工具：${toolId}`)
  }

  private requireFile(
    policy: PathPolicy,
    value: unknown,
    extensions: Set<string>,
  ): string {
    const file = String(value ?? '').trim()
    if (!file) throw new Error('缺少文件路径')
    const safeFile = policy.assertAllowed(file, 'read')
    if (!existsSync(safeFile) || !statSync(safeFile).isFile()) throw new Error('文件不存在')
    if (!extensions.has(extname(safeFile).toLowerCase())) {
      throw new Error('不支持的文件类型')
    }
    return safeFile
  }

  private async runOffice(
    ctx: AdapterContext,
    action: string,
    payload: Record<string, unknown>,
  ): Promise<{ output?: string; rows?: string[][]; sheet?: string }> {
    const helperPath = join(ctx.workspace, 'office_helper.py')
    const requestPath = join(ctx.workspace, `office-request-${Date.now()}.json`)
    const responsePath = join(ctx.workspace, `office-response-${Date.now()}.json`)
    writeFileSync(helperPath, OFFICE_HELPER_SCRIPT, 'utf8')
    writeFileSync(requestPath, JSON.stringify({ action, ...payload }, null, 2), 'utf8')

    const result = await this.runner({
      command: this.python,
      args: [helperPath, requestPath, responsePath],
      cwd: ctx.workspace,
      timeoutMs: 180000,
      signal: ctx.signal,
    })
    if (result.cancelled) throw new Error('Office 操作已取消')
    if (result.timedOut) throw new Error('Office 操作超时')
    if (!existsSync(responsePath)) {
      throw new Error(`Office 助手没有返回结果：${(result.stderr || result.stdout).slice(0, 500)}`)
    }
    let response: OfficeResponse
    try {
      response = JSON.parse(readFileSync(responsePath, 'utf8')) as OfficeResponse
    } catch {
      throw new Error('Office 助手返回了无法解析的结果')
    }
    if (!response.ok) {
      throw new Error(`Office 操作失败：${response.error ?? '未知错误'}`)
    }
    return response.data ?? {}
  }

  private artifactResult(
    ctx: AdapterContext,
    data: OfficeResponse['data'],
    message: string,
  ): ToolResult {
    const output = String(data?.output ?? '')
    if (!output || !existsSync(output)) throw new Error('Office 没有生成目标文件')
    const ext = extname(output).toLowerCase()
    ctx.progress(100, message)
    return {
      ok: true,
      summary: `${message}：${output}`,
      artifacts: [
        {
          path: output,
          kind: ext === '.pdf' ? 'pdf' : 'office',
          mime:
            ext === '.pdf'
              ? 'application/pdf'
              : ext === '.docx'
                ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                : ext === '.xlsx'
                  ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                  : ext === '.pptx'
                    ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
                    : '',
        },
      ],
      data: { output },
    }
  }
}
