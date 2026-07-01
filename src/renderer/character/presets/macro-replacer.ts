import { replaceMacros } from '../macros'
import type { CharacterCard } from '../types'

/**
 * Context for preset macro replacement.
 * All fields except char are optional — macros degrade gracefully.
 */
export interface MacroReplacementContext {
  char: CharacterCard
  userName?: string
  modelName?: string
  personaDescription?: string
  worldInfoBefore?: string
  worldInfoAfter?: string
  chatHistory?: string
}

/**
 * Replaces SillyTavern preset macros in a template string.
 *
 * Supported macros:
 *   {{char}}         → character.name
 *   {{user}}          → userName
 *   {{persona}}       → personaDescription (or "User")
 *   {{scenario}}      → char.scenario
 *   {{personality}}   → char.personality
 *   {{original}}      → preserved literal (the original {{original}} text)
 *   {{model}}          → modelName (or "")
 *   {{mesExamples}}   → char.mes_example
 *   {{firstMsg}}      → char.first_mes
 *   {{description}}   → char.description
 *   {{wi_before}}     → worldInfoBefore (or "")
 *   {{wi_after}}      → worldInfoAfter (or "")
 *   {{chatHistory}}    → chatHistory (or "")
 *   {{outlet::Name}} → placeholder for world book outlet (replaced with "")
 */
export function replacePresetMacros(text: string, ctx: MacroReplacementContext): string {
  let result = text

  // Core macros (extend existing replaceMacros from Phase 0)
  result = replaceMacros(result, ctx.char.name, ctx.userName || 'User')

  // Character-definition macros
  result = result.replace(/{{\s*persona\s*}}/gi, ctx.personaDescription || 'User')
  result = result.replace(/{{\s*scenario\s*}}/gi, ctx.char.scenario || '')
  result = result.replace(/{{\s*personality\s*}}/gi, ctx.char.personality || '')
  result = result.replace(/{{\s*description\s*}}/gi, ctx.char.description || '')
  result = result.replace(/{{\s*mesExamples\s*}}/gi, ctx.char.mes_example || '')
  result = result.replace(/{{\s*firstMsg\s*}}/gi, ctx.char.first_mes || '')

  // Model
  result = result.replace(/{{\s*model\s*}}/gi, ctx.modelName || '')

  // World info
  result = result.replace(/{{\s*wi_before\s*}}/gi, ctx.worldInfoBefore || '')
  result = result.replace(/{{\s*wi_after\s*}}/gi, ctx.worldInfoAfter || '')

  // Chat history
  result = result.replace(/{{\s*chatHistory\s*}}/gi, ctx.chatHistory ?? '')

  // {{original}} is preserved as-is (SillyTavern placeholder for per-char PHI override)
  // -- no replacement needed, the token stays in the text

  // {{outlet::Name}} — placeholder for world book outlets
  // SillyTavern resolves these after world info activation.
  result = result.replace(/{{\s*outlet::([^}\s]+)\s*}}/gi, '')

  return result
}