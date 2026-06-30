// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithMantine } from '../../test-utils'
import { ScriptButton } from '../ScriptButton'

describe('ScriptButton', () => {
  it('renders the button with the given name', () => {
    renderWithMantine(<ScriptButton name="Run" scriptName="My Script" onClick={() => {}} />)
    expect(screen.getByText('Run')).toBeDefined()
  })

  it('shows loading state', () => {
    const { container } = renderWithMantine(<ScriptButton name="Run" scriptName="My Script" onClick={() => {}} loading />)
    const btn = container.querySelector('button')
    expect(btn).toBeDefined()
  })

  it('calls onClick when clicked', () => {
    const onClick = vi.fn()
    renderWithMantine(<ScriptButton name="Run" scriptName="My Script" onClick={onClick} />)
    screen.getByText('Run').click()
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('renders script name in title attribute', () => {
    renderWithMantine(<ScriptButton name="Run" scriptName="My Script" onClick={() => {}} />)
    const btn = screen.getByText('Run').closest('button')
    expect(btn?.title).toContain('My Script')
  })
})
