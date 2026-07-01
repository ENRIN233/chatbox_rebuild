/**
 * @vitest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { GALRenderer } from '../gal-renderer'
import { CharacterCardSchema } from '../types'
import type { CharacterCard } from '../types'

function makeCard(extensions?: Record<string, unknown>): CharacterCard {
  return CharacterCardSchema.parse({
    name: 'Test Character',
    extensions: extensions || {},
  })
}

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  })
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
}

describe('GALRenderer', () => {
  it('renders plain text when no card provided', () => {
    const { container } = renderWithQuery(<GALRenderer content="Hello world" card={null} />)
    expect(container.textContent).toContain('Hello world')
  })

  it('renders plain text when card is undefined', () => {
    const { container } = renderWithQuery(<GALRenderer content="Hello world" />)
    expect(container.textContent).toContain('Hello world')
  })

  it('strips GAL markers when no card provided', () => {
    const { container } = renderWithQuery(
      <GALRenderer content="Text <Gal></Gal> visible" card={null} />,
    )
    expect(container.textContent).toContain('Text')
    expect(container.textContent).toContain('visible')
    expect(container.textContent).not.toContain('<Gal>')
  })

  it('strips status markers when no card provided', () => {
    const { container } = renderWithQuery(
      <GALRenderer content="Text <status>hidden</status> visible" card={null} />,
    )
    expect(container.textContent).toContain('Text')
    expect(container.textContent).toContain('visible')
    expect(container.textContent).not.toContain('<status>')
  })

  it('renders gal-rendered wrapper when card is provided', () => {
    const card = makeCard()
    const { container } = renderWithQuery(
      <GALRenderer content="Some text" card={card} />,
    )
    expect(container.querySelector('.gal-rendered')).toBeTruthy()
  })

  it('should produce status HTML from <status> tag', () => {
    const card = makeCard()
    const { container } = renderWithQuery(
      <GALRenderer content="<status>好感度:85/100</status>" card={card} />,
    )
    const wrapper = container.querySelector('.gal-rendered')
    expect(wrapper).toBeTruthy()
    expect(wrapper?.innerHTML).not.toContain('<status>')
    expect(wrapper?.innerHTML).toContain('gal-status')
  })

  it('should produce scene HTML from <scene> tag', () => {
    const card = makeCard()
    const { container } = renderWithQuery(
      <GALRenderer content="<scene>喫茶店</scene>" card={card} />,
    )
    const wrapper = container.querySelector('.gal-rendered')
    expect(wrapper?.innerHTML).toContain('gal-scene')
    expect(wrapper?.textContent).toContain('喫茶店')
  })

  it('should produce CG HTML from <CG> tag', () => {
    const card = makeCard()
    const { container } = renderWithQuery(
      <GALRenderer content="<CG>afternoon_cafe</CG>" card={card} />,
    )
    const wrapper = container.querySelector('.gal-rendered')
    expect(wrapper?.innerHTML).toContain('data-gal-cg')
    expect(wrapper?.textContent).toContain('afternoon_cafe')
  })

  it('should produce danmaku HTML from <marquee> tag', () => {
    const card = makeCard()
    const { container } = renderWithQuery(
      <GALRenderer content="<marquee>好甜啊这两人</marquee>" card={card} />,
    )
    const wrapper = container.querySelector('.gal-rendered')
    expect(wrapper?.innerHTML).toContain('gal-danmaku')
    expect(wrapper?.innerHTML).toContain('gal-danmaku-scroll')
    expect(wrapper?.textContent).toContain('好甜啊这两人')
  })

  it('handles empty content', () => {
    const card = makeCard()
    const { container } = renderWithQuery(<GALRenderer content="" card={card} />)
    expect(container.querySelector('.gal-rendered')).toBeTruthy()
    expect(container.querySelector('.gal-rendered')?.textContent).toBe('')
  })

  it('handles content without GAL markup', () => {
    const card = makeCard()
    const { container } = renderWithQuery(
      <GALRenderer content="This is plain text without any GAL markers." card={card} />,
    )
    const wrapper = container.querySelector('.gal-rendered')
    expect(wrapper?.textContent).toContain('This is plain text without any GAL markers.')
  })

  it('applies card custom regex_scripts', () => {
    const card = makeCard({
      regex_scripts: [{ findRegex: '秘密', replaceString: '!秘密!', scriptName: 'secret-enhancer' }],
    })
    const { container } = renderWithQuery(
      <GALRenderer content="这是一个秘密信息" card={card} />,
    )
    expect(container.textContent).toContain('!秘密!')
  })

  it('built-in status output survives unrelated card scripts', () => {
    // Card scripts modify text content — a script that adds emphasis to text
    // should NOT break the structural HTML produced by built-in status rules.
    // This test verifies that a card regex targeting plain text (not markup)
    // coexists peacefully with the built-in <status> parser.
    const card = makeCard({
      regex_scripts: [
        { findRegex: '(重要|关键)', replaceString: '★$1★', scriptName: 'emphasize' },
      ],
    })
    const { container } = renderWithQuery(
      <GALRenderer content="<status>好感度:50/100</status>这是一条重要信息" card={card} />,
    )
    // Status bar should render
    expect(container.textContent).toContain('好感度')
    // The unrelated text should be transformed by card script
    expect(container.textContent).toContain('★重要★')
    // Status HTML should exist (not corrupted by card script)
    const wrapper = container.querySelector('.gal-rendered')
    expect(wrapper?.innerHTML).toContain('gal-status')
  })

  it('blocks XSS vectors', () => {
    const card = makeCard()
    const { container } = renderWithQuery(
      <GALRenderer content='<status>test</status><img src=x onerror=alert(1)>' card={card} />,
    )
    const wrapper = container.querySelector('.gal-rendered')
    expect(wrapper?.innerHTML).not.toContain('onerror')
    expect(wrapper?.innerHTML).toContain('gal-status')
  })
})