export interface TextSegment {
  type: 'text' | 'chat-ui'
  content: string
}

/**
 * Splits message text into alternating text / chat-ui segments.
 *
 * chat-ui blocks are identified by <div id="chat-ui-...">...</div>.
 * If no chat-ui block is found, returns a single text segment.
 * Incomplete/unmatched blocks are treated as plain text.
 */
export function splitChatUI(text: string): TextSegment[] {
  const segments: TextSegment[] = []
  // Match <div id="chat-ui-..." ...> ... </div> (non-greedy, multiline)
  const regex = /<div\s+id="chat-ui-[^"]*"[^>]*>[\s\S]*?<\/div>/gi
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(text)) !== null) {
    // Text before this chat-ui block
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: text.slice(lastIndex, match.index) })
    }
    // The chat-ui block itself
    segments.push({ type: 'chat-ui', content: match[0] })
    lastIndex = match.index + match[0].length
  }
  // Remaining text after last chat-ui block
  if (lastIndex < text.length) {
    segments.push({ type: 'text', content: text.slice(lastIndex) })
  }

  return segments.length > 0 ? segments : [{ type: 'text', content: text }]
}