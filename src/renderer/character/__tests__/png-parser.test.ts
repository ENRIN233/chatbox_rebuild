import { describe, it, expect } from 'vitest'
import {
  parseCharacterPNG,
  extractPNGChunks,
  findCharaChunk,
  decodeCharaText,
  validatePNGSignature,
  extractTextFromChunk,
  extractExpressionsFromCard,
} from '../png-parser'
import type { CharacterCard } from '../types'
import type { PNGChunk } from '../png-parser'

describe('validatePNGSignature', () => {
  it('accepts a valid PNG signature', () => {
    const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
    expect(validatePNGSignature(sig)).toBe(true)
  })

  it('rejects wrong signature bytes', () => {
    const sig = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0])
    expect(validatePNGSignature(sig)).toBe(false)
  })

  it('rejects arrays shorter than the signature', () => {
    expect(validatePNGSignature(new Uint8Array(4))).toBe(false)
  })
})

describe('extractPNGChunks', () => {
  it('extracts chunks from a minimal valid PNG', () => {
    const png = buildTestPNG('chara\0' + btoa(JSON.stringify({ name: 'TestChar' })))
    const chunks = extractPNGChunks(png)
    expect(chunks.length).toBeGreaterThanOrEqual(3)
    expect(chunks.find((c) => c.type === 'tEXt')).toBeDefined()
  })
})

describe('findCharaChunk', () => {
  it('finds the chara chunk among other chunks', () => {
    const chunks: PNGChunk[] = [
      { type: 'IHDR', data: new Uint8Array(13) },
      { type: 'tEXt', data: new Uint8Array([99, 104, 97, 114, 97, 0]) }, // "chara\0"
    ]
    const found = findCharaChunk(chunks)
    expect(found).toBeDefined()
    expect(found!.type).toBe('tEXt')
  })

  it('returns undefined when no chara chunk exists', () => {
    const chunks: PNGChunk[] = [{ type: 'IHDR', data: new Uint8Array(13) }]
    expect(findCharaChunk(chunks)).toBeUndefined()
  })
})

describe('extractTextFromChunk', () => {
  it('extracts text after the null terminator', () => {
    const encoder = new TextEncoder()
    const data = encoder.encode('keyword\0Hello World')
    const chunk: PNGChunk = { type: 'tEXt', data }
    expect(extractTextFromChunk(chunk)).toBe('Hello World')
  })

  it('returns empty string when no null terminator found', () => {
    const data = new TextEncoder().encode('no null byte here')
    const chunk: PNGChunk = { type: 'tEXt', data }
    expect(extractTextFromChunk(chunk)).toBe('')
  })
})

describe('decodeCharaText', () => {
  it('decodes V2 format with outer chara wrapper', () => {
    const v2Data = {
      spec: 'chara_card_v2',
      chara: { name: 'Alice', description: 'Test' },
    }
    const b64 = btoa(JSON.stringify(v2Data))
    const result = decodeCharaText(b64)
    expect(result.name).toBe('Alice')
    expect(result.description).toBe('Test')
  })

  it('decodes V1 legacy flat format', () => {
    const v1Data = { name: 'Bob', description: 'Legacy char' }
    const b64 = btoa(JSON.stringify(v1Data))
    const result = decodeCharaText(b64)
    expect(result.name).toBe('Bob')
  })

  it('fills missing V2 fields with defaults', () => {
    const minimal = { name: 'Min' }
    const b64 = btoa(JSON.stringify(minimal))
    const result = decodeCharaText(b64)
    expect(result.name).toBe('Min')
    expect(result.description).toBe('')
    expect(result.personality).toBe('')
    expect(result.first_mes).toBe('')
  })

  it('handles Chinese characters (UTF-8 multi-byte) correctly', () => {
    const chineseData = {
      name: '绫地宁宁',
      description: '一个可爱的机器人女孩，喜欢说中文',
      personality: '温柔、善良',
      scenario: '海边小镇',
    }
    // Simulate a V2 card properly: JSON → UTF-8 bytes → btoa
    const jsonStr = JSON.stringify(chineseData)
    const utf8 = new TextEncoder().encode(jsonStr)
    const b64 = btoa(String.fromCharCode(...utf8))
    const result = decodeCharaText(b64)
    expect(result.name).toBe('绫地宁宁')
    expect(result.description).toBe('一个可爱的机器人女孩，喜欢说中文')
    expect(result.personality).toBe('温柔、善良')
    expect(result.scenario).toBe('海边小镇')
  })

  it('throws on malformed base64', () => {
    expect(() => decodeCharaText('not-valid-base64!!!')).toThrow()
  })
})

