import { type FC, useState } from 'react'
import {
  Stack, Textarea, TextInput, Select, NumberInput, Slider, Switch, Checkbox,
  Button, Group, Text, Collapse, TagsInput, Divider, ScrollArea,
} from '@mantine/core'
import { IconChevronDown, IconChevronRight } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import type { WorldEntry, WorldEntryPosition, WorldEntryRole } from '@/character/world-book'

interface WorldBookEntryFormProps {
  entry: WorldEntry | null
  onSave: (entry: WorldEntry) => void
  onDelete: (entryId: string) => void
}

const POSITION_OPTIONS: { value: WorldEntryPosition; label: string }[] = [
  { value: 'before_char_defs', label: 'Before Char Defs' },
  { value: 'after_char_defs', label: 'After Char Defs' },
  { value: 'before_examples', label: 'Before Examples' },
  { value: 'after_examples', label: 'After Examples' },
  { value: 'top_an', label: 'Top AN' },
  { value: 'bottom_an', label: 'Bottom AN' },
  { value: 'at_depth', label: 'At Depth' },
  { value: 'outlet', label: 'Outlet' },
]

const ROLE_OPTIONS: { value: WorldEntryRole; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'user', label: 'User' },
  { value: 'assistant', label: 'Assistant' },
]

export const WorldBookEntryForm: FC<WorldBookEntryFormProps> = ({ entry, onSave, onDelete }) => {
  const { t } = useTranslation()
  const [advancedOpen, setAdvancedOpen] = useState(false)

  if (!entry) {
    return (
      <Stack align="center" justify="center" h="100%" py="xl">
        <Text size="sm" c="dimmed">{t('Select an entry to edit')}</Text>
      </Stack>
    )
  }

  const [form, setForm] = useState<WorldEntry>({ ...entry })
  const hasChanges = JSON.stringify(form) !== JSON.stringify(entry)

  const update = <K extends keyof WorldEntry>(key: K, value: WorldEntry[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  return (
    <ScrollArea style={{ flex: 1 }} offsetScrollbars>
      <Stack gap="sm" p="xs">
        {/* Title */}
        <TextInput
          label={t('Title') as string}
          size="xs"
          value={form.title || ''}
          onChange={(e) => update('title', e.currentTarget.value)}
          placeholder={(t('Entry title (optional)') as string)}
        />

        {/* Keywords */}
        <TagsInput
          label={t('Keywords') as string}
          size="xs"
          value={form.keys || []}
          onChange={(val) => update('keys', val)}
          placeholder={(t('Add keyword and press Enter') as string)}
          clearable
        />

        {/* Content */}
        <Textarea
          label={t('Content') as string}
          size="xs"
          minRows={4}
          maxRows={12}
          value={form.content || ''}
          onChange={(e) => update('content', e.currentTarget.value)}
          placeholder={(t('Entry content') as string)}
          autosize
        />

        <Divider />

        {/* Position */}
        <Group grow>
          <Select
            label={t('Position')}
            size="xs"
            data={POSITION_OPTIONS}
            value={form.position}
            onChange={(v) => v && update('position', v as WorldEntryPosition)}
          />
          <NumberInput
            label={t('Depth')}
            size="xs"
            min={0}
            value={form.depth ?? 0}
            onChange={(v) => update('depth', typeof v === 'string' ? Number(v) : v)}
          />
          <Select
            label={t('Role')}
            size="xs"
            data={ROLE_OPTIONS}
            value={form.role}
            onChange={(v) => v && update('role', v as WorldEntryRole)}
          />
        </Group>

        {/* Enable toggle */}
        <Switch
          label={t('Enabled')}
          size="xs"
          checked={form.enabled !== false}
          onChange={(e) => update('enabled', e.currentTarget.checked)}
        />

        <Divider />

        {/* Advanced section */}
        <Button
          variant="subtle"
          size="xs"
          fullWidth
          onClick={() => setAdvancedOpen(!advancedOpen)}
          rightSection={advancedOpen ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}
        >
          {t('Advanced Settings')}
        </Button>

        <Collapse in={advancedOpen}>
          <Stack gap="sm">
            <Text size="xs" fw={600}>{t('Probability & Group')}</Text>
            <Group grow>
              <NumberInput
                label={t('Probability (%)')}
                size="xs"
                min={0}
                max={100}
                value={form.probability ?? 100}
                onChange={(v) => update('probability', typeof v === 'string' ? Number(v) : v)}
              />
              <NumberInput
                label={t('Insertion Order')}
                size="xs"
                min={0}
                value={form.insertion_order ?? 100}
                onChange={(v) => update('insertion_order', typeof v === 'string' ? Number(v) : v)}
              />
            </Group>
            <Group grow>
              <TextInput
                label={t('Group Name')}
                size="xs"
                value={form.group || ''}
                onChange={(e) => update('group', e.currentTarget.value)}
              />
              <NumberInput
                label={t('Group Weight')}
                size="xs"
                min={0}
                value={form.groupWeight ?? 100}
                onChange={(v) => update('groupWeight', typeof v === 'string' ? Number(v) : v)}
              />
            </Group>

            <Switch
              label={t('Constant (always activated)')}
              size="xs"
              checked={form.constant === true}
              onChange={(e) => update('constant', e.currentTarget.checked)}
            />

            <Text size="xs" fw={600}>{t('Sticky / Cooldown / Delay')}</Text>
            <Group grow>
              <NumberInput
                label={t('Sticky')}
                size="xs"
                min={0}
                value={form.sticky ?? 0}
                onChange={(v) => update('sticky', typeof v === 'string' ? Number(v) : v)}
              />
              <NumberInput
                label={t('Cooldown')}
                size="xs"
                min={0}
                value={form.cooldown ?? 0}
                onChange={(v) => update('cooldown', typeof v === 'string' ? Number(v) : v)}
              />
              <NumberInput
                label={t('Delay')}
                size="xs"
                min={0}
                value={form.delay ?? 0}
                onChange={(v) => update('delay', typeof v === 'string' ? Number(v) : v)}
              />
            </Group>

            <Text size="xs" fw={600}>{t('Character Filter')}</Text>
            <Group grow>
              <TextInput
                label={t('Allow Characters') as string}
                size="xs"
                value={form.character_filter || ''}
                onChange={(e) => update('character_filter', e.currentTarget.value)}
                placeholder={(t('Comma-separated names') as string)}
              />
              <TextInput
                label={t('Exclude Characters') as string}
                size="xs"
                value={form.character_exclude_filter || ''}
                onChange={(e) => update('character_exclude_filter', e.currentTarget.value)}
                placeholder={(t('Comma-separated names') as string)}
              />
            </Group>

            <Text size="xs" fw={600}>{t('Matching')}</Text>
            <Group>
              <Checkbox
                label={t('Case Sensitive')}
                size="xs"
                checked={form.caseSensitive === true}
                onChange={(e) => update('caseSensitive', e.currentTarget.checked)}
              />
              <Checkbox
                label={t('Match Whole Words')}
                size="xs"
                checked={form.matchWholeWords !== false}
                onChange={(e) => update('matchWholeWords', e.currentTarget.checked)}
              />
            </Group>

            <Text size="xs" fw={600}>{t('Trigger Types')}</Text>
            <Group>
              {['normal', 'continue', 'impersonate', 'swipe', 'regenerate', 'quiet'].map((type) => (
                <Checkbox
                  key={type}
                  label={t(type.charAt(0).toUpperCase() + type.slice(1))}
                  size="xs"
                  checked={(form.triggerTypes || []).includes(type as any)}
                  onChange={(e) => {
                    const types = form.triggerTypes || []
                    if (e.currentTarget.checked) {
                      update('triggerTypes', [...types, type as any])
                    } else {
                      update('triggerTypes', types.filter((t) => t !== type))
                    }
                  }}
                />
              ))}
            </Group>

            <Text size="xs" fw={600}>{t('Recursion')}</Text>
            <Group grow>
              <NumberInput
                label={t('Recursion Level')}
                size="xs"
                min={1}
                value={form.recursionLevel ?? 1}
                onChange={(v) => update('recursionLevel', typeof v === 'string' ? Number(v) : v)}
              />
            </Group>
            <Group>
              <Checkbox
                label={t('Delay Until Recursion')}
                size="xs"
                checked={form.delay_until_recursion === true}
                onChange={(e) => update('delay_until_recursion', e.currentTarget.checked)}
              />
              <Checkbox
                label={t('Non-Recursable')}
                size="xs"
                checked={form.non_recursable === true}
                onChange={(e) => update('non_recursable', e.currentTarget.checked)}
              />
              <Checkbox
                label={t('Prevent Recursion')}
                size="xs"
                checked={form.prevent_recursion === true}
                onChange={(e) => update('prevent_recursion', e.currentTarget.checked)}
              />
            </Group>

            <Text size="xs" fw={600}>{t('Extra Sources')}</Text>
            <Group>
              {[
                { key: 'characterDescription', label: 'Char Description' },
                { key: 'characterPersonality', label: 'Char Personality' },
                { key: 'scenario', label: 'Scenario' },
                { key: 'personaDescription', label: 'Persona Description' },
                { key: 'characterNote', label: 'Char Note' },
                { key: 'creatorNotes', label: 'Creator Notes' },
              ].map(({ key, label }) => (
                <Checkbox
                  key={key}
                  label={t(label)}
                  size="xs"
                  checked={(form.extraSources as any)?.[key] === true}
                  onChange={(e) => {
                    update('extraSources', {
                      ...(form.extraSources || {}),
                      [key]: e.currentTarget.checked,
                    } as any)
                  }}
                />
              ))}
            </Group>
          </Stack>
        </Collapse>

        <Divider />

        {/* Actions */}
        <Group justify="space-between">
          <Button size="xs" color="red" variant="subtle" onClick={() => onDelete(entry.id)}>
            {t('Delete Entry')}
          </Button>
          <Button size="xs" onClick={() => onSave(form)} disabled={!hasChanges}>
            {t('Save')}
          </Button>
        </Group>
      </Stack>
    </ScrollArea>
  )
}
