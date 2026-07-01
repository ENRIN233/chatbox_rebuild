// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithMantine } from '../../test-utils'
import { WorldBookSettingsModal } from '../WorldBookSettingsModal'
import type { WorldBookSettings } from '@/character/world-book'

// Mock i18next
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}))

const defaultSettings: WorldBookSettings = {
  scanDepth: 10,
  includeNames: true,
  budget: 2048,
  contextPercent: 100,
  minActivations: 0,
  maxDepth: 20,
  maxRecursionSteps: 0,
  caseSensitiveKeys: false,
  matchWholeWords: true,
  insertionStrategy: 'sorted_evenly',
  alertOnOverflow: false,
  vectorStorageEnabled: false,
  vectorMaxEntries: 5,
  vectorQueryMessages: 3,
}

describe('WorldBookSettingsModal', () => {
  const defaultProps = {
    opened: true,
    settings: defaultSettings,
    onSave: vi.fn(),
    onClose: vi.fn(),
  }

  it('renders settings form when opened', () => {
    renderWithMantine(<WorldBookSettingsModal {...defaultProps} />)
    expect(screen.getByText(/scan depth/i)).toBeDefined()
  })

  it('does not render content when closed', () => {
    renderWithMantine(<WorldBookSettingsModal {...defaultProps} opened={false} />)
    expect(screen.queryByText(/scan depth/i)).toBeNull()
  })

  it('shows save button', () => {
    renderWithMantine(<WorldBookSettingsModal {...defaultProps} />)
    expect(screen.getByText(/save/i)).toBeDefined()
  })

  it('shows the current budget value', () => {
    renderWithMantine(<WorldBookSettingsModal {...defaultProps} />)
    expect(screen.getByDisplayValue('2048')).toBeDefined()
  })
})
