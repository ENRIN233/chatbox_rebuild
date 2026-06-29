import { CharacterCardSchema } from './types'
import type { CharacterCard } from './types'

export async function parseCharacterJSON(file: File): Promise<CharacterCard> {
  const text = await file.text()
  let json: Record<string, unknown>
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error('Invalid JSON file')
  }
  // V2: unwrap chara sub-object; V1: use flat structure
  const data =
    json.spec === 'chara_card_v2' && json.chara && typeof json.chara === 'object'
      ? json.chara
      : json
  return CharacterCardSchema.parse(data)
}
