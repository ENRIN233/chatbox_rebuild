import type { Message } from '@shared/types'
import type { MacroContext } from './types'
import { getSTVariableStore } from './store'

export async function resolveSTMacros(
  text: string,
  ctx: MacroContext,
): Promise<string> {
  let result = text

  // 1. Strip comments FIRST (before any other processing)
  result = result.replace(/\{\{\s*\/\/\s*[\s\S]*?\}\}/g, '')

  // 2. Global variable mutations (side-effect macros, async operations)
  // Process with manual iteration to handle async callbacks
  result = await asyncReplace(
    result,
    /\{\{\s*setglobalvar\s*::([^:]+?)::([\s\S]*?)\}\}/gi,
    async (_match, key, value) => {
      await getSTVariableStore().setGlobal(key.trim(), value.trim())
      return ''
    },
  )
  result = await asyncReplace(
    result,
    /\{\{\s*addglobalvar\s*::([^:]+?)::([\s\S]*?)\}\}/gi,
    async (_match, key, value) => {
      await getSTVariableStore().appendGlobal(key.trim(), value.trim())
      return ''
    },
  )
  result = await asyncReplace(
    result,
    /\{\{\s*incglobalvar\s*::([^:]+?)\}\}/gi,
    async (_match, key) => String(await getSTVariableStore().incrementGlobal(key.trim())),
  )

  // 3. Global variable reads
  result = result.replace(
    /\{\{\s*getglobalvar\s*::([^:]+?)\}\}/gi,
    (_match, key) => ctx.globalVars[key.trim()] ?? '',
  )

  // 4. Chat variable mutations (synchronous — in-memory store)
  result = result.replace(
    /\{\{\s*setvar\s*::([^:]+?)::([\s\S]*?)\}\}/gi,
    (_match, key, value) => {
      getSTVariableStore().setChat(key.trim(), value.trim())
      return ''
    },
  )
  result = result.replace(
    /\{\{\s*addvar\s*::([^:]+?)::([\s\S]*?)\}\}/gi,
    (_match, key, value) => {
      getSTVariableStore().appendChat(key.trim(), value.trim())
      return ''
    },
  )
  result = result.replace(
    /\{\{\s*incvar\s*::([^:]+?)\}\}/gi,
    (_match, key) => String(getSTVariableStore().incrementChat(key.trim())),
  )

  // 5. Chat variable reads (fallback to global)
  result = result.replace(
    /\{\{\s*getvar\s*::([^:]+?)\}\}/gi,
    (_match, key) =>
      getSTVariableStore().getChat(key.trim()) ?? ctx.globalVars[key.trim()] ?? '',
  )

  // 6. Random / Pick / Roll
  result = result.replace(
    /\{\{\s*(?:random|pick)\s*::([\s\S]*?)\}\}/gi,
    (_match, items) => {
      const parts = items.split('::').map((s) => s.trim()).filter(Boolean)
      return parts.length > 0 ? parts[Math.floor(Math.random() * parts.length)] : ''
    },
  )
  result = result.replace(
    /\{\{\s*roll\s*::(\d+)d(\d+)\}\}/gi,
    (_match, count, sides) => {
      const c = Math.min(parseInt(count, 10) || 1, 100)
      const s = parseInt(sides, 10) || 6
      return Array.from({ length: c }, () => Math.floor(Math.random() * s) + 1).join(', ')
    },
  )

  // 7. Time / Date
  const now = new Date()
  result = result.replace(/\{\{\s*time\s*\}\}/gi, now.toLocaleTimeString())
  result = result.replace(/\{\{\s*datetime\s*\}\}/gi, now.toLocaleString())
  result = result.replace(/\{\{\s*date\s*\}\}/gi, now.toLocaleDateString())

  // 8. {{input}}
  result = result.replace(/\{\{\s*input\s*\}\}/gi, ctx.userInput ?? '')

  // 9. {{chatHistory}}
  result = result.replace(/\{\{\s*chatHistory\s*\}\}/gi, ctx.chatHistory ?? '')

  // 10. Custom macros from window.__customMacros (globalThis fallback for Node.js)
  const globalObj: any =
    (typeof window !== 'undefined' ? window : undefined) ??
    (typeof globalThis !== 'undefined' ? globalThis : undefined)
  const customMacros = globalObj?.__customMacros as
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

  return result
}

export async function resolveSTMacrosInMessages(
  messages: Message[],
  ctx: MacroContext,
): Promise<Message[]> {
  return Promise.all(
    messages.map(async (msg) => {
      if (!msg.contentParts) return msg
      const resolvedParts = await Promise.all(
        msg.contentParts.map(async (part) => {
          if (part.type === 'text' && part.text) {
            return { ...part, text: await resolveSTMacros(part.text, ctx) }
          }
          return part
        }),
      )
      return { ...msg, contentParts: resolvedParts }
    }),
  )
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Like String.prototype.replace with a global regex, but supports an async
 * replacement function. All matches are processed sequentially in order.
 */
async function asyncReplace(
  str: string,
  regex: RegExp,
  replacer: (match: string, ...args: string[]) => Promise<string>,
): Promise<string> {
  // Reset regex state
  regex.lastIndex = 0
  const results: string[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(str)) !== null) {
    // Add text before this match
    results.push(str.slice(lastIndex, match.index))
    // Process this match
    const replacement = await replacer(match[0], ...match.slice(1))
    results.push(replacement)
    lastIndex = regex.lastIndex
  }

  // Add remaining text
  results.push(str.slice(lastIndex))

  return results.join('')
}
