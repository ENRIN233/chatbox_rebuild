/**
 * Utilities for cleaning and displaying character card greetings.
 *
 * Some SillyTavern cards embed GAL (visual novel) markup in greetings:
 * <Gal></Gal>, <status>, <CG>, <scene>, <pussy>, <vaginal>, <uterus>,
 * live-stream chat blocks, and marquee tags.
 *
 * These markers are useful model context but clutter the display.
 * We strip them for UI display while keeping raw content for the model.
 */

/**
 * Strip GAL-specific markup from greeting text for human-readable display.
 * Does NOT modify the original — raw content is passed to the model separately.
 */
export function cleanGalContent(content: string): string {
  if (!content) return ''
  return content
    .replace(/<Gal><\/Gal>/gi, '')
    .replace(/<status>[\s\S]*?<\/status>/gi, '')
    .replace(/<CG>[\s\S]*?<\/CG>/gi, '')
    .replace(/<scene>[\s\S]*?<\/scene>/gi, '')
    .replace(/<pussy>[\s\S]*?<\/pussy>/gi, '')
    .replace(/<vaginal>[\s\S]*?<\/vaginal>/gi, '')
    .replace(/<uterus>[\s\S]*?<\/uterus>/gi, '')
    .replace(/【直播人数[\s\S]*?<\/marquee>/gi, '')
    .replace(/<marquee[\s\S]*?<\/marquee>/gi, '')
    // Structured XML tags (dream_plot, custom schemas)
    .replace(/<dream_plot>[\s\S]*?<\/dream_plot>/gi, '')
    .replace(/<\/?(?:dream_body|dream_after_format|dream_after_thinking|paragraph|original|analysis|revised)>/gi, '')
    .replace(/<xs:schema[\s\S]*?<\/xs:schema>/gi, '')
    .replace(/^\s*<[^>]+>\s*/gm, '') // stray isolated HTML tags on their own lines
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * Extract a short human-readable title from a greeting's first meaningful line.
 * Used for the greeting picker label when a descriptive title is needed.
 */
export function greetingTitle(content: string, index: number): string {
  const cleaned = cleanGalContent(content)
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim())
  if (lines.length === 0) return `#${index + 1}`
  const firstLine = lines[0].trim()
  // Strip leading/trailing CJK quotation marks
  const stripped = firstLine
    .replace(/^["「『""「『]\s*/, '')
    .replace(/["」』""」『]\s*$/, '')
  return stripped.length > 30 ? stripped.slice(0, 28) + '…' : stripped
}