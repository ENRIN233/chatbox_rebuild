import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPresetStore } from '../store'

vi.mock('@/storage', () => ({
  default: {
    getItem: vi.fn(),
    setItemNow: vi.fn(),
  },
}))

import storage from '@/storage'
const mockStorage = vi.mocked(storage)

describe('presetStore', () => {
  let store: ReturnType<typeof createPresetStore>

  beforeEach(() => {
    vi.clearAllMocks()
    store = createPresetStore()
  })

  describe('list', () => {
    it('returns empty array when no presets exist', async () => {
      mockStorage.getItem.mockResolvedValue({ presets: {} })
      const list = await store.list()
      expect(list).toEqual([])
    })

    it('returns id/name summaries', async () => {
      mockStorage.getItem.mockResolvedValue({
        presets: {
          'p1': { name: 'Preset One' },
          'p2': { name: 'Preset Two' },
        },
      })
      const list = await store.list()
      expect(list).toHaveLength(2)
      expect(list[0].id).toBe('p1')
      expect(list[0].name).toBe('Preset One')
    })
  })

  describe('get', () => {
    it('returns null for non-existent id', async () => {
      mockStorage.getItem.mockResolvedValue({ presets: {} })
      const result = await store.get('missing')
      expect(result).toBeNull()
    })

    it('returns the preset data', async () => {
      mockStorage.getItem.mockResolvedValue({
        presets: { 'p1': { name: 'Found', main_prompt: 'Hello' } },
      })
      const result = await store.get('p1')
      expect(result?.name).toBe('Found')
    })
  })

  describe('create', () => {
    it('stores preset and returns generated id', async () => {
      mockStorage.getItem.mockResolvedValue({ presets: {} })
      const preset = { name: 'New Preset', main_prompt: 'Be {{char}}' } as any
      const id = await store.create(preset)
      expect(id).toBeTruthy()
      expect(typeof id).toBe('string')
      const setCall = mockStorage.setItemNow.mock.calls.find(c => c[0] === 'presets_store')
      expect(setCall).toBeDefined()
      const data = setCall![1] as any
      expect(data.presets[id].name).toBe('New Preset')
    })
  })

  describe('update', () => {
    it('updates existing preset', async () => {
      mockStorage.getItem.mockResolvedValue({
        presets: { 'p1': { name: 'Old', main_prompt: 'Old prompt' } },
      })
      await store.update('p1', { name: 'Updated' })
      const setCall = mockStorage.setItemNow.mock.calls.find(c => c[0] === 'presets_store')
      expect(setCall).toBeDefined()
      const data = setCall![1] as any
      expect(data.presets['p1'].name).toBe('Updated')
    })

    it('throws for non-existent id', async () => {
      mockStorage.getItem.mockResolvedValue({ presets: {} })
      await expect(store.update('missing', { name: 'x' })).rejects.toThrow()
    })
  })

  describe('delete', () => {
    it('removes a preset by id', async () => {
      mockStorage.getItem.mockResolvedValue({
        presets: { 'p1': { name: 'A' }, 'p2': { name: 'B' } },
      })
      await store.delete('p1')
      const setCall = mockStorage.setItemNow.mock.calls.find(c => c[0] === 'presets_store')
      expect(setCall).toBeDefined()
      const data = setCall![1] as any
      expect(data.presets['p1']).toBeUndefined()
      expect(data.presets['p2']).toBeDefined()
    })
  })

  describe('importFromJSON', () => {
    it('imports a File and creates a preset', async () => {
      mockStorage.getItem.mockResolvedValue({ presets: {} })
      const file = new File(['{"name": "Imported", "main_prompt": "Hello"}'], 'preset.json', { type: 'application/json' })
      const result = await store.importFromJSON(file)
      expect(result.id).toBeTruthy()
      expect(result.preset.name).toBe('Imported')
    })
  })
})
