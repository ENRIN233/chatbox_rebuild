import { getCharacterStore } from '../store'
// Note: world-book and preset imports are for future command implementations

export type SlashResult = string | { error: string }

/**
 * Execute a slash command from a script.
 *
 * Supports:
 *   /echo [text]               -- return text (debug)
 *   /sysname [name]            -- set system/assistant name
 *   /trigger [event]           -- fire a synthetic event
 *
 * Unknown commands return an error string (not throw) for script-safe handling.
 */
export async function executeSlashCommand(
  command: string,
  context: { characterId?: string; characterName?: string; sessionId?: string },
): Promise<SlashResult> {
  const trimmed = command.trim().replace(/^\//, '')
  const parts = trimmed.split(/\s+/)
  const cmd = parts[0]?.toLowerCase()
  const args = parts.slice(1)

  switch (cmd) {
    case 'echo': {
      return args.join(' ') || ''
    }

    case 'sysname': {
      if (!context.characterId) return { error: 'No character selected' }
      const store = getCharacterStore()
      const char = await store.get(context.characterId)
      if (!char) return { error: 'Character not found' }
      await store.update(context.characterId, { name: args[0] || char.name })
      return `Character name set to "${args[0] || char.name}"`
    }

    case 'trigger': {
      const eventName = args[0]
      if (!eventName) return { error: 'Usage: /trigger <eventName>' }
      document.dispatchEvent(new CustomEvent('script:event', {
        detail: { event: eventName, args: args.slice(1) },
      }))
      return `Event "${eventName}" triggered`
    }

    default:
      return { error: `Unknown slash command: /${cmd}` }
  }
}
