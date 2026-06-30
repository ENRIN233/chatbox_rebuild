import type { WorldEntry, WorldBookSettings, ActivatedEntry } from './types'
import { DEFAULT_WORLD_BOOK_SETTINGS } from './types'

/** Context passed to the matcher for activation evaluation */
export interface MatchContext {
  /** Concatenated recent messages (name-prefixed if settings.includeNames is true) */
  messages: string
  /** Character name for name prefixing */
  charName: string
  /** Additional text sources (character desc, personality, scenario, persona, etc.) */
  extraSources: string[]
  /** Current generation type */
  generationType: string
}

/**
 * Match world info entries against the current context.
 * Implements 8 phases of the 11-phase SillyTavern activation algorithm:
 *
 * Phase 1: Filter - skip disabled entries, trigger-type mismatch
 * Phase 2: Constant - constant entries always match
 * Phase 3: Keyword - match primary keys against scan buffer
 * Phase 4: Selective logic - apply secondary key filter (AND_ANY / AND_ALL / NOT_ANY / NOT_ALL)
 * Phase 5: Probability - roll against entry.probability / 100
 * Phase 6: Inclusion group - same group => only one winner (by group scoring or random weight)
 * Phase 7: Budget - sort by insertion_order, stop when budget reached
 * Phase 8: Recursion - activated entry content can trigger other entries (up to maxRecursionSteps)
 *
 * @param entries - All world book entries
 * @param ctx - Current match context
 * @param settings - World book settings (defaults used for missing fields)
 * @returns Activated entries ready for injection
 */
export function matchWorldEntries(
  entries: WorldEntry[],
  ctx: MatchContext,
  settings: WorldBookSettings = DEFAULT_WORLD_BOOK_SETTINGS,
): ActivatedEntry[] {
  const scanDepth = settings.scanDepth ?? 10
  const budget = settings.budget ?? 2048
  const maxRecursion = settings.maxRecursionSteps ?? 0

  // Phase 1: Build scan buffer
  const scanLines = ctx.messages.split('\n').slice(-scanDepth)
  const scanBuffer = [...scanLines, ...ctx.extraSources].join('\n')

  // Phase 2-6: First-pass matching (non-recursive)
  const firstPass = matchPass(entries, scanBuffer, ctx, settings)

  // Phase 7: Budget enforcement
  let activated = enforceBudget(firstPass, budget)

  // Phase 8: Recursive scanning
  // Only runs when maxRecursion > 0; 0 means no recursion
  for (let step = 0; step < maxRecursion; step++) {
    // Collect content from all currently activated entries as a new scan buffer
    const recursiveBuffer = activated.map((a) => a.entry.content).join('\n')
    if (!recursiveBuffer.trim()) break

    // Find entries triggerable by the recursive buffer
    const remaining = entries.filter((e) => {
      if (e.enabled === false) return false
      if (e.non_recursable) return false
      if (e.constant) return false // constants don't need recursion triggers
      const alreadyActivated = activated.some((a) => a.entry.id === e.id)
      if (alreadyActivated) return false
      // delay_until_recursion: only match if we're in a recursion step (>0)
      if (e.delay_until_recursion && step === 0) return false
      return true
    })

    if (remaining.length === 0) break

    const recursivePass = matchPass(remaining, recursiveBuffer, ctx, settings)
    if (recursivePass.length === 0) break

    // Prevent further recursion if any entry stops the chain
    const stops = recursivePass.filter((a) => a.entry.prevent_recursion)
    activated = enforceBudget([...activated, ...recursivePass], budget)

    if (stops.length > 0) break
  }

  return activated
}

