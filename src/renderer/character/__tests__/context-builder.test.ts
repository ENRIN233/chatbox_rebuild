import { describe, it, expect } from 'vitest'
import {
  buildCharacterContext,
  buildCharacterDef,
  injectAuthorNote,
  injectFirstMessage,
} from '../context-builder'
import { createDefaultCharacter } from '../types'
import type { CharacterCard } from '../types'
import type { Message } from '@shared/types'

// Helper: create a minimal Message
function msg(role: 'system' | 'user' | 'assistant', text: string): Message {
  return {
    id: `test-${Math.random()}`,
    role,
    contentParts: [{ type: 'text', text }],
    timestamp: Date.now(),
  } as Message
}

function makeCharacter(overrides: Partial<CharacterCard> = {}): CharacterCard {
  return { ...createDefaultCharacter('Atri'), ...overrides }
}

describe('buildCharacterDef', () => {
  it('includes name, description, personality, scenario', () => {
    const card = makeCharacter({
      description: 'A robot',
      personality: 'Kind',
      scenario: 'At the beach',
    })
    const def = buildCharacterDef(card)
    expect(def).toContain('Atri')
    expect(def).toContain('A robot')
    expect(def).toContain('Kind')
    expect(def).toContain('At the beach')
  })
})

describe('injectAuthorNote', () => {
  it('inserts note before the last user message', () => {
    const msgs = [msg('user', 'Hi'), msg('assistant', 'Hello'), msg('user', 'How are you?')]
    const result = injectAuthorNote(msgs, '[Author note]')
    expect(result.length).toBe(4)
    expect(result[2].role).toBe('system')
    expect(result[2].contentParts[0]).toEqual({ type: 'text', text: '[作者注释]\n[Author note]' })
    expect(result[3].role).toBe('user')
    expect(result[3].contentParts[0]).toEqual({ type: 'text', text: 'How are you?' })
  })

  it('does nothing if no user messages exist', () => {
    const msgs = [msg('assistant', 'Hello')]
    const result = injectAuthorNote(msgs, '[Note]')
    expect(result.length).toBe(1)
  })

  it('does nothing with empty note string', () => {
    const msgs = [msg('user', 'Hi')]
    const result = injectAuthorNote(msgs, '')
    expect(result.length).toBe(1)
  })
})

describe('injectFirstMessage', () => {
  it('injects first_mes when no assistant messages exist', () => {
    const msgs = [msg('user', 'Hi')]
    const result = injectFirstMessage(msgs, 'Hello! I am Atri.', 'Atri', 'Player')
    expect(result.length).toBe(2)
    expect(result[1].role).toBe('assistant')
    expect(result[1].contentParts[0]).toEqual({ type: 'text', text: 'Hello! I am Atri.' })
  })

  it('does NOT inject greeting when assistant messages already exist', () => {
    const msgs = [msg('user', 'Hi'), msg('assistant', 'Already replied')]
    const result = injectFirstMessage(msgs, 'Hello!', 'Atri', 'Player')
    expect(result.length).toBe(2)
  })

  it('replaces {{user}} and {{char}} in greeting', () => {
    const msgs = [msg('user', 'Hi')]
    const result = injectFirstMessage(msgs, '{{user}}, I am {{char}}!', 'Atri', 'Player')
    expect(result[1].contentParts[0]).toEqual({ type: 'text', text: 'Player, I am Atri!' })
  })
})

describe('buildCharacterContext', () => {
  it('produces 6-layer structure for a new conversation', () => {
    const card = makeCharacter({
      description: 'A robot',
      personality: 'Kind',
      scenario: 'At the beach',
      first_mes: 'Hello there!',
      mes_example: '{{user}}: Hi\n{{char}}: Hello',
      system_prompt: 'Format rules',
      post_history_instructions: 'Be descriptive',
    })
    const history = [msg('user', 'Who are you?')]
    const result = buildCharacterContext(history, card, { userName: 'Player' })

    expect(result.length).toBeGreaterThan(history.length)

    // Layer 1: system prompt
    expect(result[0].role).toBe('system')
    expect(result[0].contentParts[0]).toEqual({ type: 'text', text: 'Format rules' })

    // Layer 3: character definition (system)
    expect(result[1].role).toBe('system')
    expect(result[1].contentParts[0].text as string).toContain('Atri')

    // Layer 5: passthrough history
    expect(result).toContainEqual(history[0])
  })

  it('returns original messages when called with minimal character', () => {
    const card = makeCharacter({})
    const history = [msg('user', 'Hello')]
    const result = buildCharacterContext(history, card)
    expect(result.length).toBeGreaterThanOrEqual(2)
  })
})
