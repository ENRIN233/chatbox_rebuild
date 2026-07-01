import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SCRIPT_STORAGE_KEY } from '../types'
import type { ScriptStoreData, ScriptTree } from '../types'

// In-memory storage mock
const mockStore: Record<string, unknown> = {}

vi.mock('@/storage', () => ({
  default: {
    getItem: vi.fn(async <T>(key: string, initialValue: T): Promise<T> => {
      if (key in mockStore) {
        return Promise.resolve(mockStore[key] as T)
      }
      return Promise.resolve(initialValue)
    }),
    setItemNow: vi.fn(async <T>(key: string, value: T): Promise<void> => {
      mockStore[key] = value
      return Promise.resolve()
    }),
  },
}))

// Import AFTER mocks are set up
import { createScriptStore, getScriptStore } from '../store'

function makeScript(overrides: Partial<ScriptTree> = {}): ScriptTree {
  return {
    type: 'script',
    enabled: false,
    name: 'test-script',
    id: overrides.id || 'test-id-1',
    content: '',
    info: '',
    button: { enabled: true, buttons: [] },
    data: {},
    export_with: { data: true, button: true },
    ...overrides,
  } as ScriptTree
}

function makeFolder(overrides: Partial<ScriptTree> = {}): ScriptTree {
  return {
    type: 'folder',
    enabled: false,
    name: 'test-folder',
    id: overrides.id || 'folder-id-1',
    icon: 'fa-solid fa-folder',
    color: '#888888',
    scripts: [],
    ...overrides,
  } as ScriptTree
}

