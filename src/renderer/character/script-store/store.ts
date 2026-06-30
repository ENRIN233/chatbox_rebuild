import { v4 as uuidv4 } from 'uuid'
import storage from '@/storage'
import { SCRIPT_STORAGE_KEY } from './types'
import type { ScriptStore, ScriptStoreData, ScriptTree } from './types'

export function createScriptStore(): ScriptStore {
  const dataKey = SCRIPT_STORAGE_KEY

  async function getData(): Promise<ScriptStoreData> {
    return storage.getItem<ScriptStoreData>(dataKey, { global: [] })
  }

  async function saveData(data: ScriptStoreData): Promise<void> {
    await storage.setItemNow(dataKey, data)
  }

  return {
    async list(target: 'global'): Promise<ScriptTree[]> {
      const data = await getData()
      return [...data.global]
    },

    async get(target: 'global', id: string): Promise<ScriptTree | null> {
      const data = await getData()
      return data.global.find((t) => t.id === id) || null
    },

    async create(target: 'global', tree: ScriptTree): Promise<string> {
      const id = tree.id || uuidv4()
      const data = await getData()
      data.global.push({ ...tree, id })
      await saveData(data)
      return id
    },

    async update(target: 'global', id: string, tree: Partial<ScriptTree>): Promise<void> {
      const data = await getData()
      const idx = data.global.findIndex((t) => t.id === id)
      if (idx === -1) throw new Error(`ScriptTree ${id} not found`)
      data.global[idx] = { ...data.global[idx], ...tree, id } as ScriptTree
      await saveData(data)
    },

    async delete(target: 'global', id: string): Promise<void> {
      const data = await getData()
      data.global = data.global.filter((t) => t.id !== id)
      await saveData(data)
    },

    async importFromJSON(json: string): Promise<ScriptTree[]> {
      const parsed: unknown = JSON.parse(json)
      const trees: ScriptTree[] = Array.isArray(parsed)
        ? parsed.map((item) => ({ ...item, id: item.id || uuidv4() }))
        : [{ ...(parsed as Record<string, unknown>), id: (parsed as Record<string, unknown>).id || uuidv4() } as ScriptTree]

      const data = await getData()
      data.global.push(...trees)
      await saveData(data)
      return trees
    },
  }
}

let _scriptStore: ScriptStore | null = null

export function getScriptStore(): ScriptStore {
  if (!_scriptStore) {
    _scriptStore = createScriptStore()
  }
  return _scriptStore
}
