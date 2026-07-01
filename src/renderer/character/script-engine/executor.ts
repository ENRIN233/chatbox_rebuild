import { createScriptSandbox } from './sandbox'
import { handleScriptAPICall } from './api-proxy'
import { type Script, type ScriptFolder, type ScriptTree, flattenScriptTree } from '../script-store/types'

export interface ExecutionContext {
  session: {
    id: string
    characterId?: string
    characterName?: string
    messages: Array<{
      id: string
      role: string
      contentParts?: Array<{ type: string; text?: string }>
      timestamp: number
    }>
  }
  container: HTMLElement
}

/**
 * Execute a single script in a sandboxed iframe.
 * Returns the iframe element (hidden by default; shown when output appears).
 */
export function executeScript(script: Script, ctx: ExecutionContext): HTMLIFrameElement {
  const iframe = createScriptSandbox(script.content, script.id)

  // Hook postMessage listener on the parent window
  const listener = (event: MessageEvent) => {
    // Verify source is our iframe
    if (event.source !== iframe.contentWindow) return
    handleScriptAPICall(event, ctx.session)
  }
  window.addEventListener('message', listener)

  // Clean up listener when iframe is removed
  const cleanup = () => {
    window.removeEventListener('message', listener)
  }
  // Observe container for iframe removal to clean up listener
  const containerObserver = new MutationObserver(() => {
    if (!ctx.container.contains(iframe)) {
      cleanup()
      containerObserver.disconnect()
    }
  })
  containerObserver.observe(ctx.container, { childList: true, subtree: true })

  // Also add a 60-second timeout safety net
  const timeoutId = setTimeout(() => {
    if (ctx.container.contains(iframe)) {
      iframe.remove()
    }
    cleanup()
    containerObserver.disconnect()
  }, 60_000)

  iframe.addEventListener('load', () => {
    // When iframe loads, attach a MutationObserver to detect output
    try {
      const doc = iframe.contentDocument
      if (doc) {
        const output = doc.getElementById('output')
        if (output) {
          const observer = new MutationObserver(() => {
            if (output.textContent && output.textContent.trim()) {
              iframe.style.display = 'block'
            }
          })
          observer.observe(output, { childList: true, characterData: true, subtree: true })
        }
      }
    } catch {
      // Cross-origin — expected with sandbox, skip output detection
    }
  })

  // Cancel timeout on early cleanup
  iframe.addEventListener('load', () => clearTimeout(timeoutId), { once: true })

  ctx.container.appendChild(iframe)

  return iframe
}

/**
 * Execute all enabled scripts recursively from a ScriptTree array.
 * Flattens folders, filters by enabled, and executes each.
 */
export function executeScriptTrees(
  trees: ScriptTree[],
  ctx: ExecutionContext,
): HTMLIFrameElement[] {
  const scripts = trees
    .filter((t) => t.enabled)
    .flatMap((t) => flattenScriptTree(t))
    .filter((s) => s.enabled)

  return scripts.map((script) => executeScript(script, ctx))
}

/**
 * Get all button definitions from enabled scripts.
 * Used by ScriptPanel to render the button UI.
 */
export function getScriptButtons(
  trees: ScriptTree[],
): Array<{
  scriptId: string
  scriptName: string
  buttons: Array<{ name: string; visible: boolean }>
}> {
  return trees
    .filter((t) => t.enabled)
    .flatMap((t) => flattenScriptTree(t))
    .filter((s) => s.enabled && s.button?.enabled)
    .map((s) => ({
      scriptId: s.id,
      scriptName: s.name,
      buttons: (s.button?.buttons || []).filter((b) => b.visible),
    }))
    .filter((sb) => sb.buttons.length > 0)
}

/**
 * Find and execute a specific script by button name.
 */
export function executeScriptByButton(
  buttonName: string,
  trees: ScriptTree[],
  ctx: ExecutionContext,
): HTMLIFrameElement | null {
  const buttons = getScriptButtons(trees)
  for (const sb of buttons) {
    const matched = sb.buttons.find((b) => b.name === buttonName)
    if (matched) {
      const script = trees
        .flatMap((t) => flattenScriptTree(t))
        .find((s) => s.id === sb.scriptId)
      if (script) {
        return executeScript(script, ctx)
      }
    }
  }
  return null
}
/**
 * Auto-execute scripts that have matching event listeners.
 * Scripts can listen for events via `script:event` custom DOM events.
 * Returns a cleanup function that removes event listeners.
 */
export function setupScriptAutoExecution(
  trees: ScriptTree[],
  ctx: ExecutionContext,
): () => void {
  const scripts = trees
    .filter((t) => t.enabled)
    .flatMap((t) => flattenScriptTree(t))
    .filter((s) => s.enabled)

  if (scripts.length === 0) return () => {}

  const handler = (event: Event) => {
    const customEvent = event as CustomEvent<{ event: string; args: string[] }>
    const eventName = customEvent.detail?.event
    if (!eventName) return

    // Find scripts whose name or button name matches the event
    const matchingScripts = scripts.filter((s) => {
      const buttonNames = s.button.buttons.map((b) => b.name.toLowerCase())
      return (
        s.name.toLowerCase() === eventName ||
        buttonNames.includes(eventName)
      )
    })

    for (const script of matchingScripts) {
      executeScript(script, ctx)
    }
  }

  document.addEventListener('script:event', handler)
  document.addEventListener('script:generate', handler)

  return () => {
    document.removeEventListener('script:event', handler)
    document.removeEventListener('script:generate', handler)
  }
}