describe('ScriptStore', () => {
  let store: ReturnType<typeof createScriptStore>

  beforeEach(() => {
    // Clear the in-memory mock store
    Object.keys(mockStore).forEach((key) => delete mockStore[key])
    vi.clearAllMocks()
    store = createScriptStore()
  })

  // ==========================================
  // Global target (existing behavior)
  // ==========================================
  describe('global target', () => {
    it('list returns empty array initially', async () => {
      const trees = await store.list('global')
      expect(trees).toEqual([])
    })

    it('create adds a script and returns its id', async () => {
      const id = await store.create('global', makeScript({ name: 'my-script' }))
      expect(id).toBe('test-id-1')

      const trees = await store.list('global')
      expect(trees).toHaveLength(1)
      expect(trees[0]).toMatchObject({ name: 'my-script', id: 'test-id-1' })
    })

    it('create assigns a uuid if no id is provided', async () => {
      const id = await store.create('global', makeScript({ id: '' }))
      expect(id).toBeTruthy()
      expect(typeof id).toBe('string')

      const trees = await store.list('global')
      expect(trees).toHaveLength(1)
      expect(trees[0].id).toBe(id)
    })

    it('get retrieves a script by id', async () => {
      await store.create('global', makeScript({ id: 'abc-123' }))
      const found = await store.get('global', 'abc-123')
      expect(found).not.toBeNull()
      expect(found!.id).toBe('abc-123')
    })

    it('get returns null for non-existent id', async () => {
      const found = await store.get('global', 'non-existent')
      expect(found).toBeNull()
    })

    it('update modifies existing script fields', async () => {
      await store.create('global', makeScript({ id: 'upd-1', name: 'old-name' }))
      await store.update('global', 'upd-1', { name: 'new-name' })

      const updated = await store.get('global', 'upd-1')
      expect(updated).not.toBeNull()
      expect(updated!.name).toBe('new-name')
    })

    it('update throws for non-existent id', async () => {
      await expect(store.update('global', 'no-such-id', { name: 'x' })).rejects.toThrow(
        /not found/i,
      )
    })

    it('delete removes a script', async () => {
      await store.create('global', makeScript({ id: 'del-1' }))
      await store.delete('global', 'del-1')

      const trees = await store.list('global')
      expect(trees).toHaveLength(0)
    })

    it('delete does not throw for non-existent id', async () => {
      await expect(store.delete('global', 'no-such-id')).resolves.toBeUndefined()
    })

    it('list returns created scripts in order', async () => {
      await store.create('global', makeScript({ id: 'first', name: 'first' }))
      await store.create('global', makeScript({ id: 'second', name: 'second' }))

      const trees = await store.list('global')
      expect(trees).toHaveLength(2)
      expect(trees[0].id).toBe('first')
      expect(trees[1].id).toBe('second')
    })

    it('importFromJSON imports an array of scripts to global', async () => {
      const json = JSON.stringify([
        { id: 'imp-1', name: 'imported-1', type: 'script' },
        { id: 'imp-2', name: 'imported-2', type: 'script' },
      ])
      const imported = await store.importFromJSON(json)

      expect(imported).toHaveLength(2)
      expect(imported[0]).toMatchObject({ id: 'imp-1', name: 'imported-1' })
      expect(imported[1]).toMatchObject({ id: 'imp-2', name: 'imported-2' })

      const trees = await store.list('global')
      expect(trees).toHaveLength(2)
    })

    it('importFromJSON imports a single script object', async () => {
      const json = JSON.stringify({ id: 'single-1', name: 'single-script', type: 'script' })

      const imported = await store.importFromJSON(json)
      expect(imported).toHaveLength(1)
      expect(imported[0]).toMatchObject({ id: 'single-1', name: 'single-script' })

      const trees = await store.list('global')
      expect(trees).toHaveLength(1)
    })

    it('importFromJSON supports folders', async () => {
      const json = JSON.stringify({
        id: 'folder-imp',
        name: 'imported-folder',
        type: 'folder',
        scripts: [{ id: 'nested', name: 'nested-script', type: 'script' }],
      })

      const imported = await store.importFromJSON(json)
      expect(imported).toHaveLength(1)
      expect(imported[0].type).toBe('folder')
    })
  })

  // ==========================================
  // Character target (new)
  // ==========================================
  describe('character target', () => {
    const charId = 'character-1'
    const otherCharId = 'character-2'

    it('list without bindId returns empty array', async () => {
      const trees = await store.list('character')
      expect(trees).toEqual([])
    })

    it('list with bindId returns empty array initially', async () => {
      const trees = await store.list('character', charId)
      expect(trees).toEqual([])
    })

    it('create adds a script for a character', async () => {
      const id = await store.create('character', makeScript({ id: 'char-script-1' }), charId)

      expect(id).toBe('char-script-1')

      const trees = await store.list('character', charId)
      expect(trees).toHaveLength(1)
      expect(trees[0].id).toBe('char-script-1')
    })

    it('get retrieves a character script by id', async () => {
      await store.create('character', makeScript({ id: 'abc-123', name: 'char-script' }), charId)

      const found = await store.get('character', 'abc-123', charId)
      expect(found).not.toBeNull()
      expect(found!.name).toBe('char-script')
    })

    it('get returns null for non-existent id', async () => {
      const found = await store.get('character', 'no-such-id', charId)
      expect(found).toBeNull()
    })

    it('get returns null for wrong bindId', async () => {
      await store.create('character', makeScript({ id: 'abc-123' }), charId)

      // Same id but different character
      const found = await store.get('character', 'abc-123', otherCharId)
      expect(found).toBeNull()
    })

    it('update modifies a character script', async () => {
      await store.create('character', makeScript({ id: 'upd-1', name: 'old-name' }), charId)
      await store.update('character', 'upd-1', { name: 'new-name' }, charId)

      const updated = await store.get('character', 'upd-1', charId)
      expect(updated!.name).toBe('new-name')
    })

    it('update throws for non-existent id', async () => {
      await expect(
        store.update('character', 'no-such-id', { name: 'x' }, charId),
      ).rejects.toThrow(/not found/i)
    })

    it('delete removes a character script', async () => {
      await store.create('character', makeScript({ id: 'del-1' }), charId)
      await store.delete('character', 'del-1', charId)

      const trees = await store.list('character', charId)
      expect(trees).toHaveLength(0)
    })

    it('characters have isolated script lists', async () => {
      // Add scripts to two different characters
      await store.create('character', makeScript({ id: 'char-a-1', name: 'char-a-script' }), charId)
      await store.create(
        'character',
        makeScript({ id: 'char-b-1', name: 'char-b-script' }),
        otherCharId,
      )

      const charATrees = await store.list('character', charId)
      const charBTrees = await store.list('character', otherCharId)

      expect(charATrees).toHaveLength(1)
      expect(charATrees[0].name).toBe('char-a-script')
      expect(charBTrees).toHaveLength(1)
      expect(charBTrees[0].name).toBe('char-b-script')
    })
  })

  // ==========================================
  // Preset target (new)
  // ==========================================
  describe('preset target', () => {
    const presetId = 'preset-1'
    const otherPresetId = 'preset-2'

    it('list without bindId returns empty array', async () => {
      const trees = await store.list('preset')
      expect(trees).toEqual([])
    })

    it('list with bindId returns empty array initially', async () => {
      const trees = await store.list('preset', presetId)
      expect(trees).toEqual([])
    })

    it('create adds a script for a preset', async () => {
      const id = await store.create('preset', makeScript({ id: 'preset-script-1' }), presetId)

      expect(id).toBe('preset-script-1')

      const trees = await store.list('preset', presetId)
      expect(trees).toHaveLength(1)
      expect(trees[0].id).toBe('preset-script-1')
    })

    it('get retrieves a preset script by id', async () => {
      await store.create('preset', makeScript({ id: 'abc-123', name: 'preset-script' }), presetId)

      const found = await store.get('preset', 'abc-123', presetId)
      expect(found).not.toBeNull()
      expect(found!.name).toBe('preset-script')
    })

    it('get returns null for non-existent id', async () => {
      const found = await store.get('preset', 'no-such-id', presetId)
      expect(found).toBeNull()
    })

    it('get returns null for wrong bindId', async () => {
      await store.create('preset', makeScript({ id: 'abc-123' }), presetId)

      const found = await store.get('preset', 'abc-123', otherPresetId)
      expect(found).toBeNull()
    })

    it('update modifies a preset script', async () => {
      await store.create('preset', makeScript({ id: 'upd-1', name: 'old-name' }), presetId)
      await store.update('preset', 'upd-1', { name: 'new-name' }, presetId)

      const updated = await store.get('preset', 'upd-1', presetId)
      expect(updated!.name).toBe('new-name')
    })

    it('update throws for non-existent id', async () => {
      await expect(store.update('preset', 'no-such-id', { name: 'x' }, presetId)).rejects.toThrow(
        /not found/i,
      )
    })

    it('delete removes a preset script', async () => {
      await store.create('preset', makeScript({ id: 'del-1' }), presetId)
      await store.delete('preset', 'del-1', presetId)

      const trees = await store.list('preset', presetId)
      expect(trees).toHaveLength(0)
    })

    it('presets have isolated script lists', async () => {
      await store.create('preset', makeScript({ id: 'a-1', name: 'preset-a' }), presetId)
      await store.create('preset', makeScript({ id: 'b-1', name: 'preset-b' }), otherPresetId)

      const presetATrees = await store.list('preset', presetId)
      const presetBTrees = await store.list('preset', otherPresetId)

      expect(presetATrees).toHaveLength(1)
      expect(presetATrees[0].name).toBe('preset-a')
      expect(presetBTrees).toHaveLength(1)
      expect(presetBTrees[0].name).toBe('preset-b')
    })
  })

  // ==========================================
  // Cross-target isolation
  // ==========================================
  describe('cross-target isolation', () => {
    it('global, character, and preset data are independent', async () => {
      // Add scripts to each target
      await store.create('global', makeScript({ id: 'g-1', name: 'global-script' }))
      await store.create('character', makeScript({ id: 'c-1', name: 'char-script' }), 'char-1')
      await store.create('preset', makeScript({ id: 'p-1', name: 'preset-script' }), 'preset-1')

      // Each target sees only its own data
      expect(await store.list('global')).toHaveLength(1)
      expect(await store.list('character', 'char-1')).toHaveLength(1)
      expect(await store.list('preset', 'preset-1')).toHaveLength(1)

      // Unrelated bindIds see empty
      expect(await store.list('character', 'other-char')).toHaveLength(0)
      expect(await store.list('preset', 'other-preset')).toHaveLength(0)

      // Names confirm no crossover
      expect((await store.get('global', 'g-1'))!.name).toBe('global-script')
      expect((await store.get('character', 'c-1', 'char-1'))!.name).toBe('char-script')
      expect((await store.get('preset', 'p-1', 'preset-1'))!.name).toBe('preset-script')
    })
  })

  // ==========================================
  // getScriptStore singleton
  // ==========================================
  describe('getScriptStore', () => {
    it('returns a singleton instance', () => {
      vi.resetModules() // Clear module cache so we get fresh imports
      const first = getScriptStore()
      const second = getScriptStore()
      expect(first).toBe(second)
    })
  })
})
