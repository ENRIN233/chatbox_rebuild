import { describe, it, expect } from 'vitest'
import { extractXMLContent, extractXMLContentToHTML } from '../xml-extractor'

describe('extractXMLContent', () => {
  it('returns unchanged for plain text', () => {
    const result = extractXMLContent('Hello world, this is a normal message.')
    expect(result.isXML).toBe(false)
    expect(result.mainContent).toBe('Hello world, this is a normal message.')
    expect(result.metadata).toEqual([])
  })

  it('returns unchanged for markdown text', () => {
    const result = extractXMLContent('# Hello\n\nThis is **markdown**.\n\n- list item')
    expect(result.isXML).toBe(false)
    expect(result.mainContent).toContain('Hello')
  })

  it('returns unchanged for HTML text', () => {
    // HTML has attributes on tags, not pure XML
    const result = extractXMLContent('<div class="msg">Hello</div>')
    expect(result.isXML).toBe(false)
  })

  it('detects dream_plot XML and extracts dream_body', () => {
    const text = `<dream_plot>
<dream_body>
她推开门，月光洒落一地。
</dream_body>
<dream_after_thinking>
这段承接上文的夜景氛围...
</dream_after_thinking>
<dream_after_format>
地点：屋顶 | 时间：深夜
</dream_after_format>
</dream_plot>`
    const result = extractXMLContent(text)
    expect(result.isXML).toBe(true)
    expect(result.mainContent).toContain('她推开门，月光洒落一地。')
    expect(result.mainContent).not.toContain('dream_after_thinking')
    expect(result.metadata.length).toBeGreaterThan(0)
  })

  it('extracts dream_after_format as metadata', () => {
    const text = `<dream_plot>
<dream_body>
正文内容
</dream_body>
<dream_after_format>
地点：屋顶
</dream_after_format>
</dream_plot>`
    const result = extractXMLContent(text)
    const infoSection = result.metadata.find((m) => m.label.includes('Info'))
    expect(infoSection).toBeDefined()
    expect(infoSection!.content).toContain('地点')
  })

  it('strips dream_after_thinking content', () => {
    const text = `<dream_plot>
<dream_body>
正文
</dream_body>
<dream_after_thinking>
内部思考过程
</dream_after_thinking>
</dream_plot>`
    const result = extractXMLContent(text)
    expect(result.mainContent).not.toContain('内部思考')
    // dream_after_thinking is in STRIP_TAGS, so it should be removed entirely
    expect(result.mainContent).toBe('正文')
  })

  it('handles <paragraph> with <revised> sub-elements', () => {
    const text = `<dream_plot>
<dream_body>
<paragraph>
<original>原句有八股问题</original>
<analysis>检测到"不是...而是..."句式</analysis>
<revised>修改后的流畅句子</revised>
</paragraph>
<paragraph>
<original>另一个原句。</original>
<analysis>无问题</analysis>
<revised>另一个修改后的句子。</revised>
</paragraph>
</dream_body>
</dream_plot>`
    const result = extractXMLContent(text)
    expect(result.isXML).toBe(true)
    expect(result.mainContent).toContain('修改后的流畅句子')
    expect(result.mainContent).toContain('另一个修改后的句子')
    expect(result.mainContent).not.toContain('原句有八股问题')
    expect(result.mainContent).not.toContain('检测到')
  })

  it('handles custom XML tags as fallback content', () => {
    const text = `<response>
<text>这是回复内容</text>
<thinking>推理过程</thinking>
<notes>额外备注</notes>
</response>`
    const result = extractXMLContent(text)
    expect(result.isXML).toBe(true)
    expect(result.mainContent).toContain('这是回复内容')
    expect(result.mainContent).not.toContain('推理过程')
  })

  it('returns metadata for known metadata tags', () => {
    const text = `<root>
<content>正文部分</content>
<summary>总结文字</summary>
</root>`
    const result = extractXMLContent(text)
    expect(result.isXML).toBe(true)
    expect(result.mainContent).toContain('正文部分')
    expect(result.metadata.length).toBeGreaterThan(0)
  })

  it('handles empty content gracefully', () => {
    const result = extractXMLContent('')
    expect(result.isXML).toBe(false)
    expect(result.mainContent).toBe('')
    expect(result.metadata).toEqual([])
  })

  it('handles non-XML structured text gracefully', () => {
    const result = extractXMLContent('Some text with <b>HTML</b> tags')
    expect(result.isXML).toBe(false)
    expect(result.mainContent).toContain('HTML')
  })

  it('strips thinking/reasoning tags', () => {
    const text = `<response>
<thinking>I need to consider...</thinking>
<content>Final answer here.</content>
</response>`
    const result = extractXMLContent(text)
    expect(result.mainContent).not.toContain('need to consider')
    expect(result.mainContent).toContain('Final answer')
  })
})

describe('extractXMLContentToHTML', () => {
  it('returns plain text unchanged', () => {
    expect(extractXMLContentToHTML('Hello')).toBe('Hello')
  })

  it('wraps main content in div and metadata in details', () => {
    const text = `<dream_plot>
<dream_body>
正文内容
</dream_body>
<dream_after_format>
地点：屋顶
</dream_after_format>
</dream_plot>`
    const html = extractXMLContentToHTML(text)
    expect(html).toContain('xml-main-content')
    expect(html).toContain('正文内容')
    expect(html).toContain('details')
    expect(html).toContain('summary')
    expect(html).toContain('地点')
  })
})
