import { WorldBookFileSchema } from './types'
import type { WorldBookFile } from './types'

/**
 * Parse a SillyTavern world book from a JSON File object.
 * Supports both:
 * - V1: { entries: { "id1": {...}, "id2": {...} }, scanDepth, ... }
 * - V2: The same format embedded in character card's character_book field
 */
export async function parseWorldBookJSON(file: File): Promise<WorldBookFile> {
  const text = await file.text()
  return parseWorldBookFromText(text)
}

/**
 * Parse a SillyTavern world book from a JSON string.
 *
 * The SillyTavern format uses { entries: { "uuid": WorldEntry, ... }, ...settings }
 * where entries is a Record (object keyed by ID), NOT an array.
 */
export function parseWorldBookFromText(json: string): WorldBookFile {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new Error('Invalid JSON: file is not valid JSON')
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Invalid world book format: expected a JSON object')
  }

  const obj = parsed as Record<string, unknown>

  // V2 embedded in character card: { spec: "chara_card_v2", chara: { name, character_book: {...} } }
  if (obj.spec === 'chara_card_v2' && obj.chara && typeof obj.chara === 'object') {
    const chara = obj.chara as Record<string, unknown>
    if (chara.character_book && typeof chara.character_book === 'object') {
      const book = chara.character_book as Record<string, unknown>
      // Normalize: if entries is an array, convert to Record by id
      if (Array.isArray(book.entries)) {
        const entriesObj: Record<string, unknown> = {}
        for (const entry of book.entries) {
          if (entry && typeof entry === 'object' && 'id' in entry) {
            entriesObj[entry.id as string] = entry
          }
        }
        book.entries = entriesObj
      }
      return WorldBookFileSchema.parse(book)
    }
    // Character card without world book — return empty
    return WorldBookFileSchema.parse({ entries: {} })
  }

  // V1 flat format: { entries: {...}, scanDepth, budget/contextPercent, ... }
  // Normalize entries if it's an array
  if (Array.isArray(obj.entries)) {
    const entriesObj: Record<string, unknown> = {}
    for (const entry of obj.entries) {
      if (entry && typeof entry === 'object' && 'id' in entry) {
        entriesObj[entry.id as string] = entry
      }
    }
    obj.entries = entriesObj
  }

  return WorldBookFileSchema.parse(obj)
}