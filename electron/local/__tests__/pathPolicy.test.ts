import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPathPolicy } from '../pathPolicy'

let root = ''
let outside = ''

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'agent-os-policy-'))
  outside = mkdtempSync(join(tmpdir(), 'agent-os-outside-'))
  mkdirSync(join(root, 'docs'))
  writeFileSync(join(root, 'docs', 'a.txt'), 'hello')
  writeFileSync(join(root, 'run.exe'), 'not really')
  writeFileSync(join(outside, 'secret.txt'), 'secret')
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
  rmSync(outside, { recursive: true, force: true })
})

describe('createPathPolicy', () => {
  it('allows workspace read/write and denies outside paths', () => {
    const policy = createPathPolicy(root, [])
    expect(policy.isAllowed(join(root, 'docs'), 'read')).toBe(true)
    expect(policy.isAllowed(join(root, 'new.txt'), 'write')).toBe(true)
    expect(policy.isAllowed(join(outside, 'secret.txt'), 'read')).toBe(false)
    expect(() => policy.assertAllowed(join(outside, 'secret.txt'), 'read')).toThrow()
  })

  it('allows read grants but not write grants', () => {
    const policy = createPathPolicy(root, [{ path: outside, mode: 'read' }])
    expect(policy.isAllowed(join(outside, 'secret.txt'), 'read')).toBe(true)
    expect(policy.isAllowed(join(outside, 'new.txt'), 'write')).toBe(false)
  })

  it('only opens safe document/media extensions', () => {
    const policy = createPathPolicy(root, [])
    expect(policy.assertOpenableFile(join(root, 'docs', 'a.txt'))).toContain('a.txt')
    expect(() => policy.assertOpenableFile(join(root, 'run.exe'))).toThrow()
  })
})
