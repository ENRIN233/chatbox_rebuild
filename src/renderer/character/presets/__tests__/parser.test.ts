import { describe, it, expect } from 'vitest'
import { parsePresetFromText, parseSillyTavernPreset } from '../parser'

describe('parsePresetFromText', () => {
  it('parses minimal preset (empty object fills defaults)', () => {
    const result = parsePresetFromText('{}')
    expect(result.name).toBe('Untitled Preset')
    expect(result.main_prompt).toBe('')
    expect(result.auxiliary_prompt).toBe('')
    expect(result.post_history_instructions).toBe('')
    expect(result.prompts).toEqual([])
    expect(result.format_templates).toEqual({
      world_info: '',
      scenario: '',
      personality: '',
    })
    expect(result.stopping_strings).toEqual([])
    expect(result.start_reply_with).toBe('')
    expect(result.wrap_in_quotes).toBe(false)
  })

  it('parses preset with main_prompt and name', () => {
    const result = parsePresetFromText(JSON.stringify({
      name: 'My Preset',
      main_prompt: 'You are a helpful assistant.',
    }))
    expect(result.name).toBe('My Preset')
    expect(result.main_prompt).toBe('You are a helpful assistant.')
    // defaults still filled
    expect(result.auxiliary_prompt).toBe('')
    expect(result.prompts).toEqual([])
  })

  it('parses preset with embedded prompts array', () => {
    const result = parsePresetFromText(JSON.stringify({
      name: 'Prompt Preset',
      prompts: [
        {
          name: 'Custom Prompt',
          role: 'system',
          content: 'Always be polite.',
          position: 'in_chat',
          depth: 2,
          order: 50,
        },
        {
          name: 'Another Prompt',
          role: 'user',
          content: 'Remember your role.',
        },
      ],
    }))
    expect(result.prompts).toHaveLength(2)
    expect(result.prompts[0].name).toBe('Custom Prompt')
    expect(result.prompts[0].role).toBe('system')
    expect(result.prompts[0].content).toBe('Always be polite.')
    expect(result.prompts[0].position).toBe('in_chat')
    expect(result.prompts[0].depth).toBe(2)
    expect(result.prompts[0].order).toBe(50)
    expect(result.prompts[0].enabled).toBe(true)
    expect(result.prompts[1].name).toBe('Another Prompt')
    expect(result.prompts[1].role).toBe('user')
    expect(result.prompts[1].content).toBe('Remember your role.')
    // defaults filled for second prompt
    expect(result.prompts[1].position).toBe('relative')
    expect(result.prompts[1].depth).toBe(0)
    expect(result.prompts[1].order).toBe(100)
    expect(result.prompts[1].triggers).toEqual([])
  })

  it('throws on malformed JSON', () => {
    expect(() => parsePresetFromText('not valid json')).toThrow('Invalid JSON: file is not valid JSON')
  })

  it('throws on non-object input', () => {
    expect(() => parsePresetFromText('"just a string"')).toThrow(
      'Invalid preset format: expected a JSON object',
    )
    expect(() => parsePresetFromText('42')).toThrow(
      'Invalid preset format: expected a JSON object',
    )
    expect(() => parsePresetFromText('null')).toThrow(
      'Invalid preset format: expected a JSON object',
    )
  })
})

describe('parseSillyTavernPreset', () => {
  it('works with File', async () => {
    const json = JSON.stringify({ name: 'File Preset', main_prompt: 'Hello' })
    const file = new File([json], 'test.json')
    const result = await parseSillyTavernPreset(file)
    expect(result.name).toBe('File Preset')
    expect(result.main_prompt).toBe('Hello')
    expect(result.auxiliary_prompt).toBe('')
  })
})