import storage from '@/storage'
import { CharacterMessageStyleSchema, MESSAGE_STYLE_STORAGE_KEY } from './types'
import type { CharacterMessageStyle, CharacterStyleOverride } from './types'

interface StyleStoreData {
  [characterId: string]: CharacterStyleOverride
}

export interface MessageStyleStore {
  getStyle(characterId: string): Promise<CharacterMessageStyle | null>
  setStyle(characterId: string, style: CharacterMessageStyle): Promise<void>
  deleteStyle(characterId: string): Promise<void>
}

export function createMessageStyleStore(): MessageStyleStore {
  const dataKey = MESSAGE_STYLE_STORAGE_KEY

  async function getData(): Promise<StyleStoreData> {
    return storage.getItem<StyleStoreData>(dataKey, {})
  }

  async function saveData(data: StyleStoreData): Promise<void> {
    await storage.setItemNow(dataKey, data)
  }

  return {
    async getStyle(characterId: string): Promise<CharacterMessageStyle | null> {
      const data = await getData()
      const entry = data[characterId]
      if (!entry) return null
      return CharacterMessageStyleSchema.parse(entry.style)
    },

    async setStyle(characterId: string, style: CharacterMessageStyle): Promise<void> {
      const data = await getData()
      const parsed = CharacterMessageStyleSchema.parse(style)
      data[characterId] = {
        characterId,
        style: parsed,
        updatedAt: Date.now(),
      }
      await saveData(data)
    },

    async deleteStyle(characterId: string): Promise<void> {
      const data = await getData()
      delete data[characterId]
      await saveData(data)
    },
  }
}

let _instance: MessageStyleStore | null = null

export function getMessageStyleStore(): MessageStyleStore {
  if (!_instance) {
    _instance = createMessageStyleStore()
  }
  return _instance
}
