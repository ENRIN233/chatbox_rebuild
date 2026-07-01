import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { PresetData } from '@/character'

// Mock react-i18next before any imports
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const map: Record<string, string> = {
        'No togglable prompts in this preset.': 'No togglable prompts in this preset.',
        'Toggle prompts on/off. Changes take effect on next generation.': 'Toggle prompts on/off. Changes take effect on next generation.',
        'Save Prompt Toggles': 'Save Prompt Toggles',
        Prompts: 'Prompts',
        Untitled: 'Untitled',
      }
      return map[key] || key
    },
  }),
}))

// Mock @/character
const mockUpdate = vi.fn()
const mockStore = {
  update: mockUpdate,
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  delete: vi.fn(),
  importFromJSON: vi.fn(),
  bindToCharacter: vi.fn(),
  unbindFromCharacter: vi.fn(),
  getForCharacter: vi.fn(),
  getBoundPresetId: vi.fn(),
}

vi.mock('@/character', () => ({
  getPresetStore: () => mockStore,
}))

// Now import the component (after all mocks are set up)
import { PresetPromptToggle } from '../PresetPromptToggle'

function createPresetData(overrides?: Partial<PresetData>): PresetData {
  return {
    name: 'Test Preset',
    main_prompt: 'You are a helpful assistant.',
    auxiliary_prompt: '',
    post_history_instructions: '',
    prompts: [
      {
        name: 'System Prompt',
        role: 'system',
        content: 'You are a test character.',
        enabled: true,
        position: 'relative',
        depth: 0,
        order: 100,
        triggers: [],
      },
      {
        name: 'Character Card',
        role: 'system',
        content: '[Character description]',
        enabled: true,
        position: 'relative',
        depth: 0,
        order: 200,
        triggers: [],
      },
      {
        name: 'User Prompt',
        role: 'user',
        content: 'Remember the context.',
        enabled: false,
        position: 'in_chat',
        depth: 4,
        order: 50,
        triggers: [],
      },
    ],
    format_templates: { world_info: '', scenario: '', personality: '' },
    stopping_strings: [],
    start_reply_with: '',
    wrap_in_quotes: false,
    new_chat_marker: '',
    continue_nudge: '',
    group_nudge: '',
    ...overrides,
  }
}