describe('parseCharacterPNG', () => {
  it('parses a V2 character card from a PNG file', async () => {
    const charaJson = {
      spec: 'chara_card_v2',
      chara: {
        name: 'Atri',
        description: 'A cute robot girl',
        personality: 'Kind',
        scenario: 'Seaside',
        first_mes: 'Hello!',
        mes_example: 'Hi',
      },
    }
    const textData = `chara\0${btoa(JSON.stringify(charaJson))}`
    const pngBlob = new Blob([buildTestPNG(textData) as unknown as BlobPart], { type: 'image/png' })
    const file = new File([pngBlob], 'atri.png', { type: 'image/png' })
    const result = await parseCharacterPNG(file)
    expect(result.card.name).toBe('Atri')
    expect(result.card.description).toBe('A cute robot girl')
    expect(result.avatarBlob).toBeInstanceOf(Blob)
    expect(result.avatarBlob!.type).toBe('image/png')
    expect(result.expressions).toBeUndefined()
  })

  it('rejects non-PNG files', async () => {
    const file = new File(['not a png'], 'test.txt', { type: 'text/plain' })
    await expect(parseCharacterPNG(file)).rejects.toThrow(/not a valid PNG/i)
  })

  it('extracts expressions from a character card PNG', async () => {
    const happyData = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk'.repeat(5)
    const sadData = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk'.repeat(5)
    const charaJson = {
      spec: 'chara_card_v2',
      chara: {
        name: 'ExpressiveChar',
        description: 'A character with expressions',
        personality: 'Expressive',
        scenario: 'Test',
        first_mes: 'Hi!',
        mes_example: 'Hello',
        extensions: {
          expressions: {
            happy: happyData,
            sad: sadData,
          },
        },
      },
    }
    const textData = `chara\0${btoa(JSON.stringify(charaJson))}`
    const pngBlob = new Blob(
      [buildTestPNG(textData) as unknown as BlobPart],
      { type: 'image/png' },
    )
    const file = new File([pngBlob], 'expr.png', { type: 'image/png' })
    const result = await parseCharacterPNG(file)

    expect(result.expressions).toBeDefined()
    expect(Object.keys(result.expressions!)).toEqual(['happy', 'sad'])
    expect(result.expressions!.happy).toBe(happyData)
    expect(result.expressions!.sad).toBe(sadData)

    // Verify expressions data is stripped from the stored card
    expect(result.card.extensions?.expressions).toBeUndefined()
  })
})

describe('extractExpressionsFromCard', () => {
  it('extracts long string values from extensions.expressions', () => {
    const card = {
      name: 'Test',
      description: '',
      personality: '',
      scenario: '',
      first_mes: '',
      mes_example: '',
      system_prompt: '',
      post_history_instructions: '',
      alternate_greetings: [],
      tags: '',
      creator: '',
      character_version: '',
      extensions: {
        expressions: {
          happy: 'x'.repeat(200),
          sad: 'y'.repeat(200),
        },
      },
    }
    const result = extractExpressionsFromCard(card as Parameters<typeof extractExpressionsFromCard>[0])
    expect(result).toBeDefined()
    expect(result!.happy).toBe('x'.repeat(200))
    expect(result!.sad).toBe('y'.repeat(200))
    // Card should no longer have expressions in extensions
    expect(card.extensions.expressions).toBeUndefined()
  })

  it('ignores short strings (not base64 image data)', () => {
    const card = {
      name: 'Test',
      description: '',
      personality: '',
      scenario: '',
      first_mes: '',
      mes_example: '',
      system_prompt: '',
      post_history_instructions: '',
      alternate_greetings: [],
      tags: '',
      creator: '',
      character_version: '',
      extensions: {
        expressions: {
          happy: 'short',
        },
      },
    }
    const result = extractExpressionsFromCard(card as Parameters<typeof extractExpressionsFromCard>[0])
    expect(result).toBeUndefined()
    // Short values should NOT be stripped from the card
    expect(card.extensions.expressions).toBeDefined()
  })

  it('returns undefined when no extensions.expressions', () => {
    const card = {
      name: 'Test',
      description: '',
      personality: '',
      scenario: '',
      first_mes: '',
      mes_example: '',
      system_prompt: '',
      post_history_instructions: '',
      alternate_greetings: [],
      tags: '',
      creator: '',
      character_version: '',
      extensions: {},
    }
    const result = extractExpressionsFromCard(card as Parameters<typeof extractExpressionsFromCard>[0])
    expect(result).toBeUndefined()
  })
})

// Helpers to build a minimal PNG for testing
function crc32(data: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i]
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function u32(n: number): Uint8Array {
  return new Uint8Array([
    (n >> 24) & 0xff,
    (n >> 16) & 0xff,
    (n >> 8) & 0xff,
    n & 0xff,
  ])
}

function concat(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((a, b) => a + b.length, 0)
  const result = new Uint8Array(total)
  let offset = 0
  for (const arr of arrays) {
    result.set(arr, offset)
    offset += arr.length
  }
  return result
}

function buildTestPNG(textData: string): Uint8Array {
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

  // IHDR: 1x1 RGB
  const ihdrData = new Uint8Array([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0])
  const ihdrType = new TextEncoder().encode('IHDR')
  const ihdr = concat(
    u32(13),
    ihdrType,
    ihdrData,
    u32(crc32(concat(ihdrType, ihdrData))),
  )

  // tEXt chunk with the character data
  const textBytes = new TextEncoder().encode(textData)
  const textType = new TextEncoder().encode('tEXt')
  const textChunk = concat(
    u32(textBytes.length),
    textType,
    textBytes,
    u32(crc32(concat(textType, textBytes))),
  )

  // IEND
  const iendType = new TextEncoder().encode('IEND')
  const iend = concat(u32(0), iendType, u32(crc32(iendType)))

  return concat(sig, ihdr, textChunk, iend)
}