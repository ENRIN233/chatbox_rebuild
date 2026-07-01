import { v4 as uuidv4 } from 'uuid'
import storage from '@/storage'
import { SCRIPT_STORAGE_KEY } from './types'
import type { ScriptStore, ScriptStoreData, ScriptTree, StorageTarget } from './types'

function resolveList(
  data: ScriptStoreData,
  target: StorageTarget,
  bindId?: string,
): ScriptTree[] {
  if (target === 'global') return data.global
  if (bindId) {
    const map = target === 'character' ? data.character : data.preset
    return map[bindId] || []
  }
  return []
}

export function createScriptStore(): ScriptStore {
  const dataKey = SCRIPT_STORAGE_KEY

  async function getData(): Promise<ScriptStoreData> {
    return storage.getItem<ScriptStoreData>(dataKey, {
      global: [],
      character: {},
      preset: {},
    })
  }

  async function saveData(data: ScriptStoreData): Promise<void> {
    await storage.setItemNow(dataKey, data)
  }

  return {
    async list(target: StorageTarget, bindId?: string): Promise<ScriptTree[]> {
      const data = await getData()
      return [...resolveList(data, target, bindId)]
    },

    async get(target: StorageTarget, id: string, bindId?: string): Promise<ScriptTree | null> {
      const data = await getData()
      const list = resolveList(data, target, bindId)
      return list.find((t) => t.id === id) || null
    },

    async create(target: StorageTarget, tree: ScriptTree, bindId?: string): Promise<string> {
      const id = tree.id || uuidv4()
      const data = await getData()
      const list = resolveList(data, target, bindId)
      list.push({ ...tree, id })

      if (target === 'global') {
        data.global = list
      } else if (target === 'character') {
        if (bindId) {
          data.character[bindId] = list
        }
      } else if (target === 'preset') {
        if (bindId) {
          data.preset[bindId] = list
        }
      }

      await saveData(data)
      return id
    },

    async update(target: StorageTarget, id: string, tree: Partial<ScriptTree>, bindId?: string): Promise<void> {
      const data = await getData()
      const list = resolveList(data, target, bindId)
      const idx = list.findIndex((t) => t.id === id)
      if (idx === -1) throw new Error(`ScriptTree ${id} not found in ${target}`)
      list[idx] = { ...list[idx], ...tree, id } as ScriptTree

      if (target === 'global') {
        data.global = list
      } else if (target === 'character' && bindId) {
        data.character[bindId] = list
      } else if (target === 'preset' && bindId) {
        data.preset[bindId] = list
      }

      await saveData(data)
    },

    async delete(target: StorageTarget, id: string, bindId?: string): Promise<void> {
      const data = await getData()
      const list = resolveList(data, target, bindId)
      const filtered = list.filter((t) => t.id !== id)

      if (target === 'global') {
        data.global = filtered
      } else if (target === 'character' && bindId) {
        data.character[bindId] = filtered
      } else if (target === 'preset' && bindId) {
        data.preset[bindId] = filtered
      }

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
