import DOMPurify from 'dompurify'
import { useQuery } from '@tanstack/react-query'
import { type FC, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CharacterCard } from './types'
import { getCharacterStore } from './store'
import { applyRegexScripts, getMergedScripts } from './regex-scripts'
import { extractXMLContentToHTML } from './xml-extractor'
import { cleanGalContent } from './greeting-utils'
import './gal.css'

/**
 * Strips <expression>word</expression> tags from visible text.
 * These tags are consumed by ExpressionAvatar and should not render as text.
 */
function stripExpressionTags(text: string): string {
  return text.replace(/<expression>\w+<\/expression>/g, '').trim()
}

/**
 * Fetches a character card by ID. Uses TanStack Query for caching.
 * Returns null when characterId is null/undefined or the card is not found.
 */
export function useCharacterCard(characterId: string | null) {
  return useQuery({
    queryKey: ['character', characterId],
    queryFn: () => {
      if (!characterId) return null
      return getCharacterStore().get(characterId)
    },
    enabled: !!characterId,
    staleTime: 5 * 60 * 1000, // 5 min — character cards rarely change
  })
}

export interface GALRendererProps {
  /** Raw AI text that may contain GAL markup */
  content: string
  /** Character card (optional — when missing, falls back to plain text cleaning) */
  card?: CharacterCard | null
}

/**
 * Renders GAL (visual novel) markup in AI messages.
 *
 * Pipeline: content + card → getMergedScripts → applyRegexScripts → DOMPurify → HTML
 *
 * Interactive elements use event delegation on the container div.
 * CG expand/collapse and danmaku pause/play are managed via local React state.
 */
export const GALRenderer: FC<GALRendererProps> = memo(({ content, card }) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const [expandedCGs, setExpandedCGs] = useState<Set<string>>(new Set())

  // Pipeline: scripts → apply → xml-extract → sanitize (always computed via useMemo at top level)
  const sanitizedHTML = useMemo(() => {
    if (!card) return ''
    const scripts = getMergedScripts(card)
    const textAfterScripts = stripExpressionTags(applyRegexScripts(content, scripts))
    // Phase: Structured XML extraction (dream_plot, custom schemas, etc.)
    // Converts <dream_body> to display content, metadata to collapsible <details>
    const textAfterXML = extractXMLContentToHTML(textAfterScripts)
    // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitized by DOMPurify before rendering
    return DOMPurify.sanitize(textAfterXML, { ALLOW_DATA_ATTR: true })
  }, [content, card])

  // Event delegation for interactive elements (CG click, danmaku pause)
  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement

      // CG chip click → toggle expanded state
      const cgEl = target.closest('[data-gal-cg]') as HTMLElement | null
      if (cgEl) {
        const cgName = cgEl.getAttribute('data-gal-cg')
        if (cgName) {
          setExpandedCGs((prev) => {
            const next = new Set(prev)
            if (next.has(cgName)) {
              next.delete(cgName)
              cgEl.classList.remove('gal-cg-expanded')
            } else {
              next.add(cgName)
              cgEl.classList.add('gal-cg-expanded')
            }
            return next
          })
        }
        return
      }

      // Danmaku click → toggle pause
      const danmakuEl = target.closest('[data-gal-danmaku-paused]') as HTMLElement | null
      if (danmakuEl) {
        const isPaused = danmakuEl.getAttribute('data-gal-danmaku-paused') === 'true'
        if (isPaused) {
          danmakuEl.setAttribute('data-gal-danmaku-paused', 'false')
          danmakuEl.classList.remove('paused')
        } else {
          danmakuEl.setAttribute('data-gal-danmaku-paused', 'true')
          danmakuEl.classList.add('paused')
        }
      }
    },
    [],
  )

  // Apply expanded CG classes after render and when expandedCGs changes
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const cgElements = container.querySelectorAll('[data-gal-cg]')
    cgElements.forEach((el) => {
      const cgName = el.getAttribute('data-gal-cg')
      if (cgName && expandedCGs.has(cgName)) {
        el.classList.add('gal-cg-expanded')
      } else {
        el.classList.remove('gal-cg-expanded')
      }
    })
  }, [sanitizedHTML, expandedCGs])

  // Build status bar HTML from data attributes (progress bar DOM injection)
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const statusEls = container.querySelectorAll('.gal-status:not([data-rendered])')
    statusEls.forEach((statusEl) => {
      try {
        const dataAttr = statusEl.getAttribute('data-gal-status')
        if (!dataAttr) return

        const entries = JSON.parse(dataAttr) as Array<{
          label: string
          value: number
          max: number
          color: string
        }>
        if (!Array.isArray(entries) || entries.length === 0) return

        // Build progress bars DOM
        const fragment = document.createDocumentFragment()
        for (const entry of entries) {
          const pct = Math.max(0, Math.min(100, (entry.value / (entry.max || 100)) * 100))
          const bar = document.createElement('div')
          bar.className = 'gal-status-bar'

          const lbl = document.createElement('span')
          lbl.className = 'gal-status-bar-label'
          lbl.textContent = entry.label

          const track = document.createElement('div')
          track.className = 'gal-status-bar-track'

          const fill = document.createElement('div')
          fill.className = `gal-status-bar-fill gal-status-bar-fill--${entry.color}`
          fill.style.width = `${pct}%`

          const val = document.createElement('span')
          val.className = 'gal-status-bar-value'
          val.textContent = `${entry.value}/${entry.max}`

          track.appendChild(fill)
          bar.appendChild(lbl)
          bar.appendChild(track)
          bar.appendChild(val)
          fragment.appendChild(bar)
        }

        // Clear the status div and fill with progress bars
        statusEl.innerHTML = ''
        statusEl.appendChild(fragment)
        statusEl.setAttribute('data-rendered', 'true')
      } catch {
        // If JSON parsing fails, leave the status element as-is
      }
    })
  }, [sanitizedHTML])

  // Fallback: no card → cleanGalContent plain text
  if (!card) {
    return <>{cleanGalContent(content)}</>
  }

  return (
    <div
      ref={containerRef}
      className="gal-rendered"
      onClick={handleClick}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitized by DOMPurify before rendering
      dangerouslySetInnerHTML={{ __html: sanitizedHTML }}
    />
  )
})

GALRenderer.displayName = 'GALRenderer'