import { v4 as uuidv4 } from 'uuid'
import storage from '@/storage'
import { type PresetData, PRESET_STORAGE_KEY } from './types'

interface PresetStoreData {
  presets: Record<string, PresetData>
  characterBindings: Record<string, string> // characterId → presetId
}

export interface PresetStore {
  list(): Promise<{ id: string; name: string }[]>
  get(id: string): Promise<PresetData | null>
  create(preset: PresetData): Promise<string>
  update(id: string, preset: Partial<PresetData>): Promise<void>
  delete(id: string): Promise<void>
  importFromJSON(file: File): Promise<{ id: string; preset: PresetData }>
  bindToCharacter(characterId: string, presetId: string): Promise<void>
  unbindFromCharacter(characterId: string): Promise<void>
  getForCharacter(characterId: string): Promise<PresetData | null>
  getBoundPresetId(characterId: string): Promise<string | null>
}

export function createPresetStore(): PresetStore {
  const dataKey = 'presets_store'

  async function getData(): Promise<PresetStoreData> {
    return storage.getItem<PresetStoreData>(dataKey, { presets: {}, characterBindings: {} })
  }

  async function saveData(data: PresetStoreData): Promise<void> {
    await storage.setItemNow(dataKey, data)
  }

  return {
    async list() {
      const data = await getData()
      return Object.entries(data.presets).map(([id, preset]) => ({
        id,
        name: preset.name || 'Untitled Preset',
      }))
    },

    async get(id) {
      const data = await getData()
      return data.presets[id] || null
    },

    async create(preset) {
      const data = await getData()
      const id = uuidv4()
      data.presets[id] = preset
      await saveData(data)
      return id
    },

    async update(id, partial) {
      const data = await getData()
      if (!data.presets[id]) throw new Error(`Preset ${id} not found`)
      data.presets[id] = { ...data.presets[id], ...partial }
      await saveData(data)
    },

    async delete(id) {
      const data = await getData()
      delete data.presets[id]
      // Clean bindings
      if (data.characterBindings) {
        for (const [charId, presetId] of Object.entries(data.characterBindings)) {
          if (presetId === id) delete data.characterBindings[charId]
        }
      }
      await saveData(data)
    },

    async importFromJSON(file) {
      const { parseSillyTavernPreset } = await import('./parser')
      const preset = await parseSillyTavernPreset(file)
      const id = await this.create(preset)
      return { id, preset }
    },

    async bindToCharacter(characterId, presetId) {
      const data = await getData()
      data.characterBindings[characterId] = presetId
      await saveData(data)
    },

    async unbindFromCharacter(characterId) {
      const data = await getData()
      delete data.characterBindings[characterId]
      await saveData(data)
    },

    async getForCharacter(characterId) {
      const data = await getData()
      const presetId = data.characterBindings[characterId]
      if (!presetId) return null
      return data.presets[presetId] || null
    },

    async getBoundPresetId(characterId) {
      const data = await getData()
      return data.characterBindings[characterId] || null
    },
  }
}

let _presetStore: PresetStore | null = null

export function getPresetStore(): PresetStore {
  if (!_presetStore) {
    _presetStore = createPresetStore()
  }
  return _presetStore
}