import { z } from 'zod'

export const WorldEntryPositionEnum = z.enum([
  'before_char_defs', 'after_char_defs', 'before_examples', 'after_examples',
  'top_an', 'bottom_an', 'at_depth', 'outlet',
])

export const WorldEntryRoleEnum = z.enum(['system', 'user', 'assistant'])

export const SelectiveLogicEnum = z.enum(['AND_ANY', 'AND_ALL', 'NOT_ANY', 'NOT_ALL'])

export const InsertionStrategyEnum = z.enum(['sorted_evenly', 'character_lore_first', 'global_lore_first'])

export const TriggerTypeEnum = z.enum(['normal', 'continue', 'impersonate', 'swipe', 'regenerate', 'quiet'])

export const WorldEntrySchema = z.object({
  id: z.string(),
  keys: z.array(z.string()).default([]),
  secondary_keys: z.array(z.string()).default([]),
  content: z.string().default(''),
  enabled: z.boolean().default(true),
  constant: z.boolean().default(false),
  vectorized: z.boolean().default(false),
  insertion_order: z.number().default(100),
  position: WorldEntryPositionEnum.default('after_char_defs'),
  depth: z.number().default(0),
  role: WorldEntryRoleEnum.default('system'),
  probability: z.number().min(0).max(100).default(100),
  group: z.string().default(''),
  groupWeight: z.number().default(100),
  selective_logic: SelectiveLogicEnum.default('AND_ANY'),
  caseSensitive: z.boolean().default(false),
  matchWholeWords: z.boolean().default(true),
  delay_until_recursion: z.boolean().default(false),
  non_recursable: z.boolean().default(false),
  prevent_recursion: z.boolean().default(false),
  recursionLevel: z.number().default(1),
  sticky: z.number().default(0),
  cooldown: z.number().default(0),
  delay: z.number().default(0),
  character_filter: z.string().default(''),
  character_exclude_filter: z.string().default(''),
  scan_depth: z.number().nullable().default(null),
  outletName: z.string().default(''),
  automation_id: z.string().default(''),
  title: z.string().default(''),
  useGroupScoring: z.boolean().default(false),
  triggerTypes: z.array(TriggerTypeEnum).default([]),
  extraSources: z.object({
    characterDescription: z.boolean().default(false),
    characterPersonality: z.boolean().default(false),
    scenario: z.boolean().default(false),
    personaDescription: z.boolean().default(false),
    characterNote: z.boolean().default(false),
    creatorNotes: z.boolean().default(false),
  }).default({
    characterDescription: false,
    characterPersonality: false,
    scenario: false,
    personaDescription: false,
    characterNote: false,
    creatorNotes: false,
  }),
}).strip()

export const WorldBookSettingsSchema = z.object({
  scanDepth: z.number().default(10),
  includeNames: z.boolean().default(true),
  budget: z.number().default(2048),
  contextPercent: z.number().min(0).max(100).default(100),
  minActivations: z.number().default(0),
  maxDepth: z.number().default(20),
  maxRecursionSteps: z.number().default(0),
  caseSensitiveKeys: z.boolean().default(false),
  matchWholeWords: z.boolean().default(true),
  insertionStrategy: InsertionStrategyEnum.default('sorted_evenly'),
  alertOnOverflow: z.boolean().default(false),
  vectorStorageEnabled: z.boolean().default(false),
  vectorMaxEntries: z.number().default(5),
  vectorQueryMessages: z.number().default(3),
}).strip()

/**
 * SillyTavern world book file format:
 * { entries: { "id1": {...}, "id2": {...} }, scanDepth, budget, ... }
 * The entries field uses a Record (object) keyed by UUID, not an array.
 * Settings fields are optionally embedded alongside entries.
 * name is a display label for the world book (may be absent in raw exports).
 */
export const WorldBookFileSchema = z.object({
  entries: z.record(z.string(), WorldEntrySchema).default({}),
  name: z.string().optional(),
}).and(WorldBookSettingsSchema.partial())

export const ActivatedEntrySchema = z.object({
  entry: WorldEntrySchema,
  position: WorldEntryPositionEnum,
  order: z.number(),
})

// ── Inferred Types ──

export type WorldEntry = z.infer<typeof WorldEntrySchema>
export type WorldBookSettings = z.infer<typeof WorldBookSettingsSchema>
export type WorldBookFile = z.infer<typeof WorldBookFileSchema>
export type ActivatedEntry = z.infer<typeof ActivatedEntrySchema>
export type WorldEntryPosition = z.infer<typeof WorldEntryPositionEnum>
export type WorldEntryRole = z.infer<typeof WorldEntryRoleEnum>
export type SelectiveLogic = z.infer<typeof SelectiveLogicEnum>
export type InsertionStrategy = z.infer<typeof InsertionStrategyEnum>

// ── Constants ──

/** Default world book settings used when an imported file has no settings block */
export const DEFAULT_WORLD_BOOK_SETTINGS: WorldBookSettings = {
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

export const WORLD_BOOK_STORAGE_KEY = 'world_books'