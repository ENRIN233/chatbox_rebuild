import { describe, it, expect } from 'vitest'
import { PresetPromptSchema, PresetDataSchema } from '../types'

describe('PresetPromptSchema', () => {
  it('parses a valid prompt with defaults', () => {
    const result = PresetPromptSchema.parse({ name: 'my prompt' })
    expect(result.role).toBe('system')
    expect(result.content).toBe('')
    expect(result.position).toBe('relative')
    expect(result.depth).toBe(0)
    expect(result.order).toBe(100)
    expect(result.enabled).toBe(true)
    expect(result.triggers).toEqual([])
  })

  it('rejects missing name', () => {
    expect(() => PresetPromptSchema.parse({})).toThrow()
  })

  it('accepts explicit role override', () => {
    const result = PresetPromptSchema.parse({ name: 'p', role: 'user', content: 'Hello' })
    expect(result.role).toBe('user')
  })

  it('rejects invalid role', () => {
    expect(() => PresetPromptSchema.parse({ name: 'p', role: 'invalid' })).toThrow()
  })

  it('accepts valid triggers', () => {
    const result = PresetPromptSchema.parse({ name: 'p', triggers: ['normal', 'swipe'] })
    expect(result.triggers).toEqual(['normal', 'swipe'])
  })

  it('parses with identifier and marker fields', () => {
    const result = PresetPromptSchema.parse({
      identifier: 'abc-123',
      name: 'Test',
      marker: true,
    })
    expect(result.identifier).toBe('abc-123')
    expect(result.marker).toBe(true)
  })

  it('defaults marker to false when missing', () => {
    const result = PresetPromptSchema.parse({ name: 'Test' })
    expect(result.marker).toBe(false)
  })

  it('handles SillyTavern extra fields gracefully via strip()', () => {
    const result = PresetPromptSchema.parse({
      name: 'Test',
      forbid_overrides: true,
      system_prompt: false,
      injection_trigger: [],
    })
    // strip should remove unknown fields
    expect((result as any).forbid_overrides).toBeUndefined()
  })
})

describe('PresetDataSchema', () => {
  it('fills defaults for empty object', () => {
    const result = PresetDataSchema.parse({})
    expect(result.name).toBe('Untitled Preset')
    expect(result.main_prompt).toBe('')
    expect(result.auxiliary_prompt).toBe('')
    expect(result.post_history_instructions).toBe('')
    expect(result.prompts).toEqual([])
    expect(result.format_templates).toEqual({ world_info: '', scenario: '', personality: '' })
    expect(result.stopping_strings).toEqual([])
    expect(result.start_reply_with).toBe('')
    expect(result.wrap_in_quotes).toBe(false)
  })

  it('accepts full preset data', () => {
    const data = {
      name: 'My Preset',
      main_prompt: 'You are {{char}}',
      prompts: [{ name: 'rule1', role: 'system', content: 'Be helpful' }],
      stopping_strings: ['Goodbye'],
      start_reply_with: 'Hello',
      wrap_in_quotes: true,
    }
    const result = PresetDataSchema.parse(data)
    expect(result.name).toBe('My Preset')
    expect(result.prompts).toHaveLength(1)
    expect(result.prompts[0].name).toBe('rule1')
    expect(result.stopping_strings).toEqual(['Goodbye'])
    expect(result.start_reply_with).toBe('Hello')
    expect(result.wrap_in_quotes).toBe(true)
  })

  it('strips unknown keys instead of rejecting', () => {
    const result = PresetDataSchema.parse({ unknown_key: true })
    // Unknown keys should be silently stripped
    expect(result).not.toHaveProperty('unknown_key')
    // Known fields should still get defaults
    expect(result.name).toBe('Untitled Preset')
  })

  it('parses a full SillyTavern preset with prompts that have identifier and marker', () => {
    const data = {
      name: 'Test Preset',
      prompts: [
        { identifier: 'p1', name: 'Prompt 1', marker: true },
        { identifier: 'p2', name: 'Prompt 2', marker: false, content: 'Hello {{char}}' },
      ],
    }
    const result = PresetDataSchema.parse(data)
    expect(result.prompts).toHaveLength(2)
    expect(result.prompts[0].marker).toBe(true)
    expect(result.prompts[1].marker).toBe(false)
  })
})
