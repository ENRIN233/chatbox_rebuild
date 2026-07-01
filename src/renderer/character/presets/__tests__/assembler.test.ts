import { describe, it, expect } from 'vitest'
import { assemblePresetMessages } from '../assembler'
import type { AssemblerContext } from '../assembler'
import type { PresetData } from '../types'

const baseChar: any = {
  name: 'TestChar',
  description: 'A test character.',
  personality: 'Friendly.',
  scenario: 'In a test world.',
  mes_example: '<START>\nUser: Hi\nTestChar: Hello!',
  first_mes: 'Greetings!',
}

const getText = (msg: any): string => msg.contentParts?.[0]?.text || ''

const baseCtx = (overrides?: Partial<AssemblerContext>): AssemblerContext => ({
  char: baseChar,
  userName: 'User',
  messages: [
    { id: 'm1', role: 'user', contentParts: [{ type: 'text', text: 'Hello' }], timestamp: 1000 } as any,
    { id: 'm2', role: 'assistant', contentParts: [{ type: 'text', text: 'Hi there!' }], timestamp: 1001 } as any,
  ],
  worldInfoBefore: '',
  worldInfoAfter: '',
  ...overrides,
})

describe('assemblePresetMessages', () => {
  it('includes main_prompt as first system message', () => {
    const preset: PresetData = { name: 'Test', main_prompt: 'You are {{char}}' } as any
    const result = assemblePresetMessages(preset, baseCtx())
    expect(result[0].role).toBe('system')
    expect(getText(result[0])).toContain('You are TestChar')
  })

  it('injects worldInfoBefore after main_prompt', () => {
    const preset: PresetData = { name: 'Test', main_prompt: 'Be helpful' } as any
    const ctx = baseCtx({ worldInfoBefore: '[World: forest]' })
    const result = assemblePresetMessages(preset, ctx)
    // main_prompt → [0], worldInfoBefore → [1]
    expect(getText(result[1])).toBe('[World: forest]')
  })

  it('injects world info using format template {0}', () => {
    const preset: PresetData = {
      name: 'Test',
      main_prompt: 'Be helpful',
      format_templates: { world_info: '---\n{0}\n---', scenario: '', personality: '' },
    } as any
    const ctx = baseCtx({ worldInfoBefore: 'Forest lore' })
    const result = assemblePresetMessages(preset, ctx)
    expect(getText(result[1])).toBe('---\nForest lore\n---')
  })

  it('includes character definition block', () => {
    const preset: PresetData = { name: 'Test', main_prompt: 'Be helpful' } as any
    const result = assemblePresetMessages(preset, baseCtx())
    const charDefMsg = result.find(m => getText(m).includes('[Character]'))
    expect(charDefMsg).toBeDefined()
    expect(getText(charDefMsg!)).toContain('A test character.')
  })

  it('includes auxiliary_prompt', () => {
    const preset: PresetData = { name: 'Test', main_prompt: 'Main', auxiliary_prompt: 'Aux: {{user}}' } as any
    const result = assemblePresetMessages(preset, baseCtx())
    const aux = result.find(m => getText(m).startsWith('Aux:'))
    expect(aux).toBeDefined()
    expect(getText(aux!)).toContain('User')
  })

  it('includes dialogue examples', () => {
    const preset: PresetData = { name: 'Test', main_prompt: 'Main' } as any
    const result = assemblePresetMessages(preset, baseCtx())
    const examples = result.find(m => getText(m).includes('[Dialogue Examples]'))
    expect(examples).toBeDefined()
  })

  it('includes relative-position custom prompts sorted by order', () => {
    const preset: PresetData = {
      name: 'Test',
      main_prompt: 'Main',
      prompts: [
        { name: 'p2', content: 'Second', position: 'relative', order: 20, role: 'system', enabled: true } as any,
        { name: 'p1', content: 'First', position: 'relative', order: 10, role: 'system', enabled: true } as any,
      ],
    }
    const result = assemblePresetMessages(preset, baseCtx())
    const rel = result.filter(m => getText(m) === 'First' || getText(m) === 'Second')
    expect(rel).toHaveLength(2)
    expect(getText(rel[0])).toBe('First')
    expect(getText(rel[1])).toBe('Second')
  })

  it('injects in_chat prompts at depth in chat history', () => {
    const preset: PresetData = {
      name: 'Test',
      main_prompt: 'Main',
      prompts: [
        { name: 'icl', content: 'In-chat lore', position: 'in_chat', depth: 0, role: 'system', order: 1, enabled: true } as any,
      ],
    }
    const ctx = baseCtx({})
    const result = assemblePresetMessages(preset, ctx)
    // Should have in-chat prompt inserted at end of history (depth 0)
    const inChat = result.find(m => getText(m) === 'In-chat lore')
    expect(inChat).toBeDefined()
  })

  it('includes post_history_instructions as the last message', () => {
    const preset: PresetData = {
      name: 'Test',
      main_prompt: 'Main',
      post_history_instructions: 'Always respond in character.',
    } as any
    const result = assemblePresetMessages(preset, baseCtx())
    const last = result[result.length - 1]
    expect(last.role).toBe('system')
    expect(getText(last)).toBe('Always respond in character.')
  })

  it('includes new_chat_marker when set', () => {
    const preset: PresetData = {
      name: 'Test',
      main_prompt: 'Main',
      new_chat_marker: '[New Chat]',
    } as any
    const result = assemblePresetMessages(preset, baseCtx())
    const marker = result.find(m => getText(m) === '[New Chat]')
    expect(marker).toBeDefined()
  })

  it('resolves {{char}} and {{user}} macros in all text fields', () => {
    const preset: PresetData = {
      name: 'Test',
      main_prompt: '{{char}} helps {{user}}.',
      post_history_instructions: '{{char}} is kind.',
    } as any
    const result = assemblePresetMessages(preset, baseCtx())
    expect(getText(result[0])).toBe('TestChar helps User.')
    const last = result[result.length - 1]
    expect(getText(last)).toBe('TestChar is kind.')
  })

  it('skips disabled prompts', () => {
    const preset: PresetData = {
      name: 'Test',
      main_prompt: 'Main',
      prompts: [
        { name: 'hidden', content: 'Should not appear', position: 'relative', order: 1, role: 'system', enabled: false } as any,
      ],
    }
    const result = assemblePresetMessages(preset, baseCtx())
    const hidden = result.find(m => getText(m) === 'Should not appear')
    expect(hidden).toBeUndefined()
  })
})
