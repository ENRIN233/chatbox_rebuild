import type { CharacterCard } from './types'

/**
 * A single regex replacement rule, following the SillyTavern regex_scripts format.
 */
export interface RegexScript {
  findRegex: string
  replaceString: string
  disabled?: boolean
}

/**
 * Raw shape from character card extensions.regex_scripts.
 * SillyTavern stores { id, scriptName, findRegex, replaceString, disabled }.
 */
interface RawRegexScript {
  findRegex?: string
  replaceString?: string
  disabled?: boolean
}

/**
 * Status tag content format: "label1:value1/max1|label2:value2/max2|..." or "label1:percentage%|..."
 *
 * Parsed into a JSON-encoded array of { label, value, max, color } objects.
 * Color is inferred from label keywords.
 */
function parseStatusEntries(statusText: string): string {
  const entries = statusText.split('|').map((entry) => entry.trim()).filter(Boolean)
  const parsed = entries.map((entry) => {
    // Try "label:value/max" format
    const colonIdx = entry.indexOf(':')
    if (colonIdx === -1) {
      return { label: entry, value: 0, max: 100, color: 'blue' }
    }
    const label = entry.slice(0, colonIdx).trim()
    const rest = entry.slice(colonIdx + 1).trim()

    let value = 0
    let max = 100
    if (rest.endsWith('%')) {
      value = parseFloat(rest.slice(0, -1)) || 0
    } else if (rest.includes('/')) {
      const parts = rest.split('/')
      value = parseFloat(parts[0]) || 0
      max = parseFloat(parts[1]) || 100
    } else {
      value = parseFloat(rest) || 0
    }

    // Infer color from label keywords
    let color = 'blue'
    const lowerLabel = label.toLowerCase()
    if (/好感|好感度|affection|❤|喜欢|爱/.test(lowerLabel)) {
      color = 'red'
    } else if (/欲求|欲望|desire|💢|lust/.test(lowerLabel)) {
      color = 'orange'
    } else if (/体力|健康|health|🩵|精力|stamina/.test(lowerLabel)) {
      color = 'green'
    }

    return { label, value, max, color }
  })

  return JSON.stringify(parsed)
}

/**
 * Builds the final HTML for a status block from raw status text.
 * Input: "好感度:85/100" or "好感度:85/100|欲求:60%"
 * Output: <div class="gal-status" data-gal-status='...'>...</div>
 */
function buildStatusHTML(statusText: string): string {
  try {
    const parsed = parseStatusEntries(statusText)
    if (parsed === '[]') return ''
    return `<div class="gal-status" data-gal-status='${parsed.replace(/'/g, '&#39;')}'></div>`
  } catch {
    return ''
  }
}

/**
 * Built-in default scripts applied BEFORE card scripts.
 * Each rule transforms a specific GAL XML tag into semantic HTML.
 *
 * Card regex_scripts target original markup patterns (e.g. matching
 * literal "好感度" in text), not our internal HTML class names
 * (gal-status, data-gal-status, gal-scene, gal-cg). So producing
 * final HTML directly from built-in rules is safe — card scripts
 * applied afterward operate on the text portions, not on the
 * structural HTML we generate.
 */
export const BUILTIN_SCRIPTS: RegexScript[] = [
  // <status> → progress bar container (uses replacer function for parsing)
  {
    findRegex: '<status>([\\s\\S]*?)<\\/status>',
    replaceString: '#GAL_STATUS_MARKER#$1#/GAL_STATUS_MARKER#',
  },
  // <scene> → location badge
  {
    findRegex: '<scene>(.*?)<\\/scene>',
    replaceString: '<span class="gal-scene">📍 $1</span>',
  },
  // <CG> → CG reference chip
  {
    findRegex: '<CG>(.*?)<\\/CG>',
    replaceString: '<span class="gal-cg" data-gal-cg="$1">🎴 $1</span>',
  },
  // <marquee> → danmaku container
  {
    findRegex: '<marquee[^>]*>([\\s\\S]*?)<\\/marquee>',
    replaceString: '<div class="gal-danmaku" data-gal-danmaku-paused="false"><div class="gal-danmaku-scroll">$1</div></div>',
  },
  // 【直播人数... style marquee (Chinese live-stream format)
  {
    findRegex: '【直播人数[\\s\\S]*?<\\/marquee>',
    replaceString: '<div class="gal-danmaku" data-gal-danmaku-paused="false"><div class="gal-danmaku-scroll">$&</div></div>',
  },
]

/**
 * Resolves internal markers in the processed text to final HTML.
 * This runs AFTER card scripts have been applied, so card scripts
 * cannot tamper with the HTML we produce.
 */
function resolveInternalMarkers(text: string): string {
  // Resolve #GAL_STATUS_MARKER#content#/GAL_STATUS_MARKER# → status HTML
  const statusRegex = /#GAL_STATUS_MARKER#([\s\S]*?)#\/GAL_STATUS_MARKER#/gs
  return text.replace(statusRegex, (_match, content) => {
    return buildStatusHTML(content)
  })
}

/**
 * Extracts non-disabled regex scripts from a character card.
 */
export function extractRegexScripts(card: CharacterCard): RegexScript[] {
  const extensions = card.extensions || {}
  const rawScripts = (extensions.regex_scripts as RawRegexScript[]) || []
  if (!Array.isArray(rawScripts)) return []

  return rawScripts
    .filter((s): s is RegexScript => {
      if (!s || typeof s.findRegex !== 'string' || !s.findRegex) return false
      if (typeof s.replaceString !== 'string') return false
      if (s.disabled) return false
      return true
    })
    .map((s) => ({
      findRegex: s.findRegex!,
      replaceString: s.replaceString!,
    }))
}

/**
 * Merges built-in default scripts (applied first) with card scripts (applied after).
 */
export function getMergedScripts(card?: CharacterCard): RegexScript[] {
  const builtin = [...BUILTIN_SCRIPTS]
  if (!card) return builtin
  const cardScripts = extractRegexScripts(card)
  return [...builtin, ...cardScripts]
}

/**
 * Applies regex scripts sequentially to the input text.
 *
 * Per-script error handling: invalid regex patterns are caught and
 * logged; execution continues with the remaining rules.
 *
 * After all scripts are applied, internal markers are resolved
 * to final HTML. This two-phase approach prevents card scripts
 * from accidentally mutating built-in HTML output.
 *
 * @param text - Input text containing GAL markup
 * @param scripts - Regex scripts to apply (in order)
 * @returns Processed text with scripts applied and markers resolved
 */
export function applyRegexScripts(
  text: string,
  scripts: RegexScript[],
): string {
  if (!text || !scripts.length) return text || ''

  let result = text

  for (let i = 0; i < scripts.length; i++) {
    const script = scripts[i]
    try {
      const regex = new RegExp(script.findRegex, 'gs')
      result = result.replace(regex, script.replaceString)
    } catch (regexErr) {
      console.warn(
        `[GAL] Script error: "${script.findRegex?.slice(0, 80)}"`,
        regexErr,
      )
    }
  }

  // Phase 2: resolve internal markers to final HTML
  // This runs AFTER all card scripts, preventing tampering
  result = resolveInternalMarkers(result)

  return result
}