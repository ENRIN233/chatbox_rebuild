import { describe, expect, it } from 'vitest'
import { replacePresetMacros } from '../macro-replacer'
import { createDefaultCharacter } from '../../types'
import type { MacroReplacementContext } from '../macro-replacer'

describe('replacePresetMacros', () => {
  it('replaces {{char}} with character name', () => {
    const char = createDefaultCharacter('Atri')
    const ctx: MacroReplacementContext = { char }
    expect(replacePresetMacros('Hello {{char}}!', ctx)).toBe('Hello Atri!')
  })

  it('replaces {{user}} with user name', () => {
    const char = createDefaultCharacter('TestBot')
    const ctx: MacroReplacementContext = { char, userName: 'Alice' }
    expect(replacePresetMacros('Hi {{user}}!', ctx)).toBe('Hi Alice!')
  })

  it('replaces {{persona}} with persona description', () => {
    const char = createDefaultCharacter('Mentor')
    const ctx: MacroReplacementContext = { char, personaDescription: 'A curious student' }
    expect(replacePresetMacros('{{persona}} enters the room.', ctx)).toBe('A curious student enters the room.')
  })

  it('falls back to \'User\' when personaDescription is undefined', () => {
    const char = createDefaultCharacter('Guide')
    const ctx: MacroReplacementContext = { char }
    expect(replacePresetMacros('{{persona}} speaks.', ctx)).toBe('User speaks.')
  })

  it('replaces {{scenario}} with char.scenario', () => {
    const char = createDefaultCharacter('Hero')
    char.scenario = 'A dark forest at midnight'
    const ctx: MacroReplacementContext = { char }
    expect(replacePresetMacros('Scene: {{scenario}}', ctx)).toBe('Scene: A dark forest at midnight')
  })

  it('replaces {{personality}} with char.personality', () => {
    const char = createDefaultCharacter('Jester')
    char.personality = 'Witty and sarcastic'
    const ctx: MacroReplacementContext = { char }
    expect(replacePresetMacros('Personality: {{personality}}', ctx)).toBe('Personality: Witty and sarcastic')
  })

  it('replaces {{model}} with model name', () => {
    const char = createDefaultCharacter('AI')
    const ctx: MacroReplacementContext = { char, modelName: 'GPT-4' }
    expect(replacePresetMacros('Powered by {{model}}', ctx)).toBe('Powered by GPT-4')
  })

  it('replaces {{mesExamples}} with mes_example', () => {
    const char = createDefaultCharacter('SampleBot')
    char.mes_example = '<START>\n{{char}}: Hello!\n{{user}}: Hi!'
    const ctx: MacroReplacementContext = { char }
    expect(replacePresetMacros('Examples:\n{{mesExamples}}', ctx)).toBe(
      'Examples:\n<START>\n{{char}}: Hello!\n{{user}}: Hi!',
    )
  })

  it('replaces {{description}} with char.description', () => {
    const char = createDefaultCharacter('NPC')
    char.description = 'A tall elf with silver hair'
    const ctx: MacroReplacementContext = { char }
    expect(replacePresetMacros('{{description}}', ctx)).toBe('A tall elf with silver hair')
  })

  it('handles {{outlet::Name}} (replaced with empty string)', () => {
    const char = createDefaultCharacter('Bookworm')
    const ctx: MacroReplacementContext = { char }
    expect(replacePresetMacros('Before {{outlet::Lore}} after', ctx)).toBe('Before  after')
  })

  it('replaces {{chatHistory}} with chat history', () => {
    const char = createDefaultCharacter('Historian')
    const ctx: MacroReplacementContext = { char, chatHistory: 'User: Hello\nHistorian: Hi there!' }
    expect(replacePresetMacros('{{chatHistory}}', ctx)).toBe('User: Hello\nHistorian: Hi there!')
  })

  it('replaces {{chatHistory}} with empty string when undefined', () => {
    const char = createDefaultCharacter('Silent')
    const ctx: MacroReplacementContext = { char }
    expect(replacePresetMacros('{{chatHistory}}', ctx)).toBe('')
  })
})