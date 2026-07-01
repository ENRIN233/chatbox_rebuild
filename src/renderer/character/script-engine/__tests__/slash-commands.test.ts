import { describe, it, expect, vi, beforeEach } from 'vitest'
import { executeSlashCommand } from '../slash-commands'

const mockCharacterStore = {
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}

vi.mock('../../store', () => ({
  getCharacterStore: () => mockCharacterStore,
}))

describe('executeSlashCommand', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('executeSlashCommand(\'/echo\', {}) returns empty string', async () => {
    const result = await executeSlashCommand('/echo', {})
    expect(result).toBe('')
  })

  it('executeSlashCommand(\'/echo Hello World\', {}) returns \'Hello World\'', async () => {
    const result = await executeSlashCommand('/echo Hello World', {})
    expect(result).toBe('Hello World')
  })

  it('executeSlashCommand(\'/nonexistent\', {}) returns error', async () => {
    const result = await executeSlashCommand('/nonexistent', {})
    expect(result).toEqual({ error: 'Unknown slash command: /nonexistent' })
  })

  it('executeSlashCommand(\'echo test\', {}) works without leading slash', async () => {
    const result = await executeSlashCommand('echo test', {})
    expect(result).toBe('test')
  })

  it('executeSlashCommand(\'/sysname NewName\', { characterId: \'c1\' }) updates the character name', async () => {
    mockCharacterStore.get.mockResolvedValue({ id: 'c1', name: 'OldName' })
    mockCharacterStore.update.mockResolvedValue(undefined)

    const result = await executeSlashCommand('/sysname NewName', {
      characterId: 'c1',
    })

    expect(mockCharacterStore.get).toHaveBeenCalledWith('c1')
    expect(mockCharacterStore.update).toHaveBeenCalledWith('c1', {
      name: 'NewName',
    })
    expect(result).toBe('Character name set to "NewName"')
  })
})
