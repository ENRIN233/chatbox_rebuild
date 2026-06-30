import { type FC, useState } from 'react'
import { Image } from '@mantine/core'

interface ExpressionAvatarProps {
  expressionName: string | null
  expressionUrl: string | null
  characterName: string
  size?: number
}

export const ExpressionAvatar: FC<ExpressionAvatarProps> = ({
  expressionName,
  expressionUrl,
  characterName,
  size = 120,
}) => {
  const [failed, setFailed] = useState(false)

  if (!expressionName || !expressionUrl || failed) return null

  return (
    <Image
      src={expressionUrl}
      alt={`${characterName} - ${expressionName}`}
      w={size}
      h={size}
      fit="contain"
      className="expression-avatar"
      style={{
        borderRadius: '8px',
        transition: 'opacity 0.3s ease',
        flexShrink: 0,
      }}
      onError={() => setFailed(true)}
    />
  )
}
