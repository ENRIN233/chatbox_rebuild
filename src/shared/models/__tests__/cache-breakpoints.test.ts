import type { Message } from '@shared/types'
import { describe, expect, it } from 'vitest'
import {
  addAnthropicBreakpoints,
  addCacheBreakpoints,
} from '../cache-breakpoints'

function hasCacheControl(msg: Message): boolean {
  return (msg as any).providerOptions?.anthropic?.cacheControl != null
}

function lastSystemMessageIdx(messages: Message[]): number {
  for (let i = 0; i < messages.length; i++) {
    if (messages[i].role !== 'system') return i - 1
  }
  return messages.length - 1
}

function makeMsg(role: 'system' | 'user' | 'assistant', text: string): Message {
  return {
    id: `msg-${role}-${text}`,
    role,
    contentParts: [{ type: 'text' as const, text }],
  } as Message
}

describe('addAnthropicBreakpoints', () => {
  it('adds breakpoint on last system message', () => {
    const messages: Message[] = [
      makeMsg('system', 'you are helpful'),
      makeMsg('user', 'hello'),
    ]
    const result = addAnthropicBreakpoints(messages, { cachingDepth: 4, provider: 'anthropic' })

    // System message should have cache control
    expect(hasCacheControl(result[0])).toBe(true)
    // Last message (user) should also have cache control
    expect(hasCacheControl(result[1])).toBe(true)
  })

  it('adds breakpoint at cachingDepth from end', () => {
    const messages: Message[] = [
      makeMsg('system', 'you are helpful'),
      makeMsg('user', 'first'),
      makeMsg('assistant', 'response1'),
      makeMsg('user', 'second'),
      makeMsg('assistant', 'response2'),
      makeMsg('user', 'third'),
      makeMsg('assistant', 'response3'),
      makeMsg('user', 'fourth'),
    ]
    // depthIdx = max(0+1, min(7, 5)) = 5 (user "third")
    // lastIdx = 7 (user "fourth")
    // indices = [0 (system), 5 (depth), 7 (last)]
    const result = addAnthropicBreakpoints(messages, { cachingDepth: 2, provider: 'anthropic' })

    expect(hasCacheControl(result[0])).toBe(true) // system
    expect(hasCacheControl(result[1])).toBe(false) // user first
    expect(hasCacheControl(result[2])).toBe(false) // assistant response1
    expect(hasCacheControl(result[3])).toBe(false) // user second
    expect(hasCacheControl(result[4])).toBe(false) // assistant response2
    expect(hasCacheControl(result[5])).toBe(true) // user third (depth breakpoint)
    expect(hasCacheControl(result[6])).toBe(false) // assistant response3
    expect(hasCacheControl(result[7])).toBe(true) // user fourth (last)
  })

  it('adds breakpoint on last message', () => {
    const messages: Message[] = [
      makeMsg('system', 'you are helpful'),
      makeMsg('user', 'hello'),
    ]
    const result = addAnthropicBreakpoints(messages, { cachingDepth: 4, provider: 'anthropic' })

    expect(hasCacheControl(result[0])).toBe(true) // system
    expect(hasCacheControl(result[1])).toBe(true) // last message
  })

  it('handles empty messages', () => {
    const result = addAnthropicBreakpoints([], { cachingDepth: 4, provider: 'anthropic' })
    expect(result).toEqual([])
  })

  it('handles messages with no system messages', () => {
    const messages: Message[] = [
      makeMsg('user', 'first'),
      makeMsg('assistant', 'response'),
      makeMsg('user', 'second'),
    ]
    // depthIdx = max(0, min(2, 1)) = 1 (assistant)
    // lastIdx = 2 (user "second")
    // No system, so indices = [1 (depth), 2 (last)]
    const result = addAnthropicBreakpoints(messages, { cachingDepth: 1, provider: 'anthropic' })

    // No system message — depth and last are the only breakpoints
    expect(hasCacheControl(result[0])).toBe(false) // first user
    expect(hasCacheControl(result[1])).toBe(true) // assistant (depth breakpoint)
    expect(hasCacheControl(result[2])).toBe(true) // user "second" (last)
  })

  it('respects cachingDepth = 0 (only system + last)', () => {
    const messages: Message[] = [
      makeMsg('system', 'you are helpful'),
      makeMsg('user', 'first'),
      makeMsg('assistant', 'response'),
      makeMsg('user', 'second'),
    ]
    const result = addAnthropicBreakpoints(messages, { cachingDepth: 0, provider: 'anthropic' })

    expect(hasCacheControl(result[0])).toBe(true) // system
    expect(hasCacheControl(result[1])).toBe(false) // user first
    expect(hasCacheControl(result[2])).toBe(false) // assistant
    expect(hasCacheControl(result[3])).toBe(true) // last message
  })

  it('handles cachingDepth larger than messages length', () => {
    const messages: Message[] = [
      makeMsg('system', 'you are helpful'),
      makeMsg('user', 'first'),
    ]
    const result = addAnthropicBreakpoints(messages, {
      cachingDepth: 100,
      provider: 'anthropic',
    })

    // depth is clamped to max(messages.length - 1)
    // With system + 1 user: depth clamped to 1
    // System = idx 0, depth = idx 1 (messages.length - 1 = 1, but must be > lastSystemIdx which is 0)
    // Actually with 2 messages (system + user), lastSystemIdx=0, messages.length-1=1
    // depth = min(100, max(0, 1)) = 1
    // depthIdx = max(0+1, min(1, 1-1)) = max(1, 0) = 1
    // indices = [0, 1] (depth=1 == lastIdx=1, so depthIdx is not inserted separately)
    expect(hasCacheControl(result[0])).toBe(true) // system
    expect(hasCacheControl(result[1])).toBe(true) // last user
  })

  it('does not mutate original messages', () => {
    const messages: Message[] = [
      makeMsg('system', 'you are helpful'),
      makeMsg('user', 'hello'),
    ]
    const result = addAnthropicBreakpoints(messages, { cachingDepth: 4, provider: 'anthropic' })

    expect(hasCacheControl(messages[0])).toBe(false)
    expect(hasCacheControl(messages[1])).toBe(false)
    expect(hasCacheControl(result[0])).toBe(true)
    expect(result[0]).not.toBe(messages[0])
  })

  it('places depth breakpoint after system block', () => {
    const messages: Message[] = [
      makeMsg('system', 'system1'),
      makeMsg('system', 'system2'),
      makeMsg('user', 'first'),
      makeMsg('assistant', 'response'),
      makeMsg('user', 'second'),
      makeMsg('assistant', 'response2'),
      makeMsg('user', 'third'),
    ]
    // last system at idx 1, depthIdx = max(2, min(6, 4)) = 4 (user 'second')
    // lastIdx = 6 (user 'third'), indices = [1, 4, 6]
    const result = addAnthropicBreakpoints(messages, { cachingDepth: 2, provider: 'anthropic' })

    expect(hasCacheControl(result[0])).toBe(false) // first system — not the last consecutive system
    expect(hasCacheControl(result[1])).toBe(true) // last system
    expect(hasCacheControl(result[2])).toBe(false) // user first
    expect(hasCacheControl(result[3])).toBe(false) // assistant
    expect(hasCacheControl(result[4])).toBe(true) // user second (depth breakpoint)
    expect(hasCacheControl(result[5])).toBe(false) // assistant response2
    expect(hasCacheControl(result[6])).toBe(true) // user third (last)
  })
})

