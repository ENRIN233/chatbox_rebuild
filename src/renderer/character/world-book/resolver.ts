import type { WorldEntry, WorldBookSettings, ActivatedEntry, InsertionStrategy } from './types'

export interface WorldBookSource {
  type: 'chat' | 'persona' | 'character' | 'global'
  entries: WorldEntry[]
}

/**
 * Resolve activated entries from multiple world book sources,
 * applying the insertion strategy to determine ordering.
 *
 * Three strategies (matching SillyTavern):
 *   sorted_evenly        — merge all sources, sort by insertion_order ASC
 *   character_lore_first — character entries first (by order), then global entries
 *   global_lore_first    — global entries first (by order), then character entries
 *
 * chat and persona lorebooks are always first in the combined list
 * (before character/global, regardless of strategy).
 */
export function resolveWorldBookSources(
  sources: WorldBookSource[],
  activated: ActivatedEntry[],
  settings: WorldBookSettings,
): ActivatedEntry[] {
  const strategy: InsertionStrategy = settings.insertionStrategy || 'sorted_evenly'

  // Separate by source type
  const chatEntries = activated.filter((a) =>
    sources.some((s) => s.type === 'chat' && s.entries.some((e) => e.id === a.entry.id)),
  )
  const personaEntries = activated.filter((a) =>
    sources.some((s) => s.type === 'persona' && s.entries.some((e) => e.id === a.entry.id)),
  )
  const charEntries = activated.filter((a) =>
    sources.some((s) => s.type === 'character' && s.entries.some((e) => e.id === a.entry.id)),
  )
  const globalEntries = activated.filter((a) =>
    sources.some((s) => s.type === 'global' && s.entries.some((e) => e.id === a.entry.id)),
  )

  // Chat and persona always come first
  const head = [...chatEntries, ...personaEntries].sort((a, b) => a.order - b.order)

  // Character and global entries depend on strategy
  let tail: ActivatedEntry[]
  switch (strategy) {
    case 'character_lore_first':
      tail = [
        ...charEntries.sort((a, b) => a.order - b.order),
        ...globalEntries.sort((a, b) => a.order - b.order),
      ]
      break
    case 'global_lore_first':
      tail = [
        ...globalEntries.sort((a, b) => a.order - b.order),
        ...charEntries.sort((a, b) => a.order - b.order),
      ]
      break
    case 'sorted_evenly':
    default:
      tail = [...charEntries, ...globalEntries].sort((a, b) => a.order - b.order)
      break
  }

  return [...head, ...tail]
}