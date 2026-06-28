import DOMPurify from 'dompurify'
import type { Config } from 'dompurify'
import { memo, useEffect, useMemo, useRef } from 'react'
import './ChatUIPanel.css'

const PURIFY_CONFIG: Config = {
  ALLOWED_TAGS: [
    'div', 'details', 'summary', 'pre', 'h1', 'h2',
    'span', 'p', 'br', 'strong', 'em', 'ul', 'li',
    'label', 'input',
  ],
  ALLOWED_ATTR: ['id', 'class', 'data-toggle', 'data-default', 'type', 'checked'],
}

interface ChatUIPanelProps {
  html: string
  toggleStates: Record<string, boolean>
  onToggle: (toggleId: string, value: boolean) => void
}

function ChatUIPanel({ html, toggleStates, onToggle }: ChatUIPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  const sanitizedHtml = useMemo(() => {
    return DOMPurify.sanitize(html, PURIFY_CONFIG)
  }, [html])

  const handleToggleRef = useRef(onToggle)
  handleToggleRef.current = onToggle
  const toggleStatesRef = useRef(toggleStates)
  toggleStatesRef.current = toggleStates

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const checkboxes = container.querySelectorAll<HTMLInputElement>('input[data-toggle]')

    const handlers: Array<() => void> = []

    checkboxes.forEach((checkbox) => {
      const toggleId = checkbox.getAttribute('data-toggle')
      if (!toggleId) return

      const defaultStr = checkbox.getAttribute('data-default') || 'off'
      const defaultValue = defaultStr === 'on'
      checkbox.checked = toggleStatesRef.current[toggleId] ?? defaultValue

      const handler = (e: Event) => {
        const target = e.target as HTMLInputElement
        handleToggleRef.current(toggleId, target.checked)
      }
      checkbox.addEventListener('change', handler)
      handlers.push(() => checkbox.removeEventListener('change', handler))
    })

    return () => {
      handlers.forEach((cleanup) => cleanup())
    }
  }, [sanitizedHtml])

  return <div ref={containerRef} className="chat-ui-panel" dangerouslySetInnerHTML={{ __html: sanitizedHtml }} />
}

export default memo(ChatUIPanel)
