import { type FC } from 'react'
import { Button } from '@mantine/core'

interface ScriptButtonProps {
  name: string
  scriptName: string
  onClick: () => void
  loading?: boolean
}

export const ScriptButton: FC<ScriptButtonProps> = ({ name, scriptName, onClick, loading }) => {
  return (
    <Button
      size="xs"
      variant="light"
      title={`${scriptName}: ${name}`}
      loading={loading}
      onClick={onClick}
    >
      {name}
    </Button>
  )
}
