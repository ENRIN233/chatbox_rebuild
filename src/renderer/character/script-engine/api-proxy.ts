import { replaceMacros } from '../macros'
import { getCharacterStore } from '../store'
import { getWorldBookStore } from '../world-book'
import { getPresetStore } from '../presets'
import { getScriptStore } from '../script-store/store'
import { executeSlashCommand } from './slash-commands'
import type { Script, ScriptTree } from '../script-store/types'
import type { ScriptChatMessage } from './api-types'

/**
 * Handles postMessage events from sandboxed script iframes.
 * Routes SCRIPT_API_CALL messages to the appropriate Chatbox internal API.
 *
 * Security: only known method names are dispatched. Unknown methods return errors.
 * All errors are caught and returned as SCRIPT_API_RESULT error responses — never thrown.
 */
export function handleScriptAPICall(
  event: MessageEvent,
  sessionContext: {
    characterId?: string
    characterName?: string
    messages: Array<{
      id: string
      role: string
      contentParts?: Array<{ type: string; text?: string }>
      timestamp: number
    }>
  }
): void {
  const { data } = event
  if (!data || data.type !== 'SCRIPT_API_CALL') return

  const { id, method, args } = data
  const source = event.source as Window | null

  const respond = (result?: unknown, error?: string) => {
    source?.postMessage({ type: 'SCRIPT_API_RESULT', id, result, error }, '*')
  }

  executeAPIMethod(method, args || [], sessionContext)
    .then((result) => respond(result))
    .catch((err) => respond(undefined, err instanceof Error ? err.message : String(err)))
}

// ------------------------------------------------------------------ //
// Helpers
// ------------------------------------------------------------------ //

/** Name used in script-store to persist variable data. */
const VARIABLES_TREE_NAME = '__variables__'

/**
 * Find the special variables script tree in the script store.
 * Only returns trees typed as 'script' (not 'folder').
 */
async function _findVariablesTree(
  store: ReturnType<typeof getScriptStore>,
): Promise<Script | null> {
  const trees = await store.list('global')
  for (const tree of trees) {
    if (tree.name === VARIABLES_TREE_NAME && tree.type === 'script') {
      return tree
    }
  }
  return null
}

/**
 * Build a minimal script tree for storing variables.
 */
function _makeVariablesTree(data: Record<string, unknown>): Script {
  return {
    type: 'script',
    enabled: false,
    name: VARIABLES_TREE_NAME,
    id: VARIABLES_TREE_NAME,
    content: '',
    info: '',
    data,
    button: { enabled: true, buttons: [] },
    export_with: { data: true, button: true },
  }
}

// ------------------------------------------------------------------ //
// Method dispatch
// ------------------------------------------------------------------ //

