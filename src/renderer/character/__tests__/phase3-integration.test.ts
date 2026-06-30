import { describe, it, expect } from 'vitest'
import { matchWorldEntries } from '../world-book/matcher'
import type { MatchContext } from '../world-book/matcher'
import { injectWorldInfo } from '../world-book/injector'
import { assemblePresetMessages } from '../presets/assembler'
import type { AssemblerContext } from '../presets/assembler'
import { replacePresetMacros } from '../presets/macro-replacer'
import type { WorldEntry, WorldBookSettings, ActivatedEntry } from '../world-book/types'
import { DEFAULT_WORLD_BOOK_SETTINGS } from '../world-book/types'

// ── World Book Integration: keyword matching + position injection ──
describe('World Book — full pipeline affects conversation', () => {
  const baseCtx: MatchContext = {
    messages: 'I draw my sword and enter the dark forest.\nThe hero ventures forward.',
    charName: 'Hero',
    extraSources: ['A brave warrior.', 'Loyal and strong.'],
    generationType: 'normal',
  }

  const makeEntry = (overrides: Partial<WorldEntry>): WorldEntry =>
    ({ id: 'e1', keys: ['sword'], content: '', enabled: true, ...overrides }) as WorldEntry

  it('matchWorldEntries finds keyword-matched lore', () => {
    const entries: WorldEntry[] = [
      makeEntry({ id: 'e1', keys: ['sword'], content: 'The legendary blade grants its wielder courage.' }),
    ]
    const result = matchWorldEntries(entries, baseCtx)
    expect(result).toHaveLength(1)
    expect(result[0].entry.content).toContain('legendary blade')
  })

  it('matchWorldEntries activates multiple entries with different keywords', () => {
    const entries: WorldEntry[] = [
      { id: 'e1', keys: ['sword'], content: 'Sword lore', enabled: true } as WorldEntry,
      { id: 'e2', keys: ['forest'], content: 'Forest lore', enabled: true } as WorldEntry,
      { id: 'e3', keys: ['dragon'], content: 'Dragon lore', enabled: true } as WorldEntry,
    ]
    const result = matchWorldEntries(entries, baseCtx)
    // 'sword' and 'forest' are in the messages, 'dragon' is not
    expect(result).toHaveLength(2)
    const contents = result.map((r) => r.entry.content)
    expect(contents).toContain('Sword lore')
    expect(contents).toContain('Forest lore')
    expect(contents).not.toContain('Dragon lore')
  })

  it('injectWorldInfo inserts world lore into the conversation messages', () => {
    const messages = [
      { id: 'm1', role: 'system' as const, contentParts: [{ type: 'text' as const, text: 'Character description' }], timestamp: 1 },
      { id: 'm2', role: 'user' as const, contentParts: [{ type: 'text' as const, text: 'Hello' }], timestamp: 2 },
    ]
    const activated: ActivatedEntry[] = [
      {
        entry: { id: 'e1', content: 'The forest is ancient and magical.', position: 'before_char_defs' } as WorldEntry,
        position: 'before_char_defs',
        order: 1,
      },
      {
        entry: { id: 'e2', content: 'The kingdom is at war.', position: 'after_char_defs' } as WorldEntry,
        position: 'after_char_defs',
        order: 2,
      },
    ]
    const result = injectWorldInfo(messages, activated, 'Hero', 'User')
    expect(result).toHaveLength(4)
    // before_char_defs → index 0
    expect(result[0].contentParts[0].text).toContain('forest is ancient')
    // original system message → index 1
    expect(result[1].contentParts[0].text).toContain('Character description')
    // after_char_defs → index 2 (after system, before user)
    expect(result[2].contentParts[0].text).toContain('kingdom is at war')
    // original user message → index 3
    expect(result[3].contentParts[0].text).toContain('Hello')
  })

  it('budget enforcement limits how many entries affect the conversation', () => {
    const entries: WorldEntry[] = [
      { id: 'e1', keys: ['sword'], content: 'A'.repeat(4000), enabled: true, insertion_order: 1 } as WorldEntry,
      { id: 'e2', keys: ['sword'], content: 'B'.repeat(4000), enabled: true, insertion_order: 2 } as WorldEntry,
    ]
    // budget=1500 means only one 1000-token entry fits
    const settings: WorldBookSettings = { ...DEFAULT_WORLD_BOOK_SETTINGS, budget: 1500 }
    const result = matchWorldEntries(entries, baseCtx, settings)
    expect(result).toHaveLength(1)
    expect(result[0].entry.id).toBe('e1')
  })

  it('recursion causes chain-activation affecting deeper conversation context', () => {
    const entries: WorldEntry[] = [
      { id: 'e1', keys: ['sword'], content: 'The legendary Excalibur awaits.', enabled: true } as WorldEntry,
      { id: 'e2', keys: ['Excalibur'], content: 'Excalibur is the sword of kings.', enabled: true } as WorldEntry,
    ]
    const ctx: MatchContext = {
      messages: 'I seek the sword.',
      charName: 'Hero',
      extraSources: [],
      generationType: 'normal',
    }
    const settings: WorldBookSettings = { ...DEFAULT_WORLD_BOOK_SETTINGS, maxRecursionSteps: 1 }
    const result = matchWorldEntries(entries, ctx, settings)
    expect(result).toHaveLength(2)
    // Both entries should be activated: e1 from keyword, e2 from e1's content
    const ids = result.map((r) => r.entry.id).sort()
    expect(ids).toEqual(['e1', 'e2'])
  })
})

