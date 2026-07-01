export interface GlobalVarStoreData {
  global: Record<string, string>
}

export interface MacroContext {
  globalVars: Record<string, string>
  chatVars: Record<string, string>
  userInput?: string
  charName?: string
  userName?: string
  chatHistory?: string
}

export const ST_VARIABLES_STORAGE_KEY = 'st_global_vars'
