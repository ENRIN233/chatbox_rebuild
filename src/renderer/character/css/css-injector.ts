const UNSAFE_PATTERNS = [
  /@import\s+/gi,
  /url\s*\(/gi,
  /position\s*:\s*fixed/gi,
  /position\s*:\s*absolute/gi,
  /javascript\s*:/gi,
  /expression\s*\(/gi,
  /-moz-binding/gi,
  /behavior\s*:/gi,
]

export function sanitizeCSS(css: string): string {
  let safe = css
  for (const pattern of UNSAFE_PATTERNS) {
    safe = safe.replace(pattern, '/* sanitized */')
  }
  return safe.trim()
}

export function injectCharacterCSS(
  characterId: string,
  css: string,
): HTMLStyleElement {
  removeCharacterCSS(characterId)

  const sanitized = sanitizeCSS(css)
  const style = document.createElement('style')
  style.setAttribute('data-character-css', characterId)
  if (sanitized) {
    style.textContent = `/* Character ${characterId} custom CSS */\n${sanitized}`
  }
  document.head.appendChild(style)
  return style
}

export function removeCharacterCSS(characterId: string): void {
  const existing = document.querySelector(
    `style[data-character-css="${characterId}"]`,
  )
  if (existing) existing.remove()
}
