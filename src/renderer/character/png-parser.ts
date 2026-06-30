import { CharacterCardSchema } from './types'
import type { CharacterCard } from './types'

export interface PNGChunk {
  type: string
  data: Uint8Array
}

export interface ParseResult {
  card: CharacterCard
  avatarBlob?: Blob
  expressions?: Record<string, string> // name → base64 PNG data
}

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

export function validatePNGSignature(bytes: Uint8Array): boolean {
  if (bytes.length < PNG_SIGNATURE.length) return false
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false
  }
  return true
}

export function extractPNGChunks(bytes: Uint8Array): PNGChunk[] {
  const chunks: PNGChunk[] = []
  let offset = PNG_SIGNATURE.length
  while (offset + 8 <= bytes.length) {
    const length =
      ((bytes[offset] << 24) |
        (bytes[offset + 1] << 16) |
        (bytes[offset + 2] << 8) |
        bytes[offset + 3]) >>>
      0
    offset += 4
    const type = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3],
    )
    offset += 4
    if (offset + length + 4 > bytes.length) break
    const data = bytes.slice(offset, offset + length)
    offset += length + 4 // skip data + CRC
    chunks.push({ type, data })
  }
  return chunks
}

export function findCharaChunk(chunks: PNGChunk[]): PNGChunk | undefined {
  return chunks.find((chunk) => {
    if (chunk.type !== 'tEXt') return false
    const nullIdx = chunk.data.indexOf(0)
    if (nullIdx === -1) return false
    const keyword = new TextDecoder().decode(chunk.data.slice(0, nullIdx))
    return keyword === 'chara'
  })
}

export function extractTextFromChunk(chunk: PNGChunk): string {
  const nullIdx = chunk.data.indexOf(0)
  if (nullIdx === -1) return ''
  return new TextDecoder().decode(chunk.data.slice(nullIdx + 1))
}

export function decodeCharaText(base64Text: string): CharacterCard {
  let json: Record<string, unknown>
  try {
    // atob returns a Latin-1 string where bytes 128-255 become individual chars.
    // Convert to Uint8Array then decode as UTF-8 to properly handle CJK characters.
    const binaryStr = atob(base64Text.trim())
    const bytes = Uint8Array.from(binaryStr, (c) => c.charCodeAt(0))
    const decoded = new TextDecoder('utf-8').decode(bytes)
    json = JSON.parse(decoded)
  } catch {
    throw new Error('Corrupted character data: failed to decode base64 JSON')
  }
  // V2: unwrap chara or data sub-object (some creators use "data" instead of "chara"); V1: use flat structure
  const data =
    json.spec === 'chara_card_v2' && typeof json.chara === 'object' && json.chara
      ? json.chara
      : json.spec === 'chara_card_v2' && typeof json.data === 'object' && json.data
        ? json.data
        : json
  return CharacterCardSchema.parse(data)
}

/**
 * Extracts expression image data from card.extensions.expressions
 * and removes the raw data from the card to keep the stored card lean.
 */
export function extractExpressionsFromCard(
  card: CharacterCard,
): Record<string, string> | undefined {
  if (
    !card.extensions?.expressions ||
    typeof card.extensions.expressions !== 'object'
  ) {
    return undefined
  }

  const raw = card.extensions.expressions as Record<string, unknown>
  const extracted: Record<string, string> = {}

  for (const [name, value] of Object.entries(raw)) {
    if (typeof value === 'string' && value.length > 100) {
      // Looks like base64 PNG data (long enough to be an image)
      extracted[name] = value
    }
  }

  if (Object.keys(extracted).length === 0) {
    return undefined
  }

  // Remove raw data from the card JSON to keep stored card lean
  delete (card.extensions as Record<string, unknown>).expressions

  return extracted
}

export async function parseCharacterPNG(file: File): Promise<ParseResult> {
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  if (!validatePNGSignature(bytes)) {
    throw new Error('Not a valid PNG file: invalid signature')
  }
  const chunks = extractPNGChunks(bytes)
  const charaChunk = findCharaChunk(chunks)
  if (!charaChunk) {
    throw new Error(
      'Not a valid SillyTavern character card: no "chara" metadata found',
    )
  }
  const charaText = extractTextFromChunk(charaChunk)
  const card = decodeCharaText(charaText)
  const avatarBlob = new Blob([bytes], { type: 'image/png' })

  // Extract expressions from card extensions
  const expressions = extractExpressionsFromCard(card)

  return { card, avatarBlob, expressions }
}