// ── Preset Integration: prompt assembly affects conversation structure ──
describe('Presets — full pipeline affects conversation', () => {
  const baseChar: any = {
    name: 'TestChar',
    description: 'A brave adventurer.',
    personality: 'Courageous and kind.',
    scenario: 'In a fantasy world.',
    mes_example: '<START>\nUser: Hello\nTestChar: Greetings!',
  }

  it('assemblePresetMessages builds a structured prompt with world info', () => {
    const preset: any = {
      name: 'Test Preset',
      main_prompt: 'You are {{char}} in {{scenario}}.',
      auxiliary_prompt: 'Be descriptive.',
      post_history_instructions: 'Always stay in character.',
    }
    const ctx: AssemblerContext = {
      char: baseChar,
      userName: 'User',
      messages: [
        { id: 'm1', role: 'user', contentParts: [{ type: 'text', text: 'Who are you?' }], timestamp: 1 } as any,
      ],
      worldInfoBefore: '[World: magical forest]',
      worldInfoAfter: '',
    }
    const result = assemblePresetMessages(preset, ctx)

    // Should have multiple structured messages
    expect(result.length).toBeGreaterThan(3)

    // 1. Main prompt with macros resolved
    expect(result[0].role).toBe('system')
    expect(result[0].contentParts[0].text).toContain('You are TestChar')
    expect(result[0].contentParts[0].text).toContain('fantasy world')

    // 2. World info injected
    const wiMsg = result.find((m) => (m.contentParts[0] as any).text?.includes('magical forest'))
    expect(wiMsg).toBeDefined()

    // 3. Character definition present
    const defMsg = result.find((m) => (m.contentParts[0] as any).text?.includes('[Character]'))
    expect(defMsg).toBeDefined()

    // 4. Auxiliary prompt present
    const auxMsg = result.find((m) => (m.contentParts[0] as any).text === 'Be descriptive.')
    expect(auxMsg).toBeDefined()

    // 5. Dialogue examples present
    const exMsg = result.find((m) => (m.contentParts[0] as any).text?.includes('[Dialogue Examples]'))
    expect(exMsg).toBeDefined()

    // 6. Post-history instructions as the last message
    const last = result[result.length - 1]
    expect(last.role).toBe('system')
    expect(last.contentParts[0].text).toBe('Always stay in character.')
  })

  it('macro replacer substitutes all SillyTavern-style macros in prompts', () => {
    const context = {
      char: baseChar,
      userName: 'Alice',
      modelName: 'gpt-4',
    }
    const text = '{{char}} greets {{user}} in {{scenario}}. {{personality}}'
    const result = replacePresetMacros(text, context as any)
    expect(result).toContain('TestChar')
    expect(result).toContain('Alice')
    expect(result).toContain('fantasy world')
    expect(result).toContain('Courageous')
  })

  it('world book + preset combined affect conversation context', () => {
    // Simulate the full orchestration flow:
    // 1. World book info is matched and injected
    // 2. Preset formats the final message array

    // Step 1: Match world entries
    const entries: WorldEntry[] = [
      { id: 'wi1', keys: ['forest'], content: 'The dark forest is filled with ancient magic.', enabled: true } as WorldEntry,
      { id: 'wi2', keys: ['sword'], content: 'The hero\'s sword glows with a faint blue light.', enabled: true } as WorldEntry,
    ]
    const matchCtx: MatchContext = {
      messages: 'The hero enters the forest, sword in hand.',
      charName: 'Hero',
      extraSources: [],
      generationType: 'normal',
    }
    const activated = matchWorldEntries(entries, matchCtx)
    expect(activated).toHaveLength(2)

    // Step 2: Inject into base messages
    const baseMessages: any[] = [
      { id: 'sys1', role: 'system', contentParts: [{ type: 'text', text: 'Character: Hero' }], timestamp: 1 },
      { id: 'usr1', role: 'user', contentParts: [{ type: 'text', text: 'What do I see?' }], timestamp: 2 },
    ]
    const injected = injectWorldInfo(baseMessages, activated, 'Hero', 'User')
    // World info should be present in the messages
    const wiTexts = injected
      .filter((m) => m.id?.startsWith('wi-'))
      .map((m) => (m.contentParts[0] as any).text)
    expect(wiTexts).toContain('The dark forest is filled with ancient magic.')
    expect(wiTexts).toContain("The hero's sword glows with a faint blue light.")

    // Step 3: Apply preset formatting
    const preset: any = {
      name: 'Fantasy RP',
      main_prompt: 'You are {{char}} in a fantasy world. Describe the scene vividly.',
      post_history_instructions: 'Stay in character as {{char}}.',
    }
    const finalMessages = assemblePresetMessages(preset, {
      char: baseChar,
      userName: 'User',
      messages: injected,
      worldInfoBefore: '',
      worldInfoAfter: '',
    })

    // The final messages should contain:
    // - Main prompt (with macros resolved)
    // - Injected world info
    // - Original messages
    // - Post-history instructions
    const allTexts = finalMessages.map((m) => (m.contentParts[0] as any).text || '').join(' ')
    expect(allTexts).toContain('You are TestChar')
    expect(allTexts).toContain('dark forest is filled with ancient magic')
    expect(allTexts).toContain("hero's sword glows")
    expect(allTexts).toContain('What do I see?')
    expect(allTexts).toContain('Stay in character as TestChar')
  })
})
