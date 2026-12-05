import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { OfficeAdapter } from '../adapters/officeAdapter'
import { createPathPolicy } from '../pathPolicy'
import type { AdapterContext } from '../types'
import type { ProcessOptions, ProcessResult } from '../processRunner'

let root = ''
let workspace = ''

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'agent-os-office-src-'))
  workspace = mkdtempSync(join(tmpdir(), 'agent-os-office-out-'))
  writeFileSync(join(root, 'template.docx'), 'fake docx')
  writeFileSync(join(root, 'grades.xlsx'), 'fake xlsx')
  writeFileSync(join(root, 'slides.pptx'), 'fake pptx')
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
  rmSync(workspace, { recursive: true, force: true })
})

function context(): AdapterContext {
  return {
    jobId: 'job-office',
    workspace,
    signal: new AbortController().signal,
    progress: () => undefined,
    log: () => undefined,
  }
}

function fakeRunner(seen: Array<Record<string, unknown>> = []) {
  return async (options: ProcessOptions): Promise<ProcessResult> => {
    const request = JSON.parse(readFileSync(options.args[1], 'utf8')) as Record<string, unknown>
    seen.push(request)
    const responsePath = options.args[2]
    if (request.action === 'excel_read') {
      writeFileSync(
        responsePath,
        JSON.stringify({ ok: true, data: { rows: [['name', 'score'], ['张三', '90']], sheet: '成绩' } }),
        'utf8',
      )
      return { exitCode: 0, stdout: '', stderr: '', timedOut: false, cancelled: false }
    }
    const output = String(request.output ?? '')
    if (output) writeFileSync(output, 'office output')
    writeFileSync(responsePath, JSON.stringify({ ok: true, data: { output } }), 'utf8')
    return { exitCode: 0, stdout: '', stderr: '', timedOut: false, cancelled: false }
  }
}

describe('OfficeAdapter', () => {
  it('creates a Word document with an artifact', async () => {
    const seen: Array<Record<string, unknown>> = []
    const adapter = new OfficeAdapter(
      () => createPathPolicy(root, []),
      fakeRunner(seen),
      'python',
    )
    const result = await adapter.execute(
      'office.word.create',
      { title: '测试', content: '正文', outputName: 'document.docx' },
      context(),
    )
    expect(result.ok).toBe(true)
    expect(result.artifacts?.[0]?.path.endsWith('document.docx')).toBe(true)
    expect(seen[0]?.action).toBe('word_create')
  })

  it('fills a Word template', async () => {
    const seen: Array<Record<string, unknown>> = []
    const adapter = new OfficeAdapter(
      () => createPathPolicy(root, []),
      fakeRunner(seen),
      'python',
    )
    const result = await adapter.execute(
      'office.word.fill-template',
      {
        template: join(root, 'template.docx'),
        replacements: { '{{name}}': '张三' },
        outputName: 'filled.docx',
      },
      context(),
    )
    expect(result.ok).toBe(true)
    expect(seen[0]?.action).toBe('word_fill')
  })

  it('reads an Excel sheet', async () => {
    const adapter = new OfficeAdapter(
      () => createPathPolicy(root, []),
      fakeRunner(),
      'python',
    )
    const result = await adapter.execute(
      'office.excel.read-range',
      { file: join(root, 'grades.xlsx'), sheet: '成绩' },
      context(),
    )
    expect(result.ok).toBe(true)
    expect((result.data as { rows: string[][] }).rows[1]?.[0]).toBe('张三')
  })

  it('exports PDF and rejects outside paths', async () => {
    const adapter = new OfficeAdapter(
      () => createPathPolicy(root, []),
      fakeRunner(),
      'python',
    )
    const result = await adapter.execute(
      'office.word.export-pdf',
      { file: join(root, 'template.docx') },
      context(),
    )
    expect(result.ok).toBe(true)
    expect(result.artifacts?.[0]?.kind).toBe('pdf')

    await expect(
      adapter.execute(
        'office.word.export-pdf',
        { file: join(workspace, 'outside.docx') },
        context(),
      ),
    ).rejects.toThrow('授权')
  })
})
