/**
 * Replace {{user}} and {{char}} macros in character card text.
 * Uses case-insensitive, whitespace-tolerant regex for robustness.
 *
 * Covers: {{user}}, {{ user }}, {{User}}, {{USER}}, {{  user  }}
 */
export function replaceMacros(
  text: string,
  charName: string,
  userName: string,
): string {
  return text
    .replace(/{{\s*user\s*}}/gi, userName)
    .replace(/{{\s*char\s*}}/gi, charName)
}