describe('addCacheBreakpoints', () => {
  it('routes to Anthropic for anthropic provider', () => {
    const messages: Message[] = [
      makeMsg('system', 'you are helpful'),
      makeMsg('user', 'hello'),
    ]
    const result = addCacheBreakpoints(messages, { cachingDepth: 4, provider: 'anthropic' })

    expect(hasCacheControl(result[0])).toBe(true)
    expect(hasCacheControl(result[1])).toBe(true)
  })

  it('routes to Anthropic for bedrock provider', () => {
    const messages: Message[] = [
      makeMsg('system', 'you are helpful'),
      makeMsg('user', 'hello'),
    ]
    const result = addCacheBreakpoints(messages, { cachingDepth: 4, provider: 'bedrock' })

    expect(hasCacheControl(result[0])).toBe(true)
    expect(hasCacheControl(result[1])).toBe(true)
  })

  it('routes to Anthropic for anthropic-claude provider', () => {
    const messages: Message[] = [
      makeMsg('system', 'you are helpful'),
      makeMsg('user', 'hello'),
    ]
    const result = addCacheBreakpoints(messages, { cachingDepth: 4, provider: 'anthropic-claude' })

    expect(hasCacheControl(result[0])).toBe(true)
    expect(hasCacheControl(result[1])).toBe(true)
  })

  it('returns unmodified for openai provider', () => {
    const messages: Message[] = [
      makeMsg('system', 'you are helpful'),
      makeMsg('user', 'hello'),
    ]
    const result = addCacheBreakpoints(messages, { cachingDepth: 4, provider: 'openai' })

    expect(hasCacheControl(result[0])).toBe(false)
    expect(hasCacheControl(result[1])).toBe(false)
  })

  it('returns unmodified for deepseek provider', () => {
    const messages: Message[] = [
      makeMsg('system', 'you are helpful'),
      makeMsg('user', 'hello'),
    ]
    const result = addCacheBreakpoints(messages, { cachingDepth: 4, provider: 'deepseek' })

    expect(hasCacheControl(result[0])).toBe(false)
    expect(hasCacheControl(result[1])).toBe(false)
  })

  it('returns unmodified for ollama provider', () => {
    const messages: Message[] = [
      makeMsg('system', 'you are helpful'),
      makeMsg('user', 'hello'),
    ]
    const result = addCacheBreakpoints(messages, { cachingDepth: 4, provider: 'ollama' })

    expect(hasCacheControl(result[0])).toBe(false)
    expect(hasCacheControl(result[1])).toBe(false)
  })

  it('handles empty messages', () => {
    const result = addCacheBreakpoints([], { cachingDepth: 4, provider: 'anthropic' })
    expect(result).toEqual([])
  })

  it('handles empty provider string', () => {
    const messages: Message[] = [
      makeMsg('system', 'you are helpful'),
      makeMsg('user', 'hello'),
    ]
    const result = addCacheBreakpoints(messages, { cachingDepth: 4, provider: '' })
    expect(hasCacheControl(result[0])).toBe(false)
    expect(hasCacheControl(result[1])).toBe(false)
  })
})
