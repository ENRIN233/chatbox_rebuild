/**
 * Replace {{user}} and {{char}} macros in character card text.
 * Also resolves custom macros registered via registerMacroLike.
 * Uses case-insensitive, whitespace-tolerant regex for robustness.
 *
 * Covers: {{user}}, {{ user }}, {{User}}, {{USER}}, {{  user  }}
 * Custom macros: {{macroName}} → value (from window.__customMacros)
 */
export function replaceMacros(
  text: string,
  charName: string,
  userName: string,
): string {
  let result = text
    .replace(/{{\s*user\s*}}/gi, userName)
    .replace(/{{\s*char\s*}}/gi, charName)

  // Resolve custom macros registered via registerMacroLike
  if (typeof window !== 'undefined') {
    const customMacros = (window as any).__customMacros as
      | Record<string, string>
      | undefined
    if (customMacros) {
      for (const [name, value] of Object.entries(customMacros)) {
        result = result.replace(
          new RegExp(`{{\\s*${escapeRegex(name)}\\s*}}`, 'gi'),
          value,
        )
      }
    }
  }

  return result
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
