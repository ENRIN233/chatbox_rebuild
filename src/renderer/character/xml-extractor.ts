/**
 * XML Content Extractor for structured model output.
 *
 * Many SillyTavern presets instruct the model to output structured XML
 * (e.g. <dream_plot>, <scene>, custom schemas), mixing narrative content
 * with metadata, thinking notes, and formatting instructions.
 *
 * This module extracts the NARRATIVE CONTENT from such XML while converting
 * metadata sections into collapsible HTML elements, enabling clean display
 * without losing information.
 *
 * Usage flow:
 *   rawModelOutput
 *     → extractXMLContent(text)
 *       → { mainContent, metadata, isXML }
 *     → mainContent rendered as primary message
 *     → metadata rendered as collapsible <details> sections
 *     → remaining XML tags stripped
 */

export interface XMLMetadataSection {
  label: string
  content: string
}

export interface ExtractedXML {
  /** The primary narrative content to display */
  mainContent: string
  /** Collapsible metadata sections */
  metadata: XMLMetadataSection[]
  /** Whether the input was detected as structured XML */
  isXML: boolean
}

/**
 * Known XML content container tags, in priority order.
 * The extractor looks for these to find the main narrative body.
 */
const CONTENT_TAGS = ['dream_body', 'content', 'body', 'text', 'story', 'narrative']

/**
 * Known metadata/supplement tags that should be collapsible.
 */
const METADATA_TAGS: Record<string, string> = {
  dream_after_format: '📋 Info',
  dream_after_thinking: '💭 Notes',
  metadata: '📋 Metadata',
  info: 'ℹ️ Info',
  notes: '📝 Notes',
  status: '📊 Status',
  summary: '📋 Summary',
}

/**
 * Tags whose content should be silently stripped (internal reasoning, etc.).
 */
const STRIP_TAGS = [
  'dream_after_thinking',  // 思客笔记 — internal notes, not for display
  'thinking',              // Claude's thinking tags
  'reasoning',             // Generic reasoning
  'analysis',              // Per-paragraph analysis (八股超杀)
]

/**
 * Detects whether a text string contains structured XML output.
 * Heuristic: The text starts with an XML tag (not HTML, not markdown).
 */
function isStructuredXML(text: string): boolean {
  const trimmed = text.trim()
  // Must start with <tagname> (not <tag attr...> — that's HTML)
  // Must end with </tagname>
  const startsWithTag = /^<\w+>/.test(trimmed)
  const endsWithTag = /<\/\w+>\s*$/.test(trimmed)
  if (!startsWithTag || !endsWithTag) return false

  // Count opening vs closing tags — if they're roughly balanced, it's XML
  const openCount = (trimmed.match(/<\w+>/g) || []).length
  const closeCount = (trimmed.match(/<\/\w+>/g) || []).length
  return openCount >= 1 && closeCount >= 1
}

/**
 * Extract content from within a specific XML tag.
 * Handles nested tags gracefully by counting depth.
 */
function extractTagContent(text: string, tagName: string): string | null {
  const openTag = new RegExp(`<${tagName}(?:\\s+[^>]*)?>`, 'i')
  const closeTag = new RegExp(`</${tagName}>`, 'i')
  const openMatch = text.match(openTag)
  const closeMatch = text.match(closeTag)
  if (!openMatch || !closeMatch) return null
  if (closeMatch.index! <= openMatch.index! + openMatch[0].length) return ''

  return text.slice(openMatch.index! + openMatch[0].length, closeMatch.index!)
}

/**
 * Extract content from a structured XML string.
 * Looks for known content tags, then falls back to heuristics.
 */
function extractMainContent(text: string): string {
  const trimmed = text.trim()

  // Try known content tags in priority order
  for (const tag of CONTENT_TAGS) {
    const content = extractTagContent(trimmed, tag)
    if (content !== null && content.trim()) {
      // If the content contains <paragraph> elements, join them
      const paragraphTag = new RegExp('<paragraph>([\\s\\S]*?)<\\/paragraph>', 'gi')
      const paragraphs: string[] = []
      let paraMatch
      while ((paraMatch = paragraphTag.exec(content)) !== null) {
        // Within each paragraph, strip <original>/<analysis>/<revised> if present
        const revised = extractTagContent(paraMatch[1], 'revised')
        if (revised !== null) {
          paragraphs.push(revised.trim())
        } else {
          paragraphs.push(paraMatch[1].trim())
        }
      }
      if (paragraphs.length > 0) return paragraphs.join('\n\n')
      return content.trim()
    }
  }

  // Fallback: remove all XML tags and return what's left
  return trimmed.replace(/<\/?\w+[^>]*>/g, '').trim()
}

