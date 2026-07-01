import { z } from 'zod'

export const CharacterMessageStyleSchema = z.object({
  bubbleColor: z.string().nullable().default(null),
  textColor: z.string().nullable().default(null),
  accentColor: z.string().nullable().default(null),
  fontFamily: z.string().nullable().default(null),
  fontSize: z.number().nullable().default(null),
  bubbleRadius: z.number().nullable().default(null),
  showAvatar: z.boolean().nullable().default(null),
  avatarPosition: z.enum(['left', 'right', 'hidden']).nullable().default(null),
  customCSS: z.string().nullable().default(null),
})

export type CharacterMessageStyle = z.infer<typeof CharacterMessageStyleSchema>

export interface CharacterStyleOverride {
  characterId: string
  style: CharacterMessageStyle
  updatedAt: number
}

export const MESSAGE_STYLE_STORAGE_KEY = 'character_message_styles'
