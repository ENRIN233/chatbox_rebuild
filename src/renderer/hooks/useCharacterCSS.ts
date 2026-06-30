import { useEffect } from 'react'
import {
  injectCharacterCSS,
  removeCharacterCSS,
} from '@/character/css/css-injector'

export function useCharacterCSS(
  characterId: string | null | undefined,
  css: string | null | undefined,
): void {
  useEffect(() => {
    if (!characterId) return

    if (!css) {
      removeCharacterCSS(characterId)
      return
    }

    injectCharacterCSS(characterId, css)
    return () => {
      removeCharacterCSS(characterId)
    }
  }, [characterId, css])
}
