import type { Message } from '@shared/types'

export interface CacheOptions {
  cachingDepth: number
  provider: string
}

/**
 * Add cache breakpoints to messages based on the model provider.
 * MUST be called AFTER all context assembly (character context, world info, presets).
 * Returns new array with cache markers applied; does not mutate input.
 */
export function addCacheBreakpoints(
  messages: Message[],
  options: CacheOptions,
): Message[] {
  if (messages.length === 0) return messages

  const provider = options.provider?.toLowerCase() || ''

  if (provider.includes('anthropic') || provider.includes('bedrock')) {
    return addAnthropicBreakpoints(messages, options)
  }
  // OpenAI uses automatic caching — return unmodified.
  // Gemini uses separate CachedContent API — Phase 2.

  return messages
}

/**
 * Anthropic/Bedrock: explicit cache_control breakpoints.
 * Places up to 3 breakpoints:
 *   1. Last consecutive system message (system prompt + character def + world info)
 *   2. Nth message from end (controlled by cachingDepth)
 *   3. Last message (for next-turn extension)
 * Maximum 4 breakpoints per Anthropic spec.
 */
export function addAnthropicBreakpoints(
  messages: Message[],
  options: CacheOptions,
): Message[] {
  const depth = Math.min(options.cachingDepth, Math.max(0, messages.length - 1))

  // Find the last consecutive system message
  let lastSystemIdx = -1
  for (let i = 0; i < messages.length; i++) {
    if (messages[i].role === 'system') lastSystemIdx = i
    else break
  }

  // Depth breakpoint — Nth message from end, but must be AFTER system block
  const depthIdx = Math.max(
    lastSystemIdx + 1,
    Math.min(messages.length - 1, messages.length - 1 - depth),
  )

  // Last message
  const lastIdx = messages.length - 1

  // Collect unique, valid, in-order indices
  const indices: number[] = []
  if (lastSystemIdx >= 0) indices.push(lastSystemIdx)
  if (depthIdx > lastSystemIdx && depthIdx < lastIdx) indices.push(depthIdx)
  if (lastIdx > (indices[indices.length - 1] ?? -1)) indices.push(lastIdx)

  // Apply cache_control to selected messages
  return messages.map((msg, idx) => {
    if (!indices.includes(idx)) return msg
    return {
      ...msg,
      providerOptions: {
        ...(msg as any).providerOptions,
        anthropic: {
          ...((msg as any).providerOptions?.anthropic || {}),
          cacheControl: { type: 'ephemeral' as const },
        },
      },
    }
  }) as Message[]
}