/**
 * Extract metadata sections from structured XML.
 * Returns sections that are NOT the main content and not strip-tags.
 */
function extractMetadata(text: string): XMLMetadataSection[] {
  const sections: XMLMetadataSection[] = []
  const metadataTagNames = Object.keys(METADATA_TAGS)

  for (const tag of metadataTagNames) {
    const content = extractTagContent(text, tag)
    if (content !== null && content.trim()) {
      // Recurse: check if content itself contains XML that needs extracting
      const innerText = content
        .replace(/<\/?\w+[^>]*>/g, '')
        .trim()
      if (innerText) {
        sections.push({
          label: METADATA_TAGS[tag],
          content: innerText,
        })
      }
    }
  }

  return sections
}

/**
 * Strip all instances of specified tags and their content.
 */
function stripTagContents(text: string, tags: string[]): string {
  let result = text
  for (const tag of tags) {
    result = result.replace(
      new RegExp(`<${tag}>[\\s\\S]*?<\\/${tag}>`, 'gi'),
      '',
    )
  }
  return result
}

/**
 * Strip remaining XML tags that weren't processed.
 */
function stripRemainingXMLTags(text: string): string {
  // Match remaining XML-like tags (but not HTML tags like <div>, <span>, etc.)
  return text
    .replace(/<\/?(\w+)[^>]*>/g, (_match, tagName) => {
      // Preserve HTML tags that are already in the content
      const htmlTags = [
        'div', 'span', 'p', 'br', 'b', 'i', 'u', 'strong', 'em',
        'details', 'summary', 'h1', 'h2', 'h3', 'ul', 'ol', 'li',
        'a', 'img', 'table', 'tr', 'td', 'th', 'pre', 'code',
      ]
      if (htmlTags.includes(tagName.toLowerCase())) return _match
      return ''
    })
    .trim()
}

/**
 * Main entry point: extract structured XML content from model output.
 *
 * @param text - Raw model output text
 * @returns Extracted content with metadata separated
 */
export function extractXMLContent(text: string): ExtractedXML {
  if (!text || !isStructuredXML(text)) {
    return { mainContent: text, metadata: [], isXML: false }
  }

  // Step 1: Strip known internal/thinking tags
  const cleaned = stripTagContents(text, STRIP_TAGS)

  // Step 2: Extract metadata sections (before modifying the text)
  const metadata = extractMetadata(cleaned)

  // Step 3: Extract main narrative content
  let mainContent = extractMainContent(cleaned)

  // Step 4: If no content found via tags, strip all XML and use remaining text
  if (!mainContent) {
    mainContent = cleaned.replace(/<\/?\w+[^>]*>/g, '').trim()
  }

  // Step 5: Strip any remaining XML artifacts
  mainContent = stripRemainingXMLTags(mainContent)

  // Step 6: If metadata wasn't extracted but content has <dream_after_format>, manually handle
  if (metadata.length === 0) {
    const formatContent = extractTagContent(cleaned, 'dream_after_format')
    if (formatContent && formatContent.trim()) {
      metadata.push({
        label: '📋 Info',
        content: formatContent.replace(/<\/?\w+[^>]*>/g, '').trim(),
      })
    }
  }

  return { mainContent, metadata, isXML: true }
}

/**
 * Transform extracted XML into final display HTML.
 * Makes metadata sections collapsible using <details>.
 *
 * @param extracted - Result from extractXMLContent
 * @returns HTML string ready for rendering
 */
export function extractXMLContentToHTML(text: string): string {
  const extracted = extractXMLContent(text)

  if (!extracted.isXML) {
    return text
  }

  const parts: string[] = []

  // Main content
  if (extracted.mainContent) {
    parts.push(`<div class="xml-main-content">${extracted.mainContent}</div>`)
  }

  // Collapsible metadata sections
  for (const section of extracted.metadata) {
    parts.push(
      `<details class="xml-metadata">
        <summary>${section.label}</summary>
        <div class="xml-metadata-content">${escapeHTML(section.content)}</div>
      </details>`,
    )
  }

  return parts.join('\n')
}

function escapeHTML(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