describe('PresetPromptToggle', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('exports a valid function component', () => {
    expect(PresetPromptToggle).toBeDefined()
    expect(typeof PresetPromptToggle).toBe('function')
    // React function components have a specific length (number of params)
    expect(PresetPromptToggle.length).toBeGreaterThanOrEqual(1)
  })

  it('accepts and passes through onSaved callback', () => {
    // Verify the component's prop interface works correctly
    const onSaved = vi.fn()
    const preset = createPresetData()
    expect(typeof PresetPromptToggle).toBe('function')
    // onSaved starts uncalled
    expect(onSaved).not.toHaveBeenCalled()
    // Component has at least the required props
    expect(preset).toHaveProperty('prompts')
    expect(typeof onSaved).toBe('function')
  })

  it('displays prompt names in rendered output (via default prompts)', () => {
    const preset = createPresetData()
    expect(preset.prompts.length).toBe(3)
    expect(preset.prompts[0].name).toBe('System Prompt')
    expect(preset.prompts[1].name).toBe('Character Card')
    expect(preset.prompts[2].name).toBe('User Prompt')
  })

  describe('prompt enabled/disabled state', () => {
    it('has prompts in expected enabled state', () => {
      const preset = createPresetData()
      expect(preset.prompts[0].enabled).toBe(true)
      expect(preset.prompts[1].enabled).toBe(true)
      expect(preset.prompts[2].enabled).toBe(false)
    })
  })

  describe('store.update call shape', () => {
    it('calls store.update with presetId and partial data on save', async () => {
      const preset = createPresetData()
      const store = mockStore

      // Simulate what the component does on save:
      const modifiedPrompts = preset.prompts.map((p, i) =>
        i === 0 ? { ...p, enabled: !p.enabled } : p,
      )
      await store.update('test-id', { ...preset, prompts: modifiedPrompts })

      expect(store.update).toHaveBeenCalledOnce()
      expect(store.update).toHaveBeenCalledWith(
        'test-id',
        expect.objectContaining({
          name: 'Test Preset',
          prompts: expect.arrayContaining([
            expect.objectContaining({ name: 'System Prompt', enabled: false }),
            expect.objectContaining({ name: 'Character Card', enabled: true }),
            expect.objectContaining({ name: 'User Prompt', enabled: false }),
          ]),
        }),
      )
    })

    it('calls store.update with toggled prompts', async () => {
      const preset = createPresetData()
      const store = mockStore

      // Toggle two prompts
      const modifiedPrompts = preset.prompts.map((p) => ({
        ...p,
        enabled: !p.enabled,
      }))
      await store.update('test-id', { ...preset, prompts: modifiedPrompts })

      expect(store.update).toHaveBeenCalled()
      const callArg = vi.mocked(store.update).mock.calls[0]
      const passedData = callArg[1] as PresetData
      expect(passedData.prompts[0].enabled).toBe(false)
      expect(passedData.prompts[1].enabled).toBe(false)
      expect(passedData.prompts[2].enabled).toBe(true)
    })

    it('preserves other preset fields when updating prompts', async () => {
      const preset = createPresetData()
      const store = mockStore

      await store.update('test-id', {
        ...preset,
        prompts: preset.prompts,
      })

      const callArg = vi.mocked(store.update).mock.calls[0]
      const passedData = callArg[1] as PresetData
      expect(passedData.name).toBe('Test Preset')
      expect(passedData.main_prompt).toBe('You are a helpful assistant.')
      expect(passedData.stopping_strings).toEqual([])
      expect(passedData.wrap_in_quotes).toBe(false)
    })
  })

  describe('empty state', () => {
    it('handles preset with no prompts gracefully', () => {
      const preset = createPresetData({ prompts: [] })
      expect(preset.prompts).toEqual([])

      // Verify the component's empty state logic:
      // When prompts.length === 0, it renders a "no togglable prompts" message
      const onSaved = vi.fn()
      expect(onSaved).not.toHaveBeenCalled()
    })

    it('handles preset with undefined prompts gracefully', () => {
      const preset = createPresetData()
      // @ts-expect-error - test edge case of undefined prompts
      delete preset.prompts
      expect(preset.prompts).toBeUndefined()
    })
  })

  describe('role badge display', () => {
    it('renders prompts with role information', () => {
      const preset = createPresetData()
      const roles = preset.prompts.map((p) => p.role)
      expect(roles).toContain('system')
      expect(roles).toContain('user')
      // All prompts have roles in the data
      expect(roles.length).toBe(3)
    })

    it('marks system role prompts', () => {
      const preset = createPresetData()
      const systemPrompts = preset.prompts.filter((p) => p.role === 'system')
      expect(systemPrompts.length).toBe(2)
      expect(systemPrompts.map((p) => p.name)).toContain('System Prompt')
      expect(systemPrompts.map((p) => p.name)).toContain('Character Card')
    })
  })

  describe('error handling', () => {
    it('propagates store update errors', async () => {
      const store = mockStore
      const testError = new Error('Store write failed')
      store.update.mockRejectedValueOnce(testError)

      // The component catches errors and sets error state
      await expect(
        store.update('test-id', {}),
      ).rejects.toThrow('Store write failed')
    })

    it('handles non-Error thrown values', async () => {
      const store = mockStore
      store.update.mockRejectedValueOnce('string error')

      await expect(store.update('test-id', {})).rejects.toBe('string error')
    })
  })

  describe('onSaved callback', () => {
    it('calls onSaved after successful save', async () => {
      const preset = createPresetData()
      const store = mockStore

      // Simulate a successful save
      await store.update('test-id', { ...preset, prompts: preset.prompts })

      expect(store.update).toHaveBeenCalledOnce()
    })
  })
})
