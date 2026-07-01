/** @vitest-environment jsdom */

import { describe, expect, it } from 'vitest'
import { buildSandboxHTML, createScriptSandbox } from '../sandbox'

const testScriptId = 'test-script-1'

describe('buildSandboxHTML', () => {
  it('strips code fences from script content', () => {
    const input = '```js\nconsole.log("hello")\n```'
    const html = buildSandboxHTML(input, testScriptId)

    expect(html).not.toContain('```js')
    expect(html).not.toContain('```')
    expect(html).toContain('console.log("hello")')
  })

  it('handles code without fences', () => {
    const input = 'console.log("hello")'
    const html = buildSandboxHTML(input, testScriptId)

    expect(html).toContain('console.log("hello")')
  })

  it('output contains <script type="module"> element', () => {
    const html = buildSandboxHTML('', testScriptId)

    expect(html).toContain('<script type="module">')
  })

  it('output contains callAPI function', () => {
    const html = buildSandboxHTML('', testScriptId)

    expect(html).toContain('function callAPI(')
  })

  it('output contains window.chatboxAPI object', () => {
    const html = buildSandboxHTML('', testScriptId)

    expect(html).toContain('window.chatboxAPI=')
  })

  it('output contains window.TavernHelper alias', () => {
    const html = buildSandboxHTML('', testScriptId)

    expect(html).toContain('window.TavernHelper=window.chatboxAPI')
  })
})

describe('createScriptSandbox', () => {
  it('creates iframe with sandbox="allow-scripts"', () => {
    const iframe = createScriptSandbox('console.log("test")', testScriptId)

    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts')
  })

  it('sets dataset.scriptId on the iframe', () => {
    const iframe = createScriptSandbox('console.log("test")', testScriptId)

    expect(iframe.dataset.scriptId).toBe(testScriptId)
  })

  it('srcdoc contains the script code', () => {
    const scriptContent = 'console.log("hello from sandbox")'
    const iframe = createScriptSandbox(scriptContent, testScriptId)

    expect(iframe.srcdoc).toContain('console.log("hello from sandbox")')
  })
})