import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createWorldBookStore } from '../store'
import type { WorldBookFile, WorldEntry } from '../types'

// Mock storage
vi.mock('@/storage', () => ({
  default: {
    getItem: vi.fn(),
    setItemNow: vi.fn(),
    delBlob: vi.fn(),
  },
}))

import storage from '@/storage'
const mockStorage = vi.mocked(storage)

function makeBook(overrides?: Partial<WorldBookFile>): WorldBookFile {
  return {
    entries: {
      'entry-1': {
        id: 'entry-1',
        keys: ['test'],
        content: 'Test content',
        enabled: true,
      },
    },
    name: 'Test World',
    scanDepth: 10,
    budget: 2048,
    ...overrides,
  } as WorldBookFile
}

describe('worldBookStore', () => {
  let store: ReturnType<typeof createWorldBookStore>

  beforeEach(() => {
    vi.clearAllMocks()
    store = createWorldBookStore()
  })

  describe('list', () => {
    it('returns empty array when no books exist', async () => {
      mockStorage.getItem.mockResolvedValue({ books: {}, characterBindings: {} })
      const list = await store.list()
      expect(list).toEqual([])
    })

    it('returns summaries with name and entryCount', async () => {
      const book = makeBook()
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: {},
      })
      const list = await store.list()
      expect(list).toHaveLength(1)
      expect(list[0].id).toBe('book-1')
      expect(list[0].name).toBe('Test World')
      expect(list[0].entryCount).toBe(1)
    })
  })

  describe('create', () => {
    it('stores a book and returns id', async () => {
      mockStorage.getItem.mockResolvedValue({ books: {}, characterBindings: {} })
      const book = makeBook()
      const id = await store.create(book)
      expect(id).toBeTruthy()
      expect(typeof id).toBe('string')
      expect(mockStorage.setItemNow).toHaveBeenCalled()
      const setCall = mockStorage.setItemNow.mock.calls.find(c => c[0] === 'world_books_store')
      expect(setCall).toBeDefined()
      const data = setCall![1] as { books: Record<string, WorldBookFile>; characterBindings: Record<string, string> }
      expect(data.books[id]).toEqual(book)
    })
  })

  describe('get', () => {
    it('returns null for non-existent book', async () => {
      mockStorage.getItem.mockResolvedValue({ books: {}, characterBindings: {} })
      const result = await store.get('non-existent')
      expect(result).toBeNull()
    })

    it('returns the book for existing id', async () => {
      const book = makeBook()
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: {},
      })
      const result = await store.get('book-1')
      expect(result).toEqual(book)
    })
  })

  describe('delete', () => {
    it('removes a book', async () => {
      const book = makeBook()
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: {},
      })
      await store.delete('book-1')
      const setCall = mockStorage.setItemNow.mock.calls.find(c => c[0] === 'world_books_store')
      expect(setCall).toBeDefined()
      const data = setCall![1] as { books: Record<string, WorldBookFile>; characterBindings: Record<string, string> }
      expect(data.books['book-1']).toBeUndefined()
    })

    it('cleans up character bindings when deleting a book', async () => {
      const book = makeBook()
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: { 'char-a': 'book-1', 'char-b': 'book-2' },
      })
      await store.delete('book-1')
      const setCall = mockStorage.setItemNow.mock.calls.find(c => c[0] === 'world_books_store')
      expect(setCall).toBeDefined()
      const data = setCall![1] as { books: Record<string, WorldBookFile>; characterBindings: Record<string, string> }
      expect(data.books['book-1']).toBeUndefined()
      expect(data.characterBindings['char-a']).toBeUndefined()
      expect(data.characterBindings['char-b']).toBe('book-2')
    })
  })

  describe('bindToCharacter + getForCharacter', () => {
    it('roundtrips binding and retrieval', async () => {
      const book = makeBook()
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: {},
      })
      await store.bindToCharacter('char-xyz', 'book-1')

      // getForCharacter reads fresh from storage
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: { 'char-xyz': 'book-1' },
      })
      const result = await store.getForCharacter('char-xyz')
      expect(result).toEqual(book)
    })

    it('returns null for unbound character', async () => {
      mockStorage.getItem.mockResolvedValue({
        books: {},
        characterBindings: {},
      })
      const result = await store.getForCharacter('unbound-char')
      expect(result).toBeNull()
    })

    it('unbind removes the binding', async () => {
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': makeBook() },
        characterBindings: { 'char-xyz': 'book-1' },
      })
      await store.unbindFromCharacter('char-xyz')
      const setCall = mockStorage.setItemNow.mock.calls.find(c => c[0] === 'world_books_store')
      expect(setCall).toBeDefined()
      const data = setCall![1] as { books: Record<string, WorldBookFile>; characterBindings: Record<string, string> }
      expect(data.characterBindings['char-xyz']).toBeUndefined()
    })
  })

  // ── New P2 methods ──

  describe('addEntry', () => {
    it('adds an entry to an existing book and returns its ID', async () => {
      const book = makeBook()
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: {},
      })

      const newEntry: WorldEntry = {
        id: 'entry-new',
        keys: ['newkey'],
        content: 'New entry content',
        enabled: true,
      } as WorldEntry

      const entryId = await store.addEntry('book-1', newEntry)

      expect(entryId).toBe('entry-new')
      const setCall = mockStorage.setItemNow.mock.calls.find(c => c[0] === 'world_books_store')
      expect(setCall).toBeDefined()
      const data = setCall![1] as { books: Record<string, WorldBookFile>; characterBindings: Record<string, string> }
      expect(data.books['book-1'].entries['entry-new']).toEqual(newEntry)
      // Existing entry preserved
      expect(data.books['book-1'].entries['entry-1']).toEqual(book.entries['entry-1'])
    })

    it('throws if book does not exist', async () => {
      mockStorage.getItem.mockResolvedValue({ books: {}, characterBindings: {} })

      const entry = { id: 'e1', keys: [], content: '', enabled: true } as unknown as WorldEntry
      await expect(store.addEntry('non-existent', entry)).rejects.toThrow('not found')
    })
  })

  describe('updateEntry', () => {
    it('updates partial fields on an existing entry', async () => {
      const book = makeBook()
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: {},
      })

      await store.updateEntry('book-1', 'entry-1', { content: 'Updated content', probability: 50 })

      const setCall = mockStorage.setItemNow.mock.calls.find(c => c[0] === 'world_books_store')
      expect(setCall).toBeDefined()
      const data = setCall![1] as { books: Record<string, WorldBookFile>; characterBindings: Record<string, string> }
      expect(data.books['book-1'].entries['entry-1'].content).toBe('Updated content')
      expect(data.books['book-1'].entries['entry-1'].probability).toBe(50)
      // Unchanged fields preserved
      expect(data.books['book-1'].entries['entry-1'].keys).toEqual(['test'])
      expect(data.books['book-1'].entries['entry-1'].id).toBe('entry-1')
    })

    it('throws if book does not exist', async () => {
      mockStorage.getItem.mockResolvedValue({ books: {}, characterBindings: {} })
      await expect(store.updateEntry('no-book', 'e1', { content: 'x' })).rejects.toThrow('not found')
    })

    it('throws if entry does not exist', async () => {
      const book = makeBook()
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: {},
      })
      await expect(store.updateEntry('book-1', 'no-entry', { content: 'x' })).rejects.toThrow('not found')
    })
  })

  describe('deleteEntry', () => {
    it('removes an entry from a book', async () => {
      const book = makeBook()
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: {},
      })

      await store.deleteEntry('book-1', 'entry-1')

      const setCall = mockStorage.setItemNow.mock.calls.find(c => c[0] === 'world_books_store')
      expect(setCall).toBeDefined()
      const data = setCall![1] as { books: Record<string, WorldBookFile>; characterBindings: Record<string, string> }
      expect(data.books['book-1'].entries['entry-1']).toBeUndefined()
    })

    it('throws if book does not exist', async () => {
      mockStorage.getItem.mockResolvedValue({ books: {}, characterBindings: {} })
      await expect(store.deleteEntry('no-book', 'e1')).rejects.toThrow('not found')
    })

    it('throws if entry does not exist', async () => {
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': makeBook() },
        characterBindings: {},
      })
      await expect(store.deleteEntry('book-1', 'no-entry')).rejects.toThrow('not found')
    })
  })

  describe('getEntry', () => {
    it('returns null for non-existent entry', async () => {
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': makeBook() },
        characterBindings: {},
      })
      const result = await store.getEntry('book-1', 'no-entry')
      expect(result).toBeNull()
    })

    it('returns the entry for an existing entry', async () => {
      const book = makeBook()
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: {},
      })
      const result = await store.getEntry('book-1', 'entry-1')
      expect(result).toEqual(book.entries['entry-1'])
    })
  })

  describe('listEntries', () => {
    it('returns all entries for a book', async () => {
      const book = makeBook({
        entries: {
          'e1': { id: 'e1', keys: ['a'], content: 'A', enabled: true } as WorldEntry,
          'e2': { id: 'e2', keys: ['b'], content: 'B', enabled: false } as WorldEntry,
        },
      })
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: {},
      })

      const entries = await store.listEntries('book-1')
      expect(entries).toHaveLength(2)
      expect(entries.find(e => e.id === 'e1')?.content).toBe('A')
      expect(entries.find(e => e.id === 'e2')?.content).toBe('B')
    })

    it('returns empty array for book with no entries', async () => {
      const book = makeBook({ entries: {} })
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: {},
      })
      const entries = await store.listEntries('book-1')
      expect(entries).toEqual([])
    })
  })

  describe('updateSettings', () => {
    it('updates partial settings on a book', async () => {
      const book = makeBook()
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: {},
      })

      await store.updateSettings('book-1', { scanDepth: 20, budget: 4096 })

      const setCall = mockStorage.setItemNow.mock.calls.find(c => c[0] === 'world_books_store')
      expect(setCall).toBeDefined()
      const data = setCall![1] as { books: Record<string, WorldBookFile>; characterBindings: Record<string, string> }
      expect(data.books['book-1'].scanDepth).toBe(20)
      expect(data.books['book-1'].budget).toBe(4096)
      // Unchanged fields preserved
      expect(data.books['book-1'].name).toBe('Test World')
    })

    it('throws if book does not exist', async () => {
      mockStorage.getItem.mockResolvedValue({ books: {}, characterBindings: {} })
      await expect(store.updateSettings('no-book', { scanDepth: 5 })).rejects.toThrow('not found')
    })
  })

  describe('exportToJSON', () => {
    it('creates a Blob with correct SillyTavern format', async () => {
      const book = makeBook({ name: 'My Export Book', scanDepth: 15, budget: 3000 })
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: {},
      })

      const blob = await store.exportToJSON('book-1')
      expect(blob).toBeInstanceOf(Blob)
      expect(blob.type).toBe('application/json')

      const text = await blob.text()
      const parsed = JSON.parse(text)
      expect(parsed.name).toBe('My Export Book')
      expect(parsed.entries).toEqual(book.entries)
      expect(parsed.scanDepth).toBe(15)
      expect(parsed.budget).toBe(3000)
    })

    it('throws if book does not exist', async () => {
      mockStorage.getItem.mockResolvedValue({ books: {}, characterBindings: {} })
      await expect(store.exportToJSON('no-book')).rejects.toThrow('not found')
    })
  })

  describe('testMatch', () => {
    it('returns activated entries for matching text', async () => {
      const book = makeBook()
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: {},
      })

      const results = await store.testMatch('book-1', 'This text contains test keyword', 'Character')
      expect(Array.isArray(results)).toBe(true)
      expect(results.length).toBeGreaterThan(0)
      expect(results[0].entry.id).toBe('entry-1')
    })

    it('returns empty array for non-matching text', async () => {
      const book = makeBook()
      mockStorage.getItem.mockResolvedValue({
        books: { 'book-1': book },
        characterBindings: {},
      })

      const results = await store.testMatch('book-1', 'No keywords here', 'Character')
      expect(results).toEqual([])
    })

    it('throws if book does not exist', async () => {
      mockStorage.getItem.mockResolvedValue({ books: {}, characterBindings: {} })
      await expect(store.testMatch('no-book', 'test', 'Char')).rejects.toThrow('not found')
    })
  })
})