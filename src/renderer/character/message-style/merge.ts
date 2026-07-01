import type { CharacterMessageStyle } from './types'

export function mergeCharacterCSS(
  characterId: string,
  cardCSS: string | null | undefined,
  overrides: CharacterMessageStyle | null,
): string {
  const rules: string[] = []
  if (cardCSS) rules.push(cardCSS)

  const props: string[] = []
  if (overrides?.bubbleColor) props.push(`--chatbox-bubble-bg: ${overrides.bubbleColor}`)
  if (overrides?.textColor) props.push(`--chatbox-bubble-text: ${overrides.textColor}`)
  if (overrides?.accentColor) props.push(`--chatbox-bubble-accent: ${overrides.accentColor}`)
  if (overrides?.fontFamily) props.push(`--chatbox-bubble-font: ${overrides.fontFamily}`)
  if (overrides?.fontSize) props.push(`--chatbox-bubble-font-size: ${overrides.fontSize}px`)
  if (overrides?.bubbleRadius) props.push(`--chatbox-bubble-radius: ${overrides.bubbleRadius}px`)
  if (overrides?.avatarPosition) {
    const display = overrides.avatarPosition === 'hidden' ? 'none' : undefined
    if (display) props.push(`--chatbox-avatar-display: ${display}`)
  }

  if (props.length > 0) {
    const escapedId = typeof CSS !== 'undefined' && CSS.escape
      ? CSS.escape(characterId)
      : characterId
    rules.push(`[data-character-id="${escapedId}"] .assistant-msg { ${props.join('; ')} }`)
  }
  if (overrides?.customCSS) rules.push(overrides.customCSS)

  return rules.join('\n')
}
