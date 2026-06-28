import { describe, expect, it } from 'vitest'

import { splitChatUI } from './splitChatUI'

describe('splitChatUI', () => {
  it('returns single text segment when there are no chat-ui blocks', () => {
    const result = splitChatUI('Hello, this is plain text without any chat-ui divs.')
    expect(result).toHaveLength(1)
    expect(result[0]).toEqual({ type: 'text', content: 'Hello, this is plain text without any chat-ui divs.' })
  })

  it('returns 3 segments for text with one chat-ui block in the middle', () => {
    const text = 'before<div id="chat-ui-abc">content</div>after'
    const result = splitChatUI(text)
    expect(result).toHaveLength(3)
    expect(result[0]).toEqual({ type: 'text', content: 'before' })
    expect(result[1]).toEqual({ type: 'chat-ui', content: '<div id="chat-ui-abc">content</div>' })
    expect(result[2]).toEqual({ type: 'text', content: 'after' })
  })

  it('returns 5 alternating segments for two chat-ui blocks', () => {
    const text = 'a<div id="chat-ui-1">first</div>b<div id="chat-ui-2">second</div>c'
    const result = splitChatUI(text)
    expect(result).toHaveLength(5)
    expect(result[0]).toEqual({ type: 'text', content: 'a' })
    expect(result[1]).toEqual({ type: 'chat-ui', content: '<div id="chat-ui-1">first</div>' })
    expect(result[2]).toEqual({ type: 'text', content: 'b' })
    expect(result[3]).toEqual({ type: 'chat-ui', content: '<div id="chat-ui-2">second</div>' })
    expect(result[4]).toEqual({ type: 'text', content: 'c' })
  })

  it('handles chat-ui at the start of text', () => {
    const text = '<div id="chat-ui-start">hello</div>after'
    const result = splitChatUI(text)
    expect(result).toHaveLength(2)
    expect(result[0]).toEqual({ type: 'chat-ui', content: '<div id="chat-ui-start">hello</div>' })
    expect(result[1]).toEqual({ type: 'text', content: 'after' })
  })

  it('handles chat-ui at the end of text', () => {
    const text = 'before<div id="chat-ui-end">world</div>'
    const result = splitChatUI(text)
    expect(result).toHaveLength(2)
    expect(result[0]).toEqual({ type: 'text', content: 'before' })
    expect(result[1]).toEqual({ type: 'chat-ui', content: '<div id="chat-ui-end">world</div>' })
  })

  it('returns single chat-ui segment when text is only a chat-ui block', () => {
    const text = '<div id="chat-ui-only">just this</div>'
    const result = splitChatUI(text)
    expect(result).toHaveLength(1)
    expect(result[0]).toEqual({ type: 'chat-ui', content: '<div id="chat-ui-only">just this</div>' })
  })

  it('returns single text segment with empty content for empty string', () => {
    const result = splitChatUI('')
    expect(result).toHaveLength(1)
    expect(result[0]).toEqual({ type: 'text', content: '' })
  })

  it('treats incomplete chat-ui tags as plain text', () => {
    const text = 'some text <div id="chat-ui-xxx"> without closing tag'
    const result = splitChatUI(text)
    expect(result).toHaveLength(1)
    expect(result[0]).toEqual({ type: 'text', content: text })
  })

  it('treats chat-ui-like div without matching id prefix as plain text', () => {
    const text = '<div id="not-chat-ui">hello</div>'
    const result = splitChatUI(text)
    expect(result).toHaveLength(1)
    expect(result[0]).toEqual({ type: 'text', content: text })
  })

  it('handles chat-ui blocks with extra attributes', () => {
    const text = 'before<div id="chat-ui-xyz" class="some-class" style="color:red">content</div>after'
    const result = splitChatUI(text)
    expect(result).toHaveLength(3)
    expect(result[0]).toEqual({ type: 'text', content: 'before' })
    expect(result[1]).toEqual({ type: 'chat-ui', content: '<div id="chat-ui-xyz" class="some-class" style="color:red">content</div>' })
    expect(result[2]).toEqual({ type: 'text', content: 'after' })
  })

  it('handles multiline content inside chat-ui blocks', () => {
    const text = 'start<div id="chat-ui-ml">line1\nline2\nline3</div>end'
    const result = splitChatUI(text)
    expect(result).toHaveLength(3)
    expect(result[1]).toEqual({ type: 'chat-ui', content: '<div id="chat-ui-ml">line1\nline2\nline3</div>' })
  })

  it('handles chat-ui blocks with nested non-div HTML inside', () => {
    const text = '<div id="chat-ui-nested"><span>nested</span><b>bold</b></div>'
    const result = splitChatUI(text)
    expect(result).toHaveLength(1)
    expect(result[0]).toEqual({ type: 'chat-ui', content: text })
  })

  it('stops at first closing div for nested divs (regex limitation)', () => {
    // The regex is non-greedy, so nested <div> tags cause early termination
    const text = '<div id="chat-ui-nested"><div>inner</div></div>'
    const result = splitChatUI(text)
    // First match ends at the inner </div>, leaving the outer </div> as text
    expect(result).toHaveLength(2)
    expect(result[0].type).toBe('chat-ui')
    expect(result[0].content).toBe('<div id="chat-ui-nested"><div>inner</div>')
    expect(result[1]).toEqual({ type: 'text', content: '</div>' })
  })
})