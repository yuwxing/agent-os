import { app } from 'electron'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type {
  OrganizationMode,
  OrganizationPreview,
  OrganizationResult,
  OrganizationSource,
} from '../../shared/types'
import { addAuditLog } from '../database'
import { applyOrganization, buildPreview, undoOrganization } from '../local/desktopOrganizerCore'
import { addPathGrant } from '../local/repository'

function sourcePath(source: OrganizationSource): string {
  if (source === 'downloads') {
    const override = process.env.AGENT_OS_DOWNLOADS_DIR?.trim()
    return override ? resolve(override) : app.getPath('downloads')
  }
  const override = process.env.AGENT_OS_DESKTOP_DIR?.trim()
  return override ? resolve(override) : app.getPath('desktop')
}

function manifestPath(): string {
  return join(app.getPath('userData'), 'organizer', 'last-run.json')
}

function normalizeSource(value: unknown): OrganizationSource {
  if (value === 'downloads') return 'downloads'
  if (value === 'desktop') return 'desktop'
  throw new Error('不支持的文件夹')
}

function normalizeMode(value: unknown): OrganizationMode {
  if (value === 'date') return 'date'
  if (value === 'photos') return 'photos'
  if (value === 'type') return 'type'
  throw new Error('不支持的整理方式')
}

export function previewOrganization(
  sourceValue: unknown,
  modeValue: unknown,
): OrganizationPreview {
  const source = normalizeSource(sourceValue)
  const mode = normalizeMode(modeValue)
  const folder = sourcePath(source)
  addPathGrant(folder, 'read')
  const preview = buildPreview(source, folder, mode)
  addAuditLog({
    actor: 'user',
    action: 'files.preview',
    target: folder,
    params: `source:${source},mode:${mode},files:${preview.totalFiles}`,
    approval: 'user',
    result: 'ok',
  })
  return { ...preview, canUndo: existsSync(manifestPath()) }
}

export function applyFolderOrganization(
  sourceValue: unknown,
  modeValue: unknown,
): OrganizationResult {
  const source = normalizeSource(sourceValue)
  const mode = normalizeMode(modeValue)
  const folder = sourcePath(source)
  addPathGrant(folder, 'write')
  const result = applyOrganization(source, folder, manifestPath(), mode)
  addAuditLog({
    actor: 'user',
    action: 'files.organize',
    target: folder,
    params: `source:${source},mode:${mode},moved:${result.moved},failed:${result.failed}`,
    approval: 'user',
    result: result.ok ? 'ok' : 'failed',
  })
  return result
}

export function undoLastOrganization(): OrganizationResult {
  const result = undoOrganization(manifestPath())
  addAuditLog({
    actor: 'user',
    action: 'files.undo',
    target: 'last-run',
    params: `restored:${result.moved},failed:${result.failed}`,
    approval: 'user',
    result: result.ok ? 'ok' : 'failed',
  })
  return result
}
