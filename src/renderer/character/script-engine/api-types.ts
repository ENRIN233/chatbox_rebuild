// script-engine/api-types.ts

/** Parameters for the generate API */
export interface GenerateParams {
  user_input: string
  use_preset?: string
  overrides?: {
    scenario?: string
    system_prompt?: string
    temperature?: number
    max_tokens?: number
  }
  image?: string | string[]
  should_silence?: boolean
  tool_calls?: boolean
}

/** Shape of a chat message visible to scripts */
export interface ScriptChatMessage {
  id: string
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string
  timestamp: number
}

/** P0 API surface — directly callable by scripts via postMessage */
export interface ChatboxScriptAPI {
  // character
  getCharacter(id: string): Promise<Record<string, unknown> | null>
  getCurrentCharacterId(): Promise<string | null>
  getCurrentCharacterName(): Promise<string | null>

  // character listing / CRUD
  getCharacterNames(): Promise<string[]>
  createCharacter(data: Record<string, unknown>): Promise<string>
  replaceCharacter(id: string, data: Record<string, unknown>): Promise<void>

  // chat messages
  getChatMessages(): Promise<ScriptChatMessage[]>

  // variables
  getVariables(): Promise<Record<string, unknown>>
  replaceVariables(vars: Record<string, unknown>): Promise<void>
  updateVariablesWith(vars: Record<string, unknown>): Promise<void>
  getVariable(key: string): Promise<unknown>
  setVariable(key: string, value: unknown): Promise<void>

  // macros
  substitudeMacros(text: string): Promise<string>
  registerMacroLike(name: string, value: string): Promise<void>

  // generation
  generate(params: GenerateParams): Promise<{ prompt: string } | { response: string }>

  // preset / worldbook lookup
  getPreset(id: string): Promise<Record<string, unknown> | null>
  getWorldbook(id: string): Promise<Record<string, unknown> | null>

  // preset / worldbook listing / CRUD
  getPresets(): Promise<Array<{ id: string; name: string }>>
  createPreset(data: Record<string, unknown>): Promise<string>
  loadPreset(id: string): Promise<{ loaded: boolean; presetId: string }>

  getWorldbooks(): Promise<Array<{ id: string; name: string }>>
  createWorldbook(data: Record<string, unknown>): Promise<string>
  replaceWorldbook(id: string, data: Record<string, unknown>): Promise<void>

  // slash commands
  triggerSlash(command: string): Promise<string>
}

/** Message sent from iframe to parent via postMessage */
export interface ScriptAPICallMessage {
  type: 'SCRIPT_API_CALL'
  id: number
  method: string
  args: unknown[]
}

/** Response sent from parent to iframe via postMessage */
export interface ScriptAPIResultMessage {
  type: 'SCRIPT_API_RESULT'
  id: number
  result?: unknown
  error?: string
}

/** All known postMessage types */
export type ScriptMessage = ScriptAPICallMessage | ScriptAPIResultMessage