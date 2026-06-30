import { v4 as uuidv4 } from 'uuid'
import storage from '@/storage'
import { type WorldBookFile, WorldBookFileSchema, DEFAULT_WORLD_BOOK_SETTINGS } from './types'

interface WorldBookStoreData {
  books: Record<string, WorldBookFile>
  characterBindings: Record<string, string> // characterId → worldBookId
}

export interface WorldBookStore {
  list(): Promise<{ id: string; name: string; entryCount: number }[]>
  get(id: string): Promise<WorldBookFile | null>
  create(book: WorldBookFile): Promise<string>
  update(id: string, book: Partial<WorldBookFile>): Promise<void>
  delete(id: string): Promise<void>
  importFromJSON(file: File): Promise<{ id: string; book: WorldBookFile }>
  bindToCharacter(characterId: string, worldBookId: string): Promise<void>
  unbindFromCharacter(characterId: string): Promise<void>
  getForCharacter(characterId: string): Promise<WorldBookFile | null>
  getBoundBookId(characterId: string): Promise<string | null>
}

export function createWorldBookStore(): WorldBookStore {
  const dataKey = 'world_books_store'

  async function getData(): Promise<WorldBookStoreData> {
    return storage.getItem<WorldBookStoreData>(dataKey, { books: {}, characterBindings: {} })
  }

  async function saveData(data: WorldBookStoreData): Promise<void> {
    await storage.setItemNow(dataKey, data)
  }

  return {
    async list() {
      const data = await getData()
      return Object.entries(data.books).map(([id, book]) => ({
        id,
        name: (book as any).name || 'Untitled',
        entryCount: Object.keys(book.entries || {}).length,
      }))
    },

    async get(id) {
      const data = await getData()
      return data.books[id] || null
    },

    async create(book) {
      const data = await getData()
      const id = uuidv4()
      data.books[id] = book
      await saveData(data)
      return id
    },

    async update(id, partial) {
      const data = await getData()
      if (!data.books[id]) throw new Error(`World book ${id} not found`)
      data.books[id] = { ...data.books[id], ...partial } as WorldBookFile
      await saveData(data)
    },

    async delete(id) {
      const data = await getData()
      delete data.books[id]
      // Clean bindings
      for (const [charId, bookId] of Object.entries(data.characterBindings)) {
        if (bookId === id) delete data.characterBindings[charId]
      }
      await saveData(data)
    },

    async importFromJSON(file) {
      const { parseWorldBookJSON } = await import('./parser')
      const book = await parseWorldBookJSON(file)
      const id = await this.create(book)
      return { id, book }
    },

    async bindToCharacter(characterId, worldBookId) {
      const data = await getData()
      data.characterBindings[characterId] = worldBookId
      await saveData(data)
    },

    async unbindFromCharacter(characterId) {
      const data = await getData()
      delete data.characterBindings[characterId]
      await saveData(data)
    },

    async getForCharacter(characterId) {
      const data = await getData()
      const bookId = data.characterBindings[characterId]
      if (!bookId) return null
      return data.books[bookId] || null
    },

    async getBoundBookId(characterId) {
      const data = await getData()
      return data.characterBindings[characterId] || null
    },
  }
}

let _worldBookStore: WorldBookStore | null = null

export function getWorldBookStore(): WorldBookStore {
  if (!_worldBookStore) {
    _worldBookStore = createWorldBookStore()
  }
  return _worldBookStore
}