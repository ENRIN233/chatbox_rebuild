export function replaceMacros(
  text: string,
  charName: string,
  userName: string,
): string {
  return text
    .replace(/{{\s*user\s*}}/gi, userName)
    .replace(/{{\s*char\s*}}/gi, charName)
}
