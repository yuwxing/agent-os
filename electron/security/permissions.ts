import type { PermissionAction } from '../../shared/types'

// 权限分级：模型只能提计划，不能自己动手。
// Level 0-1 只读，Level 2-4 必须经过用户审批，并写入审计日志。
export const PERMISSION_TABLE: PermissionAction[] = [
  {
    level: 0,
    label: '只读公开信息',
    description: '读取公开资料、模型返回内容，不改动电脑上的任何文件。',
    needsApproval: false,
  },
  {
    level: 1,
    label: '读取你选择的文件',
    description: '只读取你明确选择或授权的工作目录，不扫描整块硬盘。',
    needsApproval: false,
  },
  {
    level: 2,
    label: '生成新文件',
    description: '在你指定的位置新建文件，每次执行前都要展示路径和文件名。',
    needsApproval: true,
  },
  {
    level: 3,
    label: '修改或覆盖文件',
    description: '修改已有文件或覆盖同名文件，必须再次确认。',
    needsApproval: true,
  },
  {
    level: 4,
    label: '删除、执行命令、改系统设置',
    description: '删除文件、运行命令、修改系统设置属于高风险操作，必须逐次确认并记录。',
    needsApproval: true,
  },
]

export function levelNeedsApproval(level: number): boolean {
  return level >= 2
}
