import { app, safeStorage } from 'electron'
import type { PublicSettings, SaveSettingsInput, SecurityProfile, TestConnectionResult } from '../../shared/types'
import { addAuditLog, getActiveProvider, getSetting, publicSettings, saveProvider, setSetting } from '../database'
import { isLocalEndpoint, testConnection, type ModelConfig } from './modelClient'

const PROFILES: SecurityProfile[] = ['readonly', 'standard', 'developer', 'full']

export function normalizeSecurityProfile(value: string): SecurityProfile {
  return PROFILES.includes(value as SecurityProfile) ? (value as SecurityProfile) : 'standard'
}

export function getSecurityProfile(): SecurityProfile {
  return normalizeSecurityProfile(getSetting('security_profile'))
}

export function setSecurityProfile(profile: SecurityProfile): SecurityProfile {
  const next = normalizeSecurityProfile(String(profile ?? ''))
  setSetting('security_profile', next)
  addAuditLog({
    actor: 'user',
    action: 'security.profile',
    target: next,
    params: '',
    approval: 'user',
    result: 'ok',
  })
  return next
}

export function getModelConfig(): ModelConfig {
  const provider = getActiveProvider()
  const localModel = getSetting('local_model')
  if (getSetting('model_preference') === 'local' && localModel) {
    return {
      provider: 'Ollama 本地',
      source: 'local',
      baseUrl: 'http://127.0.0.1:11434/v1',
      model: localModel,
      temperature: provider.temperature,
      maxTokens: provider.max_tokens,
      apiKey: '',
    }
  }
  let apiKey = ''
  if (provider.api_key_encrypted) {
    try {
      if (safeStorage.isEncryptionAvailable()) {
        apiKey = safeStorage.decryptString(Buffer.from(provider.api_key_encrypted, 'base64'))
      }
    } catch {
      apiKey = ''
    }
  }
  return {
    provider: provider.name,
    source: 'cloud',
    baseUrl: provider.base_url,
    model: provider.model,
    temperature: provider.temperature,
    maxTokens: provider.max_tokens,
    apiKey,
  }
}

function validateBaseUrl(value: string): string {
  const baseUrl = value.trim().replace(/\/+$/, '')
  if (!/^https:\/\//i.test(baseUrl) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?/i.test(baseUrl)) {
    throw new Error('模型地址必须使用 HTTPS，或本机 localhost 地址')
  }
  return baseUrl
}

export function saveSettings(input: SaveSettingsInput): PublicSettings {
  if (!input || typeof input !== 'object') throw new Error('设置格式无效')
  const provider = String(input.provider ?? '').trim() || 'OpenAI-compatible'
  const baseUrl = validateBaseUrl(String(input.baseUrl ?? ''))
  const model = String(input.model ?? '').trim()
  if (!model) throw new Error('模型名称不能为空')

  const temperature = Number(input.temperature)
  const maxTokens = Number(input.maxTokens)
  if (!Number.isFinite(temperature) || temperature < 0 || temperature > 2) {
    throw new Error('Temperature 必须在 0 到 2 之间')
  }
  if (!Number.isInteger(maxTokens) || maxTokens < 64 || maxTokens > 8192) {
    throw new Error('Max Tokens 必须是 64 到 8192 之间的整数')
  }

  let encrypted: string | undefined
  const apiKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : ''
  if (input.clearApiKey) {
    encrypted = ''
  } else if (apiKey) {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('当前系统不支持安全存储，暂不能保存 API Key')
    }
    encrypted = safeStorage.encryptString(apiKey).toString('base64')
  }

  saveProvider({
    name: provider,
    baseUrl,
    model,
    temperature,
    maxTokens,
    apiKeyEncrypted: encrypted,
  })

  if (typeof input.seedreamModel === 'string') {
    setSetting('seedream_model', input.seedreamModel.trim())
  }
  if (typeof input.seedanceModel === 'string') {
    setSetting('seedance_model', input.seedanceModel.trim())
  }
  if (input.modelPreference === 'local' || input.modelPreference === 'cloud') {
    setSetting('model_preference', input.modelPreference)
  }
  if (typeof input.localModel === 'string') {
    setSetting('local_model', input.localModel.trim())
  }

  if (typeof input.autostart === 'boolean') {
    setSetting('autostart', input.autostart ? '1' : '0')
    if (app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: input.autostart, path: process.execPath, args: [] })
    }
  }

  addAuditLog({
    actor: 'user',
    action: 'settings.save',
    target: baseUrl,
    params: model,
    approval: 'user',
    result: 'ok',
  })

  return publicSettings()
}

export async function testModelConnection(): Promise<TestConnectionResult> {
  const config = getModelConfig()
  if (!config.apiKey && !isLocalEndpoint(config.baseUrl)) {
    return { ok: false, message: '还没有配置 API Key，当前是演示模式。配置后可以测试连接。' }
  }
  return testConnection(config)
}

export function setModelPreference(
  preference: 'local' | 'cloud',
  localModel: string,
): PublicSettings {
  setSetting('model_preference', preference === 'local' ? 'local' : 'cloud')
  setSetting('local_model', localModel.trim())
  addAuditLog({
    actor: 'user',
    action: 'model.preference',
    target: preference,
    params: localModel.trim(),
    approval: 'user',
    result: 'ok',
  })
  return publicSettings()
}

export function applyAutostartSetting(): void {
  if (!app.isPackaged) return
  app.setLoginItemSettings({ openAtLogin: publicSettings().autostart, path: process.execPath, args: [] })
}
