import { z } from 'zod'

export const ScriptButtonSchema = z.object({
  name: z.string(),
  visible: z.boolean(),
})

export const ScriptSchema = z.object({
  type: z.literal('script').default('script'),
  enabled: z.boolean().default(false),
  name: z.string().default(''),
  id: z.string(),
  content: z.string().default(''),
  info: z.string().default(''),
  button: z.object({
    enabled: z.boolean().default(true),
    buttons: z.array(ScriptButtonSchema).default([]),
  }).default({ enabled: true, buttons: [] }),
  data: z.record(z.string(), z.unknown()).default({}),
  export_with: z.object({
    data: z.boolean().default(true),
    button: z.boolean().default(true),
  }).default({ data: true, button: true }),
}).strict()

export const ScriptFolderSchema = z.object({
  type: z.literal('folder').default('folder'),
  enabled: z.boolean().default(false),
  name: z.string().default(''),
  id: z.string(),
  icon: z.string().default('fa-solid fa-folder'),
  color: z.string().default('#888888'),
  scripts: z.array(ScriptSchema).default([]),
}).strict()

export const ScriptTreeSchema = z.union([
  ScriptSchema,
  ScriptFolderSchema,
])

export type Script = z.infer<typeof ScriptSchema>
export type ScriptFolder = z.infer<typeof ScriptFolderSchema>
export type ScriptTree = z.infer<typeof ScriptTreeSchema>
export type ScriptButton = z.infer<typeof ScriptButtonSchema>

export function isScript(item: ScriptTree): item is Script {
  return item.type === 'script'
}

export function isScriptFolder(item: ScriptTree): item is ScriptFolder {
  return item.type === 'folder'
}

export function flattenScriptTree(tree: ScriptTree): Script[] {
  return tree.type === 'folder' ? tree.scripts : [tree]
}

export const SCRIPT_STORAGE_KEY = 'script_trees'

export type StorageTarget = 'global' | 'character' | 'preset'

export interface ScriptStoreData {
  global: ScriptTree[]
  character: Record<string, ScriptTree[]>
  preset: Record<string, ScriptTree[]>
}

export interface ScriptStore {
  list(target: StorageTarget, bindId?: string): Promise<ScriptTree[]>
  get(target: StorageTarget, id: string, bindId?: string): Promise<ScriptTree | null>
  create(target: StorageTarget, tree: ScriptTree, bindId?: string): Promise<string>
  update(target: StorageTarget, id: string, tree: Partial<ScriptTree>, bindId?: string): Promise<void>
  delete(target: StorageTarget, id: string, bindId?: string): Promise<void>
  importFromJSON(json: string): Promise<ScriptTree[]>
}
