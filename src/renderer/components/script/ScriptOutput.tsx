import { useRef, useEffect, type FC } from 'react'
import { Box } from '@mantine/core'

interface ScriptOutputProps {
  iframeRef: HTMLIFrameElement | null
  visible?: boolean
}

/**
 * Container for hosting script iframe outputs.
 * The iframe is appended here so its DOM output is visible.
 */
export const ScriptOutput: FC<ScriptOutputProps> = ({ iframeRef, visible = false }) => {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (iframeRef && containerRef.current) {
      containerRef.current.appendChild(iframeRef)
    }
  }, [iframeRef])

  if (!visible) return null

  return (
    <Box
      ref={containerRef}
      style={{
        padding: '8px',
        maxHeight: 300,
        overflow: 'auto',
        fontSize: '13px',
        lineHeight: 1.5,
      }}
    />
  )
}
