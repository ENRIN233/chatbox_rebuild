import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createExpressionStore } from './expression-store'

vi.mock('@/storage', () => ({
  default: {
    getItem: vi.fn(),
    setItemNow: vi.fn(),
    setBlob: vi.fn(),
    getBlob: vi.fn(),
    delBlob: vi.fn(),
  },
}))

import storage from '@/storage'
const mockStorage = vi.mocked(storage)

describe('expressionStore', () => {
  let store: ReturnType<typeof createExpressionStore>

  beforeEach(() => {
    vi.clearAllMocks()
    store = createExpressionStore()
  })

  it('saveExpressions stores blobs and returns expression map with storage keys', async () => {
    mockStorage.getItem.mockResolvedValue({ expressions: {} })
    const input = {
      happy: 'base64pngdata1',
      sad: 'base64pngdata2',
    }
    const result = await store.saveExpressions('char-1', input)
    expect(Object.keys(result)).toEqual(['happy', 'sad'])
    expect(result.happy).toContain('char_expr:char-1:')
    expect(result.sad).toContain('char_expr:char-1:')
    expect(mockStorage.setBlob).toHaveBeenCalledTimes(2)
  })

  it('getExpressions returns null when no expressions saved', async () => {
    mockStorage.getItem.mockResolvedValue({ expressions: {} })
    const result = await store.getExpressions('char-1')
    expect(result).toBeNull()
  })

  it('getExpressions returns the expression map when expressions exist', async () => {
    mockStorage.getItem.mockResolvedValue({
      expressions: {
        'char-1': { happy: 'key1', sad: 'key2' },
      },
    })
    const result = await store.getExpressions('char-1')
    expect(result).toEqual({ happy: 'key1', sad: 'key2' })
  })

  it('deleteExpressions removes all blobs and index entry', async () => {
    mockStorage.getItem.mockResolvedValue({
      expressions: { 'char-1': { happy: 'key1', sad: 'key2' } },
    })
    await store.deleteExpressions('char-1')
    expect(mockStorage.delBlob).toHaveBeenCalledWith('key1')
    expect(mockStorage.delBlob).toHaveBeenCalledWith('key2')
    const setCall = mockStorage.setItemNow.mock.calls.find(c => c[0] === 'expression_store')
    expect(setCall).toBeDefined()
    const data = setCall![1] as any
    expect(data.expressions['char-1']).toBeUndefined()
  })
})
