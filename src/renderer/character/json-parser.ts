import { CharacterCardSchema } from './types'
import type { CharacterCard } from './types'
import type { ParseResult } from './png-parser'
import { extractExpressionsFromCard } from './png-parser'

export async function parseCharacterJSON(file: File): Promise<ParseResult> {
  const text = await file.text()
  let json: Record<string, unknown>
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error('Invalid JSON file')
  }
  // V2: unwrap chara or data sub-object (some creators use "data" instead of "chara"); V1: use flat structure
  const data =
    json.spec === 'chara_card_v2' && typeof json.chara === 'object' && json.chara
      ? json.chara
      : json.spec === 'chara_card_v2' && typeof json.data === 'object' && json.data
        ? json.data
        : json
  const card = CharacterCardSchema.parse(data)

  // Extract expressions from card extensions
  const expressions = extractExpressionsFromCard(card)

  return { card, expressions }
}
