import { z } from 'zod'
import { describe, it, expect } from 'vitest'
import {
  ScriptSchema,
  ScriptFolderSchema,
  ScriptTreeSchema,
  isScript,
  isScriptFolder,
  flattenScriptTree,
  SCRIPT_STORAGE_KEY,
} from '../types'
import type { Script, ScriptFolder } from '../types'

describe('ScriptSchema', () => {
  it('parses with defaults when only id is provided', () => {
    const result = ScriptSchema.parse({ id: 's1' })
    expect(result.type).toBe('script')
    expect(result.enabled).toBe(false)
    expect(result.content).toBe('')
    expect(result.button.buttons).toEqual([])
    expect(result.id).toBe('s1')
  })

  it('throws when id is missing', () => {
    expect(() => ScriptSchema.parse({})).toThrow()
  })
})

describe('ScriptFolderSchema', () => {
  it('parses folder with nested scripts', () => {
    const result = ScriptFolderSchema.parse({
      id: 'f1',
      name: 'My Folder',
      scripts: [{ id: 's1' }],
    })
    expect(result.type).toBe('folder')
    expect(result.scripts).toHaveLength(1)
    expect(result.scripts[0].id).toBe('s1')
  })
})

describe('ScriptTreeSchema', () => {
  it('discriminates to script when type is omitted', () => {
    const result = ScriptTreeSchema.parse({ id: 's1' })
    expect(result.type).toBe('script')
  })

  it('discriminates to folder when type is folder', () => {
    const result = ScriptTreeSchema.parse({ id: 'f1', type: 'folder' })
    expect(result.type).toBe('folder')
  })
})

describe('isScript', () => {
  it('returns true for a script item', () => {
    expect(isScript({ type: 'script', id: 's1' } as Script)).toBe(true)
  })

  it('returns false for a folder item', () => {
    expect(isScript({ type: 'folder', id: 'f1' } as ScriptFolder)).toBe(false)
  })
})

describe('isScriptFolder', () => {
  it('returns true for a folder item', () => {
    expect(isScriptFolder({ type: 'folder', id: 'f1' } as ScriptFolder)).toBe(true)
  })

  it('returns false for a script item', () => {
    expect(isScriptFolder({ type: 'script', id: 's1' } as Script)).toBe(false)
  })
})

describe('flattenScriptTree', () => {
  it('returns array of 1 script for a script item', () => {
    const result = flattenScriptTree({ type: 'script', id: 's1' } as Script)
    expect(result).toHaveLength(1)
    expect(result[0].id).toBe('s1')
  })

  it('returns 2 scripts from a folder with 2 scripts', () => {
    const folder: ScriptFolder = ScriptFolderSchema.parse({
      id: 'f1',
      scripts: [{ id: 's1' }, { id: 's2' }],
    })
    const result = flattenScriptTree(folder)
    expect(result).toHaveLength(2)
    expect(result[0].id).toBe('s1')
    expect(result[1].id).toBe('s2')
  })
})

describe('SCRIPT_STORAGE_KEY', () => {
  it('is the string script_trees', () => {
    expect(SCRIPT_STORAGE_KEY).toBe('script_trees')
  })
})