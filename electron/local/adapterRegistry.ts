import type { LocalAdapter } from './types'

export class AdapterRegistry {
  private adapters = new Map<string, LocalAdapter>()

  register(adapter: LocalAdapter): void {
    if (this.adapters.has(adapter.appId)) {
      throw new Error(`适配器已存在：${adapter.appId}`)
    }
    this.adapters.set(adapter.appId, adapter)
  }

  list(): LocalAdapter[] {
    return [...this.adapters.values()]
  }

  get(appId: string): LocalAdapter | undefined {
    return this.adapters.get(appId)
  }

  async disposeAll(): Promise<void> {
    for (const adapter of this.adapters.values()) {
      try {
        await adapter.dispose?.()
      } catch {
        // 忽略单个适配器释放失败
      }
    }
    this.adapters.clear()
  }
}
