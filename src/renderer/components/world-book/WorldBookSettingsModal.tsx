import { type FC } from 'react'
import {
  Modal, Stack, Group, Text, NumberInput, Slider, Switch, Select, Button, Divider, Collapse,
} from '@mantine/core'
import { useTranslation } from 'react-i18next'
import type { WorldBookSettings, InsertionStrategy } from '@/character/world-book'

interface WorldBookSettingsModalProps {
  opened: boolean
  settings: WorldBookSettings
  onSave: (settings: WorldBookSettings) => void
  onClose: () => void
}

const STRATEGY_OPTIONS: { value: InsertionStrategy; label: string }[] = [
  { value: 'sorted_evenly', label: 'Sorted Evenly' },
  { value: 'character_lore_first', label: 'Character Lore First' },
  { value: 'global_lore_first', label: 'Global Lore First' },
]

export const WorldBookSettingsModal: FC<WorldBookSettingsModalProps> = ({
  opened,
  settings,
  onSave,
  onClose,
}) => {
  const { t } = useTranslation()

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t('World Book Settings')}
      size="lg"
    >
      <SettingsForm settings={settings} onSave={onSave} onClose={onClose} />
    </Modal>
  )
}

function SettingsForm({
  settings,
  onSave,
  onClose,
}: {
  settings: WorldBookSettings
  onSave: (settings: WorldBookSettings) => void
  onClose: () => void
}) {
  const { t } = useTranslation()

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget as HTMLFormElement)
    const updated: WorldBookSettings = {
      scanDepth: Number(formData.get('scanDepth') ?? settings.scanDepth),
      includeNames: formData.get('includeNames') === 'on',
      budget: Number(formData.get('budget') ?? settings.budget),
      contextPercent: Number(formData.get('contextPercent') ?? settings.contextPercent),
      minActivations: Number(formData.get('minActivations') ?? settings.minActivations),
      maxDepth: Number(formData.get('maxDepth') ?? settings.maxDepth),
      maxRecursionSteps: Number(formData.get('maxRecursionSteps') ?? settings.maxRecursionSteps),
      caseSensitiveKeys: formData.get('caseSensitiveKeys') === 'on',
      matchWholeWords: formData.get('matchWholeWords') !== 'off',
      insertionStrategy: (formData.get('insertionStrategy') as InsertionStrategy) || settings.insertionStrategy,
      alertOnOverflow: formData.get('alertOnOverflow') === 'on',
      vectorStorageEnabled: formData.get('vectorStorageEnabled') === 'on',
      vectorMaxEntries: Number(formData.get('vectorMaxEntries') ?? settings.vectorMaxEntries),
      vectorQueryMessages: Number(formData.get('vectorQueryMessages') ?? settings.vectorQueryMessages),
    }
    onSave(updated)
  }

  return (
    <form onSubmit={handleSubmit}>
      <Stack gap="sm">
        <Group grow>
          <NumberInput
            label={t('Scan Depth')}
            name="scanDepth"
            size="xs"
            min={1}
            max={100}
            defaultValue={settings.scanDepth}
          />
          <NumberInput
            label={t('Token Budget')}
            name="budget"
            size="xs"
            min={0}
            max={65536}
            defaultValue={settings.budget}
          />
        </Group>

        <Group grow>
          <NumberInput
            label={t('Min Activations')}
            name="minActivations"
            size="xs"
            min={0}
            defaultValue={settings.minActivations}
          />
          <NumberInput
            label={t('Max Depth')}
            name="maxDepth"
            size="xs"
            min={0}
            defaultValue={settings.maxDepth}
          />
          <NumberInput
            label={t('Max Recursion Steps')}
            name="maxRecursionSteps"
            size="xs"
            min={0}
            defaultValue={settings.maxRecursionSteps}
          />
        </Group>

        <Stack gap={2}>
          <Text size="xs">{t('Context Percent')}</Text>
          <Slider
            name="contextPercent"
            min={0}
            max={100}
            defaultValue={settings.contextPercent}
            marks={[
              { value: 0, label: '0%' },
              { value: 50, label: '50%' },
              { value: 100, label: '100%' },
            ]}
          />
        </Stack>

        <Divider />

        <Group>
          <Switch
            label={t('Include Names')}
            name="includeNames"
            size="xs"
            defaultChecked={settings.includeNames}
          />
          <Switch
            label={t('Case Sensitive Keys')}
            name="caseSensitiveKeys"
            size="xs"
            defaultChecked={settings.caseSensitiveKeys}
          />
        </Group>

        <Group>
          <Switch
            label={t('Match Whole Words')}
            name="matchWholeWords"
            size="xs"
            defaultChecked={settings.matchWholeWords}
          />
          <Switch
            label={t('Alert on Overflow')}
            name="alertOnOverflow"
            size="xs"
            defaultChecked={settings.alertOnOverflow}
          />
        </Group>

        <Select
          label={t('Insertion Strategy')}
          name="insertionStrategy"
          size="xs"
          data={STRATEGY_OPTIONS}
          defaultValue={settings.insertionStrategy}
        />

        <Divider />

        <Text size="xs" fw={600}>{t('Vector Settings (Experimental)')}</Text>
        <Switch
          label={t('Enable Vector Storage')}
          name="vectorStorageEnabled"
          size="xs"
          defaultChecked={settings.vectorStorageEnabled}
        />
        <Group grow>
          <NumberInput
            label={t('Max Vector Entries')}
            name="vectorMaxEntries"
            size="xs"
            min={1}
            defaultValue={settings.vectorMaxEntries}
          />
          <NumberInput
            label={t('Query Messages')}
            name="vectorQueryMessages"
            size="xs"
            min={1}
            defaultValue={settings.vectorQueryMessages}
          />
        </Group>

        <Divider />

        <Group justify="flex-end">
          <Button variant="default" size="xs" onClick={onClose}>{t('Cancel')}</Button>
          <Button size="xs" type="submit">{t('Save')}</Button>
        </Group>
      </Stack>
    </form>
  )
}
