import { describe, expect, it } from 'vitest'
import type { ToolManifest } from '../../../shared/types'
import { PermissionManager } from '../permissionManager'

const tool: ToolManifest = {
  toolId: 'test.secret',
  appId: 'test',
  name: 'secret',
  description: '',
  category: 'system',
  permissionLevel: 4,
  sideEffects: ['delete'],
  requiresApproval: true,
  timeoutMs: 10000,
  producesArtifacts: false,
  supportsProgress: false,
  supportsCancel: false,
}

describe('PermissionManager', () => {
  it('blocks unapproved high-risk tools', () => {
    const permissions = new PermissionManager()
    expect(() => permissions.assertApproved(tool, false)).toThrow()
    expect(() => permissions.assertApproved(tool, true)).not.toThrow()
  })

  it('rejects unknown tools', () => {
    const permissions = new PermissionManager()
    expect(() => permissions.assertTool(undefined)).toThrow()
  })
})
