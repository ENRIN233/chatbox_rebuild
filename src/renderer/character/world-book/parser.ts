import { v4 as uuidv4 } from 'uuid'
import { WorldBookFileSchema } from './types'
import type { WorldBookFile } from './types'

/**
 * SillyTavern numeric position → string enum mapping
 * 0=before_char_defs, 1=after_char_defs, 2=before_examples, 3=after_examples,
 * 4=top_an, 5=bottom_an, 6=at_depth, 7=outlet
 */
const POSITION_MAP: Record<number, string> = {
  0: 'before_char_defs',
  1: 'after_char_defs',
  2: 'before_examples',
  3: 'after_examples',
  4: 'top_an',
  5: 'bottom_an',
  6: 'at_depth',
  7: 'outlet',
}

/**
 * SillyTavern numeric role → string enum mapping
 * 0=system, 1=user, 2=assistant
 */
const ROLE_MAP: Record<number, string> = {
  0: 'system',
  1: 'user',
  2: 'assistant',
}

/**
 * Recursively convert null → undefined in an object so Zod defaults apply.
 * Also handles arrays, nested objects, and primitives.
 */
function nullToUndefined(obj: unknown): unknown {
  if (obj === null) return undefined
  if (Array.isArray(obj)) return obj.map(nullToUndefined)
  if (typeof obj === 'object' && obj !== null) {
    const result: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(obj)) {
      result[key] = nullToUndefined(value)
    }
    return result
  }
  return obj
}

/**
 * Normalize a single world entry: convert numeric position/role, ensure id, strip nulls.
 */
function normalizeEntry(entry: Record<string, unknown>): Record<string, unknown> {
  // Convert null → undefined
  const normalized = nullToUndefined(entry) as Record<string, unknown>

  // Ensure each entry has an id (generate UUID if missing)
  if (normalized.id == null) {
    normalized.id = uuidv4()
  }

  // Convert numeric position to enum string
  if (typeof normalized.position === 'number') {
    const mapped = POSITION_MAP[normalized.position]
    if (mapped) normalized.position = mapped
  }

  // Convert numeric role to enum string
  if (typeof normalized.role === 'number') {
    const mapped = ROLE_MAP[normalized.role]
    if (mapped) normalized.role = mapped
  }

  return normalized
}

/**
 * Parse a SillyTavern world book from a JSON File object.
 * Supports both:
 * - Standalone: { entries: Record<string, Entry> | Entry[], scanDepth, ... }
 * - Embedded in character card V2: { spec: "chara_card_v2", chara: { name, character_book: {...} } }
 */
export async function parseWorldBookJSON(file: File): Promise<WorldBookFile> {
  const text = await file.text()
  return parseWorldBookFromText(text)
}

/**
 * Parse a SillyTavern world book from a JSON string.
 *
 * Normalizes:
 * - entries as array → Record<uuid, Entry> (generates UUID for entries without id)
 * - Numeric position/role → string enum
 * - null → undefined (so Zod defaults apply)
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

  // Handle V2 embedded in character card: { spec: "chara_card_v2", chara: { name, character_book: {...} } }
  if (obj.spec === 'chara_card_v2' && obj.chara && typeof obj.chara === 'object') {
    const chara = obj.chara as Record<string, unknown>
    if (chara.character_book && typeof chara.character_book === 'object') {
      const book = { ...(chara.character_book as Record<string, unknown>) }
      book.entries = normalizeEntries(book.entries)
      return WorldBookFileSchema.parse(normalizeBook(book))
    }
    return WorldBookFileSchema.parse({ entries: {} })
  }

  // V1 flat format: { entries: {...} | [...], scanDepth, budget, ... }
  return WorldBookFileSchema.parse(normalizeBook({
    ...obj,
    entries: normalizeEntries(obj.entries),
  }))
}

/**
 * Normalize the entries field: array → Record, normalize each entry.
 */
function normalizeEntries(entries: unknown): Record<string, unknown> {
  if (Array.isArray(entries)) {
    const result: Record<string, unknown> = {}
    for (const rawEntry of entries) {
      if (rawEntry && typeof rawEntry === 'object') {
        const entry = normalizeEntry(rawEntry as Record<string, unknown>)
        // Use the entry's id (either original or generated) as the record key
        result[entry.id as string] = entry
      }
    }
    return result
  }

  if (entries && typeof entries === 'object' && !Array.isArray(entries)) {
    // Already a Record — normalize each entry object
    const result: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(entries)) {
      if (entry && typeof entry === 'object') {
        const normalEntry = normalizeEntry(entry as Record<string, unknown>)
        // Ensure the entry's internal id matches the record key (use key as fallback)
        if (normalEntry.id == null) normalEntry.id = key
        result[key] = normalEntry
      }
    }
    return result
  }

  return {}
}

/**
 * Apply top-level book normalization: strip nulls so Zod defaults apply.
 */
function normalizeBook(book: Record<string, unknown>): Record<string, unknown> {
  return nullToUndefined(book) as Record<string, unknown>
}
