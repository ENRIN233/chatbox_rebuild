import { z } from 'zod'

export const CharacterCardSchema = z.object({
  // Core V2 spec fields
  name: z.string().min(1, 'Character name is required'),
  description: z.string().default(''),
  personality: z.string().default(''),
  scenario: z.string().default(''),
  first_mes: z.string().default(''),
  mes_example: z.string().default(''),

  // SillyTavern extended fields
  system_prompt: z.string().default(''),
  post_history_instructions: z.string().default(''),
  alternate_greetings: z.array(z.string()).default([]),

  // Metadata
  tags: z.string().default(''),
  creator: z.string().default(''),
  character_version: z.string().default(''),
  extensions: z.record(z.string(), z.unknown()).default({}),
})

export type CharacterCard = z.infer<typeof CharacterCardSchema>

export const CharacterSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  tags: z.string().default(''),
  updatedAt: z.number(),
  avatarBlobKey: z.string().nullable().default(null),
})

export type CharacterSummary = z.infer<typeof CharacterSummarySchema>

export const CHARACTER_STORAGE_KEY = 'characters'

export function createDefaultCharacter(name: string): CharacterCard {
  return CharacterCardSchema.parse({ name })
}