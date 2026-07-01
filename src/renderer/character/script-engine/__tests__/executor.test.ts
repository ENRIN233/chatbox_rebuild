// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setupScriptAutoExecution } from '../executor'
import type { ScriptTree, Script } from '../../script-store/types'

// Mock createScriptSandbox to avoid actual iframe creation
vi.mock('../sandbox', () => ({
  createScriptSandbox: vi.fn(() => {
    const iframe = document.createElement('iframe')
    iframe.id = 'mock-iframe'
    return iframe
  }),
  buildSandboxHTML: vi.fn(() => '<html></html>'),
}))

describe('setupScriptAutoExecution', () => {
  let container: HTMLElement
  let addEventListenerSpy: ReturnType<typeof vi.spyOn>
  let removeEventListenerSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    container = document.createElement('div')
    addEventListenerSpy = vi.spyOn(document, 'addEventListener')
    removeEventListenerSpy = vi.spyOn(document, 'removeEventListener')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns a function', () => {
    const trees: ScriptTree[] = []
    const result = setupScriptAutoExecution(trees, {
      session: { id: 'test', messages: [] },
      container,
    })
    expect(typeof result).toBe('function')
  })

  it('does not register event listeners when no enabled scripts exist', () => {
    const trees: ScriptTree[] = []
    setupScriptAutoExecution(trees, {
      session: { id: 'test', messages: [] },
      container,
    })

    expect(addEventListenerSpy).not.toHaveBeenCalled()
  })

  it('registers event listeners when enabled scripts exist', () => {
    const script: Script = {
      type: 'script',
      enabled: true,
      name: 'testScript',
      id: 'script-1',
      content: 'console.log("hi")',
      info: '',
      button: { enabled: true, buttons: [] },
      data: {},
      export_with: { data: true, button: true },
    }

    const trees: ScriptTree[] = [script]
    setupScriptAutoExecution(trees, {
      session: { id: 'test', messages: [] },
      container,
    })

    expect(addEventListenerSpy).toHaveBeenCalledWith(
      'script:event',
      expect.any(Function),
    )
    expect(addEventListenerSpy).toHaveBeenCalledWith(
      'script:generate',
      expect.any(Function),
    )
  })

  it('the returned cleanup function removes event listeners', () => {
    const script: Script = {
      type: 'script',
      enabled: true,
      name: 'cleanupTest',
      id: 'script-clean',
      content: '',
      info: '',
      button: { enabled: true, buttons: [] },
      data: {},
      export_with: { data: true, button: true },
    }

    const trees: ScriptTree[] = [script]
    const cleanup = setupScriptAutoExecution(trees, {
      session: { id: 'test', messages: [] },
      container,
    })

    cleanup()

    expect(removeEventListenerSpy).toHaveBeenCalledWith(
      'script:event',
      expect.any(Function),
    )
    expect(removeEventListenerSpy).toHaveBeenCalledWith(
      'script:generate',
      expect.any(Function),
    )
  })

  it('creates iframe for scripts whose name matches the event name', () => {
    const targetScript: Script = {
      type: 'script',
      enabled: true,
      name: 'onMessage',
      id: 'script-1',
      content: 'console.log("matched")',
      info: '',
      button: { enabled: true, buttons: [] },
      data: {},
      export_with: { data: true, button: true },
    }

    const nonMatchingScript: Script = {
      type: 'script',
      enabled: true,
      name: 'otherScript',
      id: 'script-2',
      content: 'console.log("not called")',
      info: '',
      button: { enabled: true, buttons: [] },
      data: {},
      export_with: { data: true, button: true },
    }

    const trees: ScriptTree[] = [targetScript, nonMatchingScript]

    const cleanup = setupScriptAutoExecution(trees, {
      session: { id: 'test', messages: [] },
      container,
    })

    // container should be empty before event dispatch
    expect(container.children.length).toBe(0)

    document.dispatchEvent(
      new CustomEvent('script:event', {
        detail: { event: 'onmessage', args: [] },
      }),
    )

    // Only the matching script should have been executed (iframe appended)
    expect(container.children.length).toBe(1)

    cleanup()
  })

  it('does not create iframes for disabled scripts', () => {
    const enabledScript: Script = {
      type: 'script',
      enabled: true,
      name: 'onMessage',
      id: 'script-1',
      content: 'console.log("enabled")',
      info: '',
      button: { enabled: true, buttons: [] },
      data: {},
      export_with: { data: true, button: true },
    }

    const disabledScript: Script = {
      type: 'script',
      enabled: false,
      name: 'onMessage',
      id: 'script-2',
      content: 'console.log("disabled")',
      info: '',
      button: { enabled: true, buttons: [] },
      data: {},
      export_with: { data: true, button: true },
    }

    const trees: ScriptTree[] = [enabledScript, disabledScript]

    const cleanup = setupScriptAutoExecution(trees, {
      session: { id: 'test', messages: [] },
      container,
    })

    document.dispatchEvent(
      new CustomEvent('script:event', {
        detail: { event: 'onmessage', args: [] },
      }),
    )

    // Only the enabled script should produce an iframe
    expect(container.children.length).toBe(1)

    cleanup()
  })

  it('creates iframe when event name matches a button name', () => {
    const scriptWithButton: Script = {
      type: 'script',
      enabled: true,
      name: 'MyScript',
      id: 'script-btn',
      content: 'console.log("button matched")',
      info: '',
      button: {
        enabled: true,
        buttons: [
          { name: 'Greet', visible: true },
          { name: 'Wave', visible: false },
        ],
      },
      data: {},
      export_with: { data: true, button: true },
    }

    const trees: ScriptTree[] = [scriptWithButton]
    const cleanup = setupScriptAutoExecution(trees, {
      session: { id: 'test', messages: [] },
      container,
    })

    document.dispatchEvent(
      new CustomEvent('script:event', {
        detail: { event: 'greet', args: [] },
      }),
    )

    expect(container.children.length).toBe(1)

    cleanup()
  })

  it('works with script:generate event type', () => {
    const script: Script = {
      type: 'script',
      enabled: true,
      name: 'onGenerate',
      id: 'script-gen',
      content: 'console.log("generate")',
      info: '',
      button: { enabled: true, buttons: [] },
      data: {},
      export_with: { data: true, button: true },
    }

    const trees: ScriptTree[] = [script]
    const cleanup = setupScriptAutoExecution(trees, {
      session: { id: 'test', messages: [] },
      container,
    })

    document.dispatchEvent(
      new CustomEvent('script:generate', {
        detail: { event: 'ongenerate', args: [] },
      }),
    )

    expect(container.children.length).toBe(1)

    cleanup()
  })
})
