export { CharacterCardSchema, CharacterSummarySchema, createDefaultCharacter, CHARACTER_STORAGE_KEY } from './types'
export type { CharacterCard, CharacterSummary } from './types'
export { replaceMacros } from './macros'
export { parseCharacterPNG } from './png-parser'
export type { ParseResult, PNGChunk } from './png-parser'
export { parseCharacterJSON } from './json-parser'
export { cleanGalContent, greetingTitle } from './greeting-utils'
export { estimateCharacterOverhead, CHARACTER_OVERHEAD_SAFETY_MARGIN } from './token-estimator'
export { buildCharacterContext, buildCharacterDef, injectAuthorNote, injectFirstMessage } from './context-builder'
export type { CharacterContextOptions } from './context-builder'
export { createCharacterStore, getCharacterStore } from './store'
export type { CharacterStore } from './store'
export { extractRegexScripts, getMergedScripts, applyRegexScripts } from './regex-scripts'
export type { RegexScript } from './regex-scripts'
export { GALRenderer, useCharacterCard } from './gal-renderer'

// Phase 3A: Script Engine
export { getScriptStore, createScriptStore } from './script-store'
export type { ScriptStore } from './script-store'
export {
  ScriptButtonSchema, ScriptSchema, ScriptFolderSchema, ScriptTreeSchema,
  isScript, isScriptFolder, flattenScriptTree,
} from './script-store'
export type { ScriptButton, Script, ScriptFolder, ScriptTree } from './script-store'
export * from './script-engine'

// Phase 3B: World Book
export * from './world-book'

// Phase 3C: Presets
export * from './presets'

// Expression Store
export { createExpressionStore, getExpressionStore } from './expression-store'
export type { ExpressionStore } from './expression-store'

// CSS Injection
export { sanitizeCSS, injectCharacterCSS, removeCharacterCSS } from './css/css-injector'

// Message Style (Phase B P1)
export { CharacterMessageStyleSchema } from './message-style/types'
export type { CharacterMessageStyle, CharacterStyleOverride } from './message-style/types'
export { createMessageStyleStore, getMessageStyleStore } from './message-style/store'
export type { MessageStyleStore } from './message-style/store'
export { mergeCharacterCSS } from './message-style/merge'

// Voice Config
export { createVoiceStore, getVoiceStore } from './voice-store'
export type { VoiceStore, CharacterVoiceConfig } from './voice-store'

// SillyTavern Variable System (Phase 3D)
export { createSTVariableStore, getSTVariableStore } from './st-variables/store'
export type { STVariableStore } from './st-variables/store'
export { resolveSTMacros, resolveSTMacrosInMessages } from './st-variables/resolver'
export type { MacroContext } from './st-variables/types'

// XML Content Extractor (dream_plot, custom schemas)
export { extractXMLContent, extractXMLContentToHTML } from './xml-extractor'
export type { ExtractedXML, XMLMetadataSection } from './xml-extractor'