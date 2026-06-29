import type { CharacterCard } from './types'

export const CHARACTER_OVERHEAD_SAFETY_MARGIN = 1024

const TOKENS_PER_CHAR = 0.25

function estimateTokens(text: string): number {
  return Math.ceil(text.length * TOKENS_PER_CHAR)
}

function buildDefText(c: CharacterCard): string {
  const parts: string[] = [`你扮演 ${c.name}。\n`]
  if (c.description) parts.push(`[角色设定]\n${c.description}`)
  if (c.personality) parts.push(`[性格特点]\n${c.personality}`)
  if (c.scenario) parts.push(`[当前场景]\n${c.scenario}`)
  return parts.join('\n\n')
}

export function estimateCharacterOverhead(character: CharacterCard): number {
  let total = 0

  if (character.system_prompt) {
    total += estimateTokens(character.system_prompt)
  }

  total += estimateTokens(buildDefText(character))

  if (character.mes_example) {
    total += estimateTokens(character.mes_example)
  }

  if (character.post_history_instructions) {
    total += estimateTokens(character.post_history_instructions)
  }

  if (character.first_mes) {
    total += estimateTokens(character.first_mes)
  }

  const messageCount = [
    character.system_prompt,
    character.mes_example,
    character.post_history_instructions,
    character.first_mes,
  ].filter(Boolean).length + 1 // +1 for the character definition block
  total += messageCount * 10

  return total
}