function matchPass(
  entries: WorldEntry[],
  scanBuffer: string,
  ctx: MatchContext,
  settings: WorldBookSettings,
): ActivatedEntry[] {
  const results: Array<{ entry: WorldEntry; matches: number }> = []

  for (const entry of entries) {
    if (entry.enabled === false) continue

    // Constant entries always match
    if (entry.constant) {
      results.push({ entry, matches: 1 })
      continue
    }

    // Trigger type filter
    const triggerTypes = entry.triggerTypes || []
    if (triggerTypes.length && !(triggerTypes as string[]).includes(ctx.generationType)) {
      continue
    }

    // Primary key matching
    const entryKeys = entry.keys || []
    const primaryMatches = countKeyMatches(
      entryKeys,
      scanBuffer,
      entry.caseSensitive ?? settings.caseSensitiveKeys ?? false,
      entry.matchWholeWords ?? settings.matchWholeWords ?? true,
    )
    if (primaryMatches === 0) continue

    // Selective logic check (secondary keys)
    const secondaryKeys = entry.secondary_keys || []
    if (secondaryKeys.length > 0) {
      const secondaryMatches = countKeyMatches(
        secondaryKeys,
        scanBuffer,
        entry.caseSensitive ?? settings.caseSensitiveKeys ?? false,
        entry.matchWholeWords ?? settings.matchWholeWords ?? true,
      )

      const logic = entry.selective_logic || 'AND_ANY'
      if (logic === 'AND_ALL' && secondaryMatches < secondaryKeys.length) continue
      if (logic === 'NOT_ANY' && secondaryMatches > 0) continue
      if (logic === 'NOT_ALL' && secondaryMatches === secondaryKeys.length) continue
      // AND_ANY: already passed (primary matched + at least one secondary)
      if (logic === 'AND_ANY' && secondaryMatches === 0) continue
    }

    // Probability gate
    const prob = entry.probability ?? 100
    if (prob < 100 && Math.random() * 100 > prob) continue

    // Character filter
    const charFilter = entry.character_filter || ''
    if (charFilter) {
      const names = charFilter.split(',').map((s) => s.trim().toLowerCase())
      if (names.length > 0 && !names.includes(ctx.charName.toLowerCase())) continue
    }
    const excludeFilter = entry.character_exclude_filter || ''
    if (excludeFilter) {
      const excludeNames = excludeFilter.split(',').map((s) => s.trim().toLowerCase())
      if (excludeNames.includes(ctx.charName.toLowerCase())) continue
    }

    results.push({ entry, matches: primaryMatches })
  }

  // Inclusion group resolution
  const resolved = resolveInclusionGroups(results, settings)

  return resolved.map((r) => ({
    entry: r.entry,
    position: r.entry.position,
    order: r.entry.insertion_order,
  }))
}

function countKeyMatches(keys: string[], text: string, caseSensitive: boolean, wholeWord: boolean): number {
  if (keys.length === 0) return 0
  let count = 0

  for (const key of keys) {
    if (!key) continue

    // Check if key is a regex literal: /pattern/flags
    if (key.startsWith('/')) {
      const lastSlash = key.lastIndexOf('/')
      if (lastSlash > 0) {
        const pattern = key.slice(1, lastSlash)
        const keyFlags = key.slice(lastSlash + 1)
        // Apply case sensitivity override: if not caseSensitive, ensure 'i' flag is present
        const flags = caseSensitive ? keyFlags : (keyFlags.includes('i') ? keyFlags : keyFlags + 'i')
        try {
          const matches = text.match(new RegExp(pattern, flags))
          if (matches) count += matches.length
        } catch {
          // Invalid regex, skip
        }
        continue
      }
    }

    // Regular literal key matching
    const escaped = escapeRegex(key)
    const pattern = wholeWord ? '\\b' + escaped + '\\b' : escaped
    const flags = caseSensitive ? 'g' : 'gi'
    const matches = text.match(new RegExp(pattern, flags))
    if (matches) count += matches.length
  }
  return count
}

function resolveInclusionGroups(
  results: Array<{ entry: WorldEntry; matches: number }>,
  _settings: WorldBookSettings,
): Array<{ entry: WorldEntry; matches: number }> {
  const groups = new Map<string, Array<{ entry: WorldEntry; matches: number }>>()
  const ungrouped: Array<{ entry: WorldEntry; matches: number }> = []

  for (const r of results) {
    const group = r.entry.group || ''
    if (group) {
      if (!groups.has(group)) groups.set(group, [])
      groups.get(group)!.push(r)
    } else {
      ungrouped.push(r)
    }
  }

  const resolved: Array<{ entry: WorldEntry; matches: number }> = []

  for (const [, groupEntries] of groups) {
    if (groupEntries.length <= 1) {
      resolved.push(...groupEntries)
      continue
    }

    // Check if any entry has useGroupScoring
    const hasScoring = groupEntries.some((e) => e.entry.useGroupScoring)
    if (hasScoring) {
      // Pick entry with highest key-match count
      const best = groupEntries.reduce((a, b) => (a.matches >= b.matches ? a : b))
      resolved.push(best)
    } else {
      // Weighted random selection
      const totalWeight = groupEntries.reduce((sum, e) => sum + (e.entry.groupWeight ?? 100), 0)
      let roll = Math.random() * totalWeight
      for (const e of groupEntries) {
        roll -= e.entry.groupWeight ?? 100
        if (roll <= 0) {
          resolved.push(e)
          break
        }
      }
    }
  }

  resolved.push(...ungrouped)
  return resolved
}

function enforceBudget(entries: ActivatedEntry[], budget: number): ActivatedEntry[] {
  // Sort: constants first, then by insertion_order ascending
  const sorted = [...entries].sort((a, b) => {
    if (a.entry.constant && !b.entry.constant) return -1
    if (!a.entry.constant && b.entry.constant) return 1
    return (a.entry.insertion_order ?? 100) - (b.entry.insertion_order ?? 100)
  })

  // Token estimation: ~4 chars per token
  let tokensUsed = 0
  const result: ActivatedEntry[] = []
  for (const ae of sorted) {
    const tokens = Math.ceil((ae.entry.content?.length || 0) / 4)
    if (tokensUsed + tokens > budget && result.length > 0) break
    tokensUsed += tokens
    result.push(ae)
  }
  return result
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}