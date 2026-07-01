import storage from '@/storage'

export interface CharacterVoiceConfig {
  voiceName: string | null
  rate: number
  pitch: number
  volume: number
  autoRead: boolean
  language: string | null
}

interface VoiceStoreData {
  configs: Record<string, CharacterVoiceConfig>
}

export interface VoiceStore {
  getVoiceConfig(characterId: string): Promise<CharacterVoiceConfig | null>
  setVoiceConfig(characterId: string, config: CharacterVoiceConfig): Promise<void>
  deleteVoiceConfig(characterId: string): Promise<void>
}

const STORAGE_KEY = 'character_voice_configs'

export function createVoiceStore(): VoiceStore {
  async function getData(): Promise<VoiceStoreData> {
    return storage.getItem<VoiceStoreData>(STORAGE_KEY, { configs: {} })
  }

  async function saveData(data: VoiceStoreData): Promise<void> {
    await storage.setItemNow(STORAGE_KEY, data)
  }

  return {
    async getVoiceConfig(characterId: string): Promise<CharacterVoiceConfig | null> {
      const data = await getData()
      return data.configs[characterId] ?? null
    },

    async setVoiceConfig(characterId: string, config: CharacterVoiceConfig): Promise<void> {
      const data = await getData()
      data.configs[characterId] = config
      await saveData(data)
    },

    async deleteVoiceConfig(characterId: string): Promise<void> {
      const data = await getData()
      delete data.configs[characterId]
      await saveData(data)
    },
  }
}

let _instance: VoiceStore | null = null

export function getVoiceStore(): VoiceStore {
  if (!_instance) {
    _instance = createVoiceStore()
  }
  return _instance
}
