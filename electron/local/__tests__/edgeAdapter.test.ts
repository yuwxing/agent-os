import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EdgeAdapter } from '../adapters/edgeAdapter'
import type { BrowserSession } from '../browser/edgeCdpSession'
import type { AdapterContext } from '../types'

let workspace = ''

beforeEach(() => {
  workspace = mkdtempSync(join(tmpdir(), 'agent-os-edge-'))
})

afterEach(() => {
  rmSync(workspace, { recursive: true, force: true })
})

function context(): AdapterContext {
  return {
    jobId: 'job-edge',
    workspace,
    signal: new AbortController().signal,
    progress: () => undefined,
    log: () => undefined,
  }
}

function fakeSession() {
  const calls: { navigate: string[]; click: string[]; fill: string[] } = {
    navigate: [],
    click: [],
    fill: [],
  }
  const session: BrowserSession = {
    navigate: async (url) => {
      calls.navigate.push(url)
      return { title: 'Example', url }
    },
    text: async () => 'Example Domain body text',
    screenshot: async () => Buffer.from('fake png'),
    click: async (selector) => {
      calls.click.push(selector)
      return true
    },
    fill: async (selector, value) => {
      calls.fill.push(`${selector}=${value}`)
      return true
    },
    close: async () => undefined,
  }
  return { session, calls }
}

describe('EdgeAdapter', () => {
  it('declares its tools', () => {
    const { session } = fakeSession()
    const adapter = new EdgeAdapter(async () => session)
    expect(adapter.tools().map((tool) => tool.toolId)).toEqual([
      'edge.open-url',
      'edge.open-visible',
      'edge.extract-text',
      'edge.screenshot',
      'edge.click',
      'edge.fill',
    ])
  })

  it('navigates and extracts text', async () => {
    const { session, calls } = fakeSession()
    const adapter = new EdgeAdapter(async () => session)
    const open = await adapter.execute('edge.open-url', { url: 'https://example.com' }, context())
    expect(open.ok).toBe(true)
    expect(calls.navigate[0]).toBe('https://example.com/')

    const text = await adapter.execute('edge.extract-text', {}, context())
    expect(text.ok).toBe(true)
    expect((text.data as { text: string }).text).toContain('Example Domain')
  })

  it('saves screenshots as artifacts', async () => {
    const { session } = fakeSession()
    const adapter = new EdgeAdapter(async () => session)
    const result = await adapter.execute('edge.screenshot', {}, context())
    expect(result.ok).toBe(true)
    const output = result.artifacts?.[0]?.path ?? ''
    expect(output.endsWith('.png')).toBe(true)
    expect(existsSync(output)).toBe(true)
  })

  it('fills and clicks elements', async () => {
    const { session, calls } = fakeSession()
    const adapter = new EdgeAdapter(async () => session)
    const fill = await adapter.execute(
      'edge.fill',
      { selector: 'input[name=q]', value: 'Agent OS' },
      context(),
    )
    expect(fill.ok).toBe(true)
    expect(calls.fill[0]).toBe('input[name=q]=Agent OS')

    const click = await adapter.execute('edge.click', { selector: 'button' }, context())
    expect(click.ok).toBe(true)
    expect(calls.click[0]).toBe('button')
  })

  it('blocks local and private URLs', async () => {
    const { session } = fakeSession()
    const adapter = new EdgeAdapter(async () => session)
    await expect(
      adapter.execute('edge.open-url', { url: 'http://127.0.0.1:3000' }, context()),
    ).rejects.toThrow('内网')
  })
})
