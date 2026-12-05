import type { SecurityProfile, ToolManifest } from '../../shared/types'
import { addAuditLog, getSetting } from '../database'

const PROFILES: SecurityProfile[] = ['readonly', 'standard', 'developer', 'full']
const WRITE_SIDE_EFFECTS = new Set(['write', 'delete', 'process', 'network', 'external-send'])

function normalizeProfile(value: string): SecurityProfile {
  return PROFILES.includes(value as SecurityProfile) ? (value as SecurityProfile) : 'standard'
}

export class PermissionManager {
  constructor(private profile: () => string = () => getSetting('security_profile')) {}

  currentProfile(): SecurityProfile {
    return normalizeProfile(this.profile())
  }

  assertApproved(tool: ToolManifest, approved: boolean): void {
    if (tool.requiresApproval && !approved) {
      throw new Error('该操作需要你明确确认后才能执行')
    }
  }

  assertTool(tool: ToolManifest | undefined): ToolManifest {
    if (!tool) throw new Error('工具不存在或未注册')
    const profile = this.currentProfile()
    const blocked =
      (profile === 'readonly' &&
        (tool.permissionLevel >= 2 || tool.sideEffects.some((effect) => WRITE_SIDE_EFFECTS.has(effect)))) ||
      (profile === 'standard' && tool.sideEffects.includes('external-send'))
    if (blocked) {
      addAuditLog({
        actor: 'system',
        action: 'permission.block',
        target: tool.toolId,
        params: `profile:${profile}; level:${tool.permissionLevel}; effects:${tool.sideEffects.join(',')}`,
        approval: 'none',
        result: 'blocked',
      })
      throw new Error(
        profile === 'readonly'
          ? `当前为只读安全模式，已阻止工具「${tool.name}」。请到安全中心切换为标准或开发者模式。`
          : `当前为标准安全模式，已阻止外部发送类工具「${tool.name}」。请到安全中心切换为开发者模式。`,
      )
    }
    return tool
  }
}
