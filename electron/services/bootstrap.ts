import { app } from 'electron'
import type { Bootstrap } from '../../shared/types'
import { listAgents, listAuditLogs, listMemories, listTasks, publicSettings } from '../database'
import { listArtifacts } from '../local/repository'
import { PERMISSION_TABLE } from '../security/permissions'
import { getComicProjectInfo, listComicProjects } from './comicService'

export function buildBootstrap(): Bootstrap {
  return {
    tasks: listTasks(50),
    settings: publicSettings(),
    memories: listMemories(),
    agents: listAgents(),
    permissions: PERMISSION_TABLE,
    auditLogs: listAuditLogs(100),
    artifacts: listArtifacts(200),
    comic: getComicProjectInfo(),
    comicProjects: listComicProjects(),
    appVersion: app.getVersion(),
    platform: process.platform,
  }
}
