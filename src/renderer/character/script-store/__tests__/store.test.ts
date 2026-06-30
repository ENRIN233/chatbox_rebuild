import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createScriptStore } from '../store'

vi.mock('@/storage', () => ({
  default: {
    getItem: vi.fn(),
    setItemNow: vi.fn(),
  },
}))

import storage from '@/storage'
const mockStorage = vi.mocked(storage)

describe('scriptStore', () => {
  let store: ReturnType<typeof createScriptStore>

  beforeEach(() => {
    vi.clearAllMocks()
    store = createScriptStore()
  })

  describe('list', () => {
    it('returns empty array when no scripts exist', async () => {
      mockStorage.getItem.mockResolvedValue({ global: [] })
      const list = await store.list('global')
      expect(list).toEqual([])
    })

    it('returns all script trees from global', async () => {
      const trees = [
        { type: 'script', id: 's1', name: 'Script 1' },
        { type: 'folder', id: 'f1', scripts: [] },
      ]
      mockStorage.getItem.mockResolvedValue({ global: trees })
      const list = await store.list('global')
      expect(list).toHaveLength(2)
      expect(list[0].id).toBe('s1')
    })
  })

  describe('get', () => {
    it('returns null for non-existent id', async () => {
      mockStorage.getItem.mockResolvedValue({ global: [] })
      const result = await store.get('global', 'missing')
      expect(result).toBeNull()
    })

    it('returns the matching tree', async () => {
      const trees = [
        { type: 'script', id: 's1', name: 'Found' },
      ]
      mockStorage.getItem.mockResolvedValue({ global: trees })
      const result = await store.get('global', 's1')
      expect(result?.id).toBe('s1')
    })
  })

  describe('create', () => {
    it('adds a script tree and returns its id', async () => {
      mockStorage.getItem.mockResolvedValue({ global: [] })
      const tree = { type: 'script' as const, id: 's-new', name: 'New' }
      const id = await store.create('global', tree as any)
      expect(id).toBe('s-new')
      const setCall = mockStorage.setItemNow.mock.calls.find(c => c[0] === 'script_trees')
      expect(setCall).toBeDefined()
      const data = setCall![1] as any
      expect(data.global).toHaveLength(1)
      expect(data.global[0].id).toBe('s-new')
    })
  })

  describe('update', () => {
    it('updates an existing tree', async () => {
      const trees = [
        { type: 'script', id: 's1', name: 'Old name' },
      ]
      mockStorage.getItem.mockResolvedValue({ global: trees })
      await store.update('global', 's1', { name: 'New name' })
      const setCall = mockStorage.setItemNow.mock.calls.find(c => c[0] === 'script_trees')
      expect(setCall).toBeDefined()
      const data = setCall![1] as any
      expect(data.global[0].name).toBe('New name')
    })

    it('throws for non-existent id', async () => {
      mockStorage.getItem.mockResolvedValue({ global: [] })
      await expect(store.update('global', 'missing', { name: 'x' })).rejects.toThrow()
    })
  })

  describe('delete', () => {
    it('removes a tree by id', async () => {
      const trees = [
        { type: 'script', id: 's1' },
        { type: 'script', id: 's2' },
      ]
      mockStorage.getItem.mockResolvedValue({ global: trees })
      await store.delete('global', 's1')
      const setCall = mockStorage.setItemNow.mock.calls.find(c => c[0] === 'script_trees')
      expect(setCall).toBeDefined()
      const data = setCall![1] as any
      expect(data.global).toHaveLength(1)
      expect(data.global[0].id).toBe('s2')
    })
  })

  describe('importFromJSON', () => {
    it('parses JSON and imports script trees', async () => {
      mockStorage.getItem.mockResolvedValue({ global: [] })
      const json = JSON.stringify([{ id: 'i1', type: 'script', name: 'Imported' }])
      const imported = await store.importFromJSON(json)
      expect(imported).toHaveLength(1)
      expect(imported[0].id).toBe('i1')
    })

    it('wraps single object in an array', async () => {
      mockStorage.getItem.mockResolvedValue({ global: [] })
      const json = JSON.stringify({ id: 'single', type: 'script', name: 'Solo' })
      const imported = await store.importFromJSON(json)
      expect(imported).toHaveLength(1)
      expect(imported[0].id).toBe('single')
    })
  })
})
