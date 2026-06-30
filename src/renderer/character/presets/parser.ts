import { PresetDataSchema } from './types'
import type { PresetData } from './types'

/**
 * Parse a SillyTavern preset from a JSON File object.
 */
export async function parseSillyTavernPreset(file: File): Promise<PresetData> {
  const text = await file.text()
  return parsePresetFromText(text)
}

/**
 * Parse a SillyTavern preset from a JSON string.
 * Validates against PresetDataSchema, filling defaults for missing fields.
 */
export function parsePresetFromText(json: string): PresetData {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new Error('Invalid JSON: file is not valid JSON')
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Invalid preset format: expected a JSON object')
  }

  // Zod validation fills defaults and throws on type mismatches
  return PresetDataSchema.parse(parsed)
}