import storage from '@/storage'
import { ST_VARIABLES_STORAGE_KEY } from './types'
import type { GlobalVarStoreData } from './types'

export interface STVariableStore {
  getGlobal(key: string): Promise<string | undefined>
  setGlobal(key: string, value: string): Promise<void>
  appendGlobal(key: string, value: string): Promise<string>
  incrementGlobal(key: string): Promise<number>
  getAllGlobal(): Promise<Record<string, string>>
  clearGlobal(): Promise<void>
  chatVars: Record<string, string>
  setChat(key: string, value: string): void
  getChat(key: string): string | undefined
  appendChat(key: string, value: string): string
  incrementChat(key: string): number
  clearChat(): void
}

export function createSTVariableStore(): STVariableStore {
  const dataKey = ST_VARIABLES_STORAGE_KEY
  const _chatVars: Record<string, string> = {}

  async function getData(): Promise<GlobalVarStoreData> {
    return storage.getItem<GlobalVarStoreData>(dataKey, { global: {} })
  }

  async function saveData(data: GlobalVarStoreData): Promise<void> {
    await storage.setItemNow(dataKey, data)
  }

  return {
    async getGlobal(key) {
      const d = await getData()
      return d.global[key]
    },
    async setGlobal(key, value) {
      const d = await getData()
      d.global[key] = value
      await saveData(d)
    },
    async appendGlobal(key, value) {
      const d = await getData()
      const existing = d.global[key] || ''
      d.global[key] = existing ? `${existing}\n${value}` : value
      await saveData(d)
      return d.global[key]
    },
    async incrementGlobal(key) {
      const d = await getData()
      const cur = parseInt(d.global[key] || '0', 10)
      const next = isNaN(cur) ? 1 : cur + 1
      d.global[key] = String(next)
      await saveData(d)
      return next
    },
    async getAllGlobal() {
      const d = await getData()
      return { ...d.global }
    },
    async clearGlobal() {
      await saveData({ global: {} })
    },
    chatVars: _chatVars,
    setChat(k, v) {
      _chatVars[k] = v
    },
    getChat(k) {
      return _chatVars[k]
    },
    appendChat(k, v) {
      const e = _chatVars[k] || ''
      _chatVars[k] = e ? `${e}\n${v}` : v
      return _chatVars[k]
    },
    incrementChat(k) {
      const cur = parseInt(_chatVars[k] || '0', 10)
      const nxt = isNaN(cur) ? 1 : cur + 1
      _chatVars[k] = String(nxt)
      return nxt
    },
    clearChat() {
      Object.keys(_chatVars).forEach((k) => delete _chatVars[k])
    },
  }
}

let _instance: STVariableStore | null = null
export function getSTVariableStore(): STVariableStore {
  if (!_instance) _instance = createSTVariableStore()
  return _instance
}