async function executeAPIMethod(
  method: string,
  args: unknown[],
  ctx: {
    characterId?: string
    characterName?: string
    messages: Array<{
      id: string
      role: string
      contentParts?: Array<{ type: string; text?: string }>
      timestamp: number
    }>
  }
): Promise<unknown> {
  switch (method) {
    // ---- character lookup ---- //
    case 'getCharacter': {
      const char = await getCharacterStore().get(args[0] as string)
      return char || null
    }
    case 'getCurrentCharacterId':
      return ctx.characterId || null
    case 'getCurrentCharacterName':
      return ctx.characterName || null

    // ---- character listing / CRUD ---- //
    case 'getCharacterNames': {
      const chars = await getCharacterStore().list()
      return chars.map((c) => c.name)
    }
    case 'createCharacter': {
      const id = await getCharacterStore().create(args[0] as any)
      return id
    }
    case 'replaceCharacter': {
      await getCharacterStore().update(args[0] as string, args[1] as any)
      return { updated: true }
    }

    // ---- chat messages ---- //
    case 'getChatMessages': {
      return ctx.messages.map(
        (m): ScriptChatMessage => ({
          id: m.id,
          role: m.role as ScriptChatMessage['role'],
          content: m.contentParts?.map((p) => p.text || '').join('') || '',
          timestamp: m.timestamp,
        })
      )
    }

    // ---- variables ---- //
    case 'getVariables': {
      const store = getScriptStore()
      const trees = await store.list('global')
      const all: Record<string, unknown> = {}
      for (const tree of trees) {
        if (tree.type === 'script' && tree.data && typeof tree.data === 'object') {
          Object.assign(all, tree.data)
        }
      }
      return all
    }
    case 'replaceVariables': {
      const store = getScriptStore()
      const vars = (args[0] as Record<string, unknown>) || {}
      const existing = await _findVariablesTree(store)
      if (existing) {
        await store.update('global', existing.id, { data: vars } as Partial<ScriptTree>)
      } else {
        await store.create('global', _makeVariablesTree(vars) as ScriptTree)
      }
      return { saved: true }
    }
    case 'updateVariablesWith': {
      const store = getScriptStore()
      const vars = (args[0] as Record<string, unknown>) || {}
      const existing = await _findVariablesTree(store)
      if (existing) {
        const merged = { ...(existing.data || {}), ...vars }
        await store.update('global', existing.id, { data: merged } as Partial<ScriptTree>)
      } else {
        await store.create('global', _makeVariablesTree(vars) as ScriptTree)
      }
      return { updated: true }
    }
    case 'getVariable': {
      const store = getScriptStore()
      const key = args[0] as string
      const existing = await _findVariablesTree(store)
      if (existing && existing.data) {
        const value = (existing.data as Record<string, unknown>)[key]
        return value !== undefined ? value : null
      }
      return null
    }
    case 'setVariable': {
      const store = getScriptStore()
      const key = args[0] as string
      const value = args[1]
      const existing = await _findVariablesTree(store)
      if (existing) {
        const updated = { ...(existing.data || {}), [key]: value }
        await store.update('global', existing.id, { data: updated } as Partial<ScriptTree>)
      } else {
        await store.create('global', _makeVariablesTree({ [key]: value }) as ScriptTree)
      }
      return { set: true }
    }

    // ---- macros ---- //
    case 'substitudeMacros': {
      return replaceMacros(args[0] as string, ctx.characterName || 'Assistant', 'User')
    }
    case 'registerMacroLike': {
      const name = args[0] as string
      const value = args[1] as string
      if (typeof window !== 'undefined') {
        const customMacros: Record<string, string> = (
          (window as any).__customMacros = (window as any).__customMacros || {}
        )
        customMacros[name] = value
      }
      return { registered: true }
    }

    // ---- generation ---- //
    case 'generate': {
      const params = (args[0] as { user_input?: string; overrides?: Record<string, unknown> }) || {}
      // Dispatch a CustomEvent the orchestration pipeline can listen for
      if (typeof document !== 'undefined') {
        document.dispatchEvent(
          new CustomEvent('script:generate', {
            detail: { user_input: params.user_input || '', overrides: params.overrides },
          })
        )
      }
      return { response: '[Script generation dispatched]' }
    }

    // ---- preset ---- //
    case 'getPreset': {
      const preset = await getPresetStore().get(args[0] as string)
      return preset || null
    }
    case 'getPresets': {
      return await getPresetStore().list()
    }
    case 'createPreset': {
      const id = await getPresetStore().create(args[0] as any)
      return id
    }
    case 'loadPreset': {
      return { loaded: true, presetId: args[0] as string }
    }

    // ---- world book ---- //
    case 'getWorldbook': {
      const wb = await getWorldBookStore().get(args[0] as string)
      return wb || null
    }
    case 'getWorldbooks': {
      return await getWorldBookStore().list()
    }
    case 'createWorldbook': {
      const id = await getWorldBookStore().create(args[0] as any)
      return id
    }
    case 'replaceWorldbook': {
      await getWorldBookStore().update(args[0] as string, args[1] as any)
      return { updated: true }
    }

    // ---- slash ---- //
    case 'triggerSlash': {
      const result = await executeSlashCommand(args[0] as string, {
        characterId: ctx.characterId,
        characterName: ctx.characterName,
      })
      return result
    }

    default:
      throw new Error(`Unknown API method: ${method}`)
  }
}
