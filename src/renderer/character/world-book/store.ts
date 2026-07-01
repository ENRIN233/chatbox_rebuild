import { v4 as uuidv4 } from 'uuid'
import storage from '@/storage'
import { type WorldBookFile, type WorldEntry, type WorldBookSettings, type ActivatedEntry, WorldBookFileSchema, DEFAULT_WORLD_BOOK_SETTINGS } from './types'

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

  // P2: Entry CRUD
  addEntry(bookId: string, entry: WorldEntry): Promise<string>
  updateEntry(bookId: string, entryId: string, updates: Partial<WorldEntry>): Promise<void>
  deleteEntry(bookId: string, entryId: string): Promise<void>
  getEntry(bookId: string, entryId: string): Promise<WorldEntry | null>
  listEntries(bookId: string): Promise<WorldEntry[]>
  updateSettings(bookId: string, settings: Partial<WorldBookSettings>): Promise<void>
  exportToJSON(bookId: string): Promise<Blob>
  testMatch(bookId: string, text: string, charName?: string): Promise<ActivatedEntry[]>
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

    // ── P2: Entry CRUD ──

    async addEntry(bookId, entry) {
      const data = await getData()
      const book = data.books[bookId]
      if (!book) throw new Error(`World book ${bookId} not found`)
      book.entries[entry.id] = entry
      await saveData(data)
      return entry.id
    },

    async updateEntry(bookId, entryId, updates) {
      const data = await getData()
      const book = data.books[bookId]
      if (!book) throw new Error(`World book ${bookId} not found`)
      if (!book.entries[entryId]) throw new Error(`Entry ${entryId} not found in book ${bookId}`)
      book.entries[entryId] = { ...book.entries[entryId], ...updates }
      await saveData(data)
    },

    async deleteEntry(bookId, entryId) {
      const data = await getData()
      const book = data.books[bookId]
      if (!book) throw new Error(`World book ${bookId} not found`)
      if (!book.entries[entryId]) throw new Error(`Entry ${entryId} not found in book ${bookId}`)
      delete book.entries[entryId]
      await saveData(data)
    },

    async getEntry(bookId, entryId) {
      const data = await getData()
      const book = data.books[bookId]
      if (!book) return null
      return book.entries[entryId] || null
    },

    async listEntries(bookId) {
      const data = await getData()
      const book = data.books[bookId]
      if (!book) return []
      return Object.values(book.entries)
    },

    async updateSettings(bookId, settings) {
      const data = await getData()
      const book = data.books[bookId]
      if (!book) throw new Error(`World book ${bookId} not found`)
      data.books[bookId] = { ...book, ...settings }
      await saveData(data)
    },

    async exportToJSON(bookId) {
      const data = await getData()
      const book = data.books[bookId]
      if (!book) throw new Error(`World book ${bookId} not found`)
      const exportData = {
        name: book.name,
        entries: book.entries,
        scanDepth: book.scanDepth,
        includeNames: book.includeNames,
        budget: book.budget,
        contextPercent: book.contextPercent,
        minActivations: book.minActivations,
        maxDepth: book.maxDepth,
        maxRecursionSteps: book.maxRecursionSteps,
        caseSensitiveKeys: book.caseSensitiveKeys,
        matchWholeWords: book.matchWholeWords,
        insertionStrategy: book.insertionStrategy,
        alertOnOverflow: book.alertOnOverflow,
      }
      const json = JSON.stringify(exportData, null, 2)
      return new Blob([json], { type: 'application/json' })
    },

    async testMatch(bookId, text, charName) {
      const data = await getData()
      const book = data.books[bookId]
      if (!book) throw new Error(`World book ${bookId} not found`)
      const { matchWorldEntries } = await import('./matcher')
      const entries = Object.values(book.entries)
      const settings: WorldBookSettings = {
        scanDepth: book.scanDepth ?? DEFAULT_WORLD_BOOK_SETTINGS.scanDepth,
        includeNames: book.includeNames ?? DEFAULT_WORLD_BOOK_SETTINGS.includeNames,
        budget: book.budget ?? DEFAULT_WORLD_BOOK_SETTINGS.budget,
        contextPercent: book.contextPercent ?? DEFAULT_WORLD_BOOK_SETTINGS.contextPercent,
        minActivations: book.minActivations ?? DEFAULT_WORLD_BOOK_SETTINGS.minActivations,
        maxDepth: book.maxDepth ?? DEFAULT_WORLD_BOOK_SETTINGS.maxDepth,
        maxRecursionSteps: book.maxRecursionSteps ?? DEFAULT_WORLD_BOOK_SETTINGS.maxRecursionSteps,
        caseSensitiveKeys: book.caseSensitiveKeys ?? DEFAULT_WORLD_BOOK_SETTINGS.caseSensitiveKeys,
        matchWholeWords: book.matchWholeWords ?? DEFAULT_WORLD_BOOK_SETTINGS.matchWholeWords,
        insertionStrategy: book.insertionStrategy ?? DEFAULT_WORLD_BOOK_SETTINGS.insertionStrategy,
        alertOnOverflow: book.alertOnOverflow ?? DEFAULT_WORLD_BOOK_SETTINGS.alertOnOverflow,
        vectorStorageEnabled: book.vectorStorageEnabled ?? DEFAULT_WORLD_BOOK_SETTINGS.vectorStorageEnabled,
        vectorMaxEntries: book.vectorMaxEntries ?? DEFAULT_WORLD_BOOK_SETTINGS.vectorMaxEntries,
        vectorQueryMessages: book.vectorQueryMessages ?? DEFAULT_WORLD_BOOK_SETTINGS.vectorQueryMessages,
      }
      return matchWorldEntries(entries, {
        messages: text,
        charName: charName || '',
        extraSources: [],
        generationType: 'normal',
      }, settings)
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