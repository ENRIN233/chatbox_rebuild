import { z } from 'zod'

export const PresetPromptSchema = z.object({
  identifier: z.string().optional(),
  name: z.string(),
  role: z.enum(['system', 'user', 'assistant']).default('system'),
  content: z.string().default(''),
  position: z.enum(['relative', 'in_chat']).default('relative'),
  depth: z.number().default(0),
  order: z.number().default(100),
  enabled: z.boolean().default(true),
  marker: z.boolean().default(false),
  triggers: z.array(z.enum(['normal', 'continue', 'impersonate', 'swipe', 'regenerate', 'quiet'])).default([]),
})

export const PresetDataSchema = z.object({
  name: z.string().default('Untitled Preset'),
  main_prompt: z.string().default(''),
  auxiliary_prompt: z.string().default(''),
  post_history_instructions: z.string().default(''),
  prompts: z.array(PresetPromptSchema).default([]),
  format_templates: z.object({
    world_info: z.string().default(''),
    scenario: z.string().default(''),
    personality: z.string().default(''),
  }).default({ world_info: '', scenario: '', personality: '' }),
  stopping_strings: z.array(z.string()).default([]),
  start_reply_with: z.string().default(''),
  wrap_in_quotes: z.boolean().default(false),
  new_chat_marker: z.string().default(''),
  continue_nudge: z.string().default(''),
  group_nudge: z.string().default(''),
}).strip()

export type PresetPrompt = z.infer<typeof PresetPromptSchema>
export type PresetData = z.infer<typeof PresetDataSchema>

export const PRESET_STORAGE_KEY = 'presets'