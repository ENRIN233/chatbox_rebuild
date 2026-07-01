import { Button, ColorInput, Group, NumberInput, Select, Stack, Textarea } from '@mantine/core'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CharacterMessageStyle } from '@/character/message-style/types'

export interface CharacterStyleEditorProps {
  characterId: string
  style: CharacterMessageStyle | null
  onSave: (style: CharacterMessageStyle) => void
  onReset: () => void
}

function useLocalStyle(style: CharacterMessageStyle | null) {
  return useMemo(() => ({
    bubbleColor: style?.bubbleColor ?? '',
    textColor: style?.textColor ?? '',
    accentColor: style?.accentColor ?? '',
    fontFamily: style?.fontFamily ?? '',
    fontSize: style?.fontSize ?? null,
    bubbleRadius: style?.bubbleRadius ?? null,
    showAvatar: style?.showAvatar ?? null,
    avatarPosition: style?.avatarPosition ?? null,
    customCSS: style?.customCSS ?? '',
  }), [style])
}

function collectStyle(local: ReturnType<typeof useLocalStyle>): CharacterMessageStyle {
  return {
    bubbleColor: local.bubbleColor || null,
    textColor: local.textColor || null,
    accentColor: local.accentColor || null,
    fontFamily: local.fontFamily || null,
    fontSize: local.fontSize,
    bubbleRadius: local.bubbleRadius,
    showAvatar: local.showAvatar,
    avatarPosition: local.avatarPosition,
    customCSS: local.customCSS || null,
  }
}

export function CharacterStyleEditor({
  characterId,
  style,
  onSave,
  onReset,
}: CharacterStyleEditorProps) {
  const { t } = useTranslation()
  const initial = useLocalStyle(style)
  const [bubbleColor, setBubbleColor] = useState(initial.bubbleColor)
  const [textColor, setTextColor] = useState(initial.textColor)
  const [accentColor, setAccentColor] = useState(initial.accentColor)
  const [fontFamily, setFontFamily] = useState(initial.fontFamily)
  const [fontSize, setFontSize] = useState<number | null>(initial.fontSize)
  const [bubbleRadius, setBubbleRadius] = useState<number | null>(initial.bubbleRadius)
  const [avatarPosition, setAvatarPosition] = useState<string | null>(initial.avatarPosition)
  const [customCSS, setCustomCSS] = useState(initial.customCSS)

  const FONT_FAMILY_OPTIONS = [
    { value: 'system-ui', label: t('System UI') },
    { value: 'serif', label: t('Serif') },
    { value: 'sans-serif', label: t('Sans-serif') },
    { value: 'monospace', label: t('Monospace') },
  ]

  const AVATAR_POSITION_OPTIONS = [
    { value: 'left', label: t('Left') },
    { value: 'right', label: t('Right') },
    { value: 'hidden', label: t('Hidden') },
  ]

  const handleSave = useCallback(() => {
    onSave(collectStyle({
      bubbleColor,
      textColor,
      accentColor,
      fontFamily,
      fontSize,
      bubbleRadius,
      showAvatar: null,
      avatarPosition: avatarPosition as 'left' | 'right' | 'hidden' | null,
      customCSS,
    }))
  }, [bubbleColor, textColor, accentColor, fontFamily, fontSize, bubbleRadius, avatarPosition, customCSS, onSave])

  const handleReset = useCallback(() => {
    setBubbleColor('')
    setTextColor('')
    setAccentColor('')
    setFontFamily('')
    setFontSize(null)
    setBubbleRadius(null)
    setAvatarPosition(null)
    setCustomCSS('')
    onReset()
  }, [onReset])

  return (
    <Stack gap="md">
      <Group grow>
        <ColorInput
          label={t('Bubble Color')}
          value={bubbleColor}
          onChange={setBubbleColor}
          placeholder="#ffffff"
          format="hex"
        />
        <ColorInput
          label={t('Text Color')}
          value={textColor}
          onChange={setTextColor}
          placeholder="#000000"
          format="hex"
        />
        <ColorInput
          label={t('Accent Color')}
          value={accentColor}
          onChange={setAccentColor}
          placeholder="#0066cc"
          format="hex"
        />
      </Group>

      <Group grow>
        <Select
          label={t('Font Family')}
          placeholder={t('System default') ?? undefined}
          data={FONT_FAMILY_OPTIONS}
          value={fontFamily || null}
          onChange={(val) => setFontFamily(val ?? '')}
          clearable
        />
        <NumberInput
          label={t('Font Size (px)')}
          value={fontSize ?? ''}
          onChange={(val) => setFontSize(typeof val === 'number' ? val : null)}
          placeholder={t('Default') ?? undefined}
          min={8}
          max={72}
        />
        <NumberInput
          label={t('Bubble Radius (px)')}
          value={bubbleRadius ?? ''}
          onChange={(val) => setBubbleRadius(typeof val === 'number' ? val : null)}
          placeholder={t('Default') ?? undefined}
          min={0}
          max={50}
        />
      </Group>

      <Select
        label={t('Avatar Position')}
        placeholder={t('Default') ?? undefined}
        data={AVATAR_POSITION_OPTIONS}
        value={avatarPosition}
        onChange={setAvatarPosition}
        clearable
      />

      <Textarea
        label={t('Custom CSS')}
        value={customCSS}
        onChange={(e) => setCustomCSS(e.currentTarget.value)}
        placeholder=".class { property: value; }"
        minRows={3}
        maxRows={8}
        autosize
      />

      <Group justify="flex-end" gap="sm">
        <Button variant="outline" color="gray" onClick={handleReset}>
          {t('Reset')}
        </Button>
        <Button onClick={handleSave}>
          {t('Save Style')}
        </Button>
      </Group>
    </Stack>
  )
}
