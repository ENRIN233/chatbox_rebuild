import { useState, useEffect, useCallback } from 'react'
import { Group, Loader, Text, Stack } from '@mantine/core'
import { getScriptStore, getScriptButtons, executeScriptByButton } from '@/character'
import { ScriptButton } from './ScriptButton'
import { ScriptOutput } from './ScriptOutput'

interface ScriptPanelProps {
  containerId?: string
}

export function ScriptPanel({ containerId = 'script-container' }: ScriptPanelProps) {
  const [buttons, setButtons] = useState<Array<{ scriptId: string; scriptName: string; buttons: Array<{ name: string; visible: boolean }> }>>([])
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState<string | null>(null)
  const [outputIframe, setOutputIframe] = useState<HTMLIFrameElement | null>(null)

  const loadButtons = useCallback(async () => {
    setLoading(true)
    try {
      const store = getScriptStore()
      const trees = await store.list('global')
      const btns = getScriptButtons(trees)
      setButtons(btns)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadButtons()
  }, [loadButtons])

  const handleClick = useCallback(async (buttonName: string) => {
    setRunning(buttonName)
    try {
      const store = getScriptStore()
      const trees = await store.list('global')
      const container = document.getElementById(containerId)
      if (!container) {
        console.warn('[ScriptPanel] Container element not found:', containerId)
        return
      }
      const iframe = executeScriptByButton(buttonName, trees, { container, session: { id: '', messages: [] } })
      if (iframe) {
        setOutputIframe(iframe)
      }
    } finally {
      setRunning(null)
    }
  }, [containerId])

  if (loading) {
    return <Loader size="xs" />
  }

  if (buttons.length === 0) {
    return null
  }

  return (
    <Stack gap="xs">
      <Group gap="xs">
        {buttons.map((sb) =>
          sb.buttons.map((b) => (
            <ScriptButton
              key={`${sb.scriptId}-${b.name}`}
              name={b.name}
              scriptName={sb.scriptName}
              onClick={() => handleClick(b.name)}
              loading={running === b.name}
            />
          )),
        )}
      </Group>
      <ScriptOutput iframeRef={outputIframe} visible={!!outputIframe} />
    </Stack>
  )
}
