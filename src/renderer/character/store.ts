import { v4 as uuidv4 } from 'uuid'
import storage from '@/storage'
import { CHARACTER_STORAGE_KEY, CharacterCardSchema } from './types'
import type { CharacterCard, CharacterSummary } from './types'
import { parseCharacterPNG } from './png-parser'
import { parseCharacterJSON } from './json-parser'

interface CharacterStoreData {
  list: CharacterSummary[]
  detail: Record<string, CharacterCard>
}

export interface CharacterStore {
  list(): Promise<CharacterSummary[]>
  get(id: string): Promise<CharacterCard | null>
  create(card: CharacterCard, avatarBlob?: Blob, expressions?: Record<string, string>): Promise<string>
  update(id: string, card: Partial<CharacterCard>): Promise<void>
  delete(id: string): Promise<void>
  importFromPNG(file: File): Promise<{ card: CharacterCard; id: string }>
  importFromJSON(file: File): Promise<{ card: CharacterCard; id: string }>
  exportToJSON(id: string): Promise<Blob>
  getAvatarBlob(id: string): Promise<Blob | null>
  setAvatarBlob(id: string, blob: Blob): Promise<string>
  bindToSession(sessionId: string, characterId: string): Promise<void>
  unbindFromSession(sessionId: string): Promise<void>
}

export function createCharacterStore(): CharacterStore {
  const dataKey = CHARACTER_STORAGE_KEY

  async function getData(): Promise<CharacterStoreData> {
    return storage.getItem<CharacterStoreData>(dataKey, { list: [], detail: {} })
  }

  async function saveData(data: CharacterStoreData): Promise<void> {
    await storage.setItemNow(dataKey, data)
  }

  return {
    async list(): Promise<CharacterSummary[]> {
      const data = await getData()
      return [...data.list].sort((a, b) => b.updatedAt - a.updatedAt)
    },

    async get(id: string): Promise<CharacterCard | null> {
      const data = await getData()
      return data.detail[id] || null
    },

    async create(
      card: CharacterCard,
      avatarBlob?: Blob,
      expressions?: Record<string, string>,
    ): Promise<string> {
      const id = uuidv4()
      const data = await getData()
      data.detail[id] = card
      data.list.push({
        id,
        name: card.name,
        tags: card.tags,
        updatedAt: Date.now(),
        avatarBlobKey: null,
      })
      await saveData(data)
      if (avatarBlob) {
        await this.setAvatarBlob(id, avatarBlob)
      }
      // Save expression images if present
      if (expressions && Object.keys(expressions).length > 0) {
        const { getExpressionStore } = await import('./expression-store')
        await getExpressionStore().saveExpressions(id, expressions)
      }
      return id
    },

    async update(id: string, card: Partial<CharacterCard>): Promise<void> {
      const data = await getData()
      if (!data.detail[id]) throw new Error(`Character ${id} not found`)
      data.detail[id] = { ...data.detail[id], ...card }
      const summary = data.list.find((s) => s.id === id)
      if (summary) {
        if (card.name) summary.name = card.name
        if (card.tags !== undefined) summary.tags = card.tags
        summary.updatedAt = Date.now()
      }
      await saveData(data)
    },

    async delete(id: string): Promise<void> {
      const data = await getData()
      delete data.detail[id]
      data.list = data.list.filter((s) => s.id !== id)
      await saveData(data)
      try {
        await storage.delBlob(`char_avatar:${id}`)
      } catch {
        /* ignore missing blob */
      }
    },

    async importFromPNG(file: File) {
      const { card, avatarBlob, expressions } = await parseCharacterPNG(file)
      const id = await this.create(card, avatarBlob, expressions)
      return { card, id }
    },

    async importFromJSON(file: File) {
      const { card, expressions } = await parseCharacterJSON(file)
      const id = await this.create(card, undefined, expressions)
      return { card, id }
    },

    async exportToJSON(id: string): Promise<Blob> {
      const card = await this.get(id)
      if (!card) throw new Error(`Character ${id} not found`)
      const json = JSON.stringify({ spec: 'chara_card_v2', chara: card }, null, 2)
      return new Blob([json], { type: 'application/json' })
    },

    async getAvatarBlob(id: string): Promise<Blob | null> {
      const b64 = await storage.getBlob(`char_avatar:${id}`)
      if (!b64) return null
      const binary = atob(b64)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
      return new Blob([bytes], { type: 'image/png' })
    },

    async setAvatarBlob(id: string, blob: Blob): Promise<string> {
      const key = `char_avatar:${id}`
      const b64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onloadend = () => resolve(reader.result as string)
        reader.onerror = reject
        reader.readAsDataURL(blob)
      })
      const base64Data = b64.includes(',') ? b64.split(',')[1] : b64
      await storage.setBlob(key, base64Data)
      const data = await getData()
      const summary = data.list.find((s) => s.id === id)
      if (summary) summary.avatarBlobKey = key
      await saveData(data)
      return key
    },

    async bindToSession() {},
    async unbindFromSession() {},
  }
}

let _characterStore: CharacterStore | null = null

export function getCharacterStore(): CharacterStore {
  if (!_characterStore) {
    _characterStore = createCharacterStore()
  }
  return _characterStore
}
