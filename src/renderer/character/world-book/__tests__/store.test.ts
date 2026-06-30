import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createWorldBookStore } from '../store'
import type { WorldBookFile } from '../types'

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
      ;(book as any).name = 'Test World'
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
})