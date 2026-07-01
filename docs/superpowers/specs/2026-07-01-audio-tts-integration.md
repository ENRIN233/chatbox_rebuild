# Audio Playback & TTS Integration Design

**Status:** Design Document
**Date:** 2026-07-01
**Priority:** P2

---

## 1. Problem

SillyTavern supports TTS (Text-to-Speech) reading of AI messages using various engines (Silero, ElevenLabs, Edge TTS, etc.), plus audio file playback. Chatbox currently has:

- **No TTS** — no speech synthesis of any kind
- **No audio playback** — audio file types are explicitly rejected in `file-extensions.ts`
- **No voice fields** — character cards have no voice configuration
- **No TTS dependencies** — no TTS libraries or API integrations

Adding basic TTS and audio support would significantly improve the roleplay experience, especially for mobile users who want to listen to messages hands-free.

---

## 2. Goals

### P2a: Basic TTS (Browser Speech Synthesis)

1. Add "Play" button to assistant messages in character sessions
2. Use Web Speech API (`window.speechSynthesis`) for zero-dependency TTS
3. Persist per-character voice preference (voice name, rate, pitch)
4. Show speaking indicator on the message being read
5. Stop/Resume controls

### P2b: Audio File Support (Future)

1. Allow attaching audio files to messages (remove rejection)
2. Audio player component in message bubbles for attached audio
3. Basic playback controls (play, pause, seek, volume)

---

## 3. Architecture

### P2a: TTS System

```
User clicks "Play" on assistant message
  → TTSButton component
    → check speechSynthesis support
    → get character voice settings from voice-store
    → clean GAL markup from text (cleanGalContent)
    → window.speechSynthesis.speak(utterance)
    → update TTS state (isPlaying, currentMessageId)
    → on end: auto-advance to next message (optional)
```

### Storage

```typescript
// src/renderer/character/voice-store.ts

export interface CharacterVoiceConfig {
  voiceName: string | null        // Web Speech API voice name (null = default)
  rate: number                    // 0.1 - 10.0, default 1.0
  pitch: number                   // 0 - 2, default 1.0
  volume: number                  // 0 - 1, default 1.0
  autoRead: boolean               // Auto-read new messages
  language: string | null         // BCP 47 tag, null = auto
}

export interface VoiceStore {
  getVoiceConfig(characterId: string): Promise<CharacterVoiceConfig | null>
  setVoiceConfig(characterId: string, config: CharacterVoiceConfig): Promise<void>
  getAvailableVoices(): SpeechSynthesisVoice[]  // from Web Speech API
}
```

---

## 4. Component Design

### TTSButton

Add a TTS play button to assistant message bubbles (only when character is active):

```tsx
interface TTSButtonProps {
  text: string
  characterId: string
  messageId: string
}

// Behavior:
// - Click: Start speaking (if not speaking) or Pause (if speaking this message)
// - Click again: Resume or Stop
// - Shows animated waveform icon while speaking
// - Greyed out if browser doesn't support speechSynthesis
```

**Icon states:**
- Default: 🔊 (play)
- Speaking this message: 🔊 with animated bars (pause)
- Another message speaking: disabled icon (stop other first)

### Voice Settings Panel

Add a "Voice" tab to the Character Detail Modal:

```
┌─ Voice Settings ─────────────────────────────────┐
│                                                    │
│  Voice: [Select ▼]  (list of system voices)        │
│         "Microsoft Xiaoxiao - Chinese (Simplified)" │
│                                                    │
│  Rate:  [━━━━━━●━━━━━━━━] 1.0x                     │
│  Pitch: [━━━━━●━━━━━━━━━] 1.0                      │
│  Volume:[━━━━━━━━●━━━━━] 1.0                      │
│                                                    │
│  Language: [Auto ▼]                                │
│                                                    │
│  Auto-read new messages: [ ]                       │
│                                                    │
│  [Test] "Hello! How are you today?"                │
│         🔊 [Stop]                                  │
│                                                    │
└────────────────────────────────────────────────────┘
```

---

## 5. TTS Engine

```typescript
// src/renderer/hooks/useTTS.ts
import { useCallback, useEffect, useRef, useState } from 'react'

interface TTSState {
  isSupported: boolean
  isPlaying: boolean
  currentMessageId: string | null
  isPaused: boolean
}

export function useTTS() {
  const [state, setState] = useState<TTSState>({
    isSupported: typeof window !== 'undefined' && 'speechSynthesis' in window,
    isPlaying: false,
    currentMessageId: null,
    isPaused: false,
  })
  
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null)

  const speak = useCallback((text: string, messageId: string, config: CharacterVoiceConfig) => {
    if (!state.isSupported) return
    
    // Stop any current speech
    window.speechSynthesis.cancel()
    
    const cleaned = cleanGalContent(text)
    const utterance = new SpeechSynthesisUtterance(cleaned)
    
    // Apply voice config
    if (config.voiceName) {
      const voices = window.speechSynthesis.getVoices()
      const voice = voices.find(v => v.name === config.voiceName)
      if (voice) utterance.voice = voice
    }
    utterance.rate = config.rate ?? 1.0
    utterance.pitch = config.pitch ?? 1.0
    utterance.volume = config.volume ?? 1.0
    if (config.language) utterance.lang = config.language
    
    utterance.onstart = () => setState({ ...state, isPlaying: true, currentMessageId: messageId, isPaused: false })
    utterance.onend = () => setState({ ...state, isPlaying: false, currentMessageId: null, isPaused: false })
    utterance.onerror = () => setState({ ...state, isPlaying: false, currentMessageId: null, isPaused: false })
    
    utteranceRef.current = utterance
    window.speechSynthesis.speak(utterance)
  }, [state])

  const pause = useCallback(() => {
    window.speechSynthesis.pause()
    setState(s => ({ ...s, isPaused: true }))
  }, [])

  const resume = useCallback(() => {
    window.speechSynthesis.resume()
    setState(s => ({ ...s, isPaused: false }))
  }, [])

  const stop = useCallback(() => {
    window.speechSynthesis.cancel()
    setState(s => ({ ...s, isPlaying: false, currentMessageId: null, isPaused: false }))
  }, [])

  // Cleanup on unmount
  useEffect(() => () => window.speechSynthesis.cancel(), [])

  return { ...state, speak, pause, resume, stop }
}
```

---

## 6. Integration Points

### Message.tsx

Add TTS button to assistant messages:

```tsx
// Near existing action buttons, only in character sessions:
{session.characterId && msg.role === 'assistant' && (
  <TTSButton
    text={getMessageText(msg)}
    characterId={session.characterId}
    messageId={msg.id}
  />
)}
```

### Character Detail Modal

Add "Voice" tab:

```tsx
<Tabs.Tab value="voice">Voice</Tabs.Tab>
<Tabs.Panel value="voice">
  <CharacterVoiceSettingsPanel characterId={characterId} />
</Tabs.Panel>
```

---

## 7. Web Speech API Considerations

| Issue | Mitigation |
|-------|-----------|
| Voice list loads async | Use `onvoiceschanged` event, show loading state |
| Chrome requires user gesture | TTSButton click is always user-initiated |
| Some voices cost bandwidth | Show "online" indicator for premium voices |
| speechSynthesis.cancel() needed before new speak | Called in `speak()` before creating new utterance |
| Mobile Chrome kills speech on page change | TTS stops naturally on navigation (acceptable) |
| Chinese text with English mixed | Auto-detect language per sentence (future) |

---

## 8. File List

| File | Action | Purpose |
|------|--------|---------|
| `src/renderer/character/voice-store.ts` | CREATE | Voice config persistence |
| `src/renderer/character/voice-store.test.ts` | CREATE | Store tests |
| `src/renderer/hooks/useTTS.ts` | CREATE | TTS hook with Web Speech API |
| `src/renderer/hooks/__tests__/useTTS.test.ts` | CREATE | Hook tests |
| `src/renderer/components/chat/TTSButton.tsx` | CREATE | Play/pause/stop button |
| `src/renderer/components/chat/__tests__/TTSButton.test.tsx` | CREATE | Component tests |
| `src/renderer/components/character/CharacterVoiceSettings.tsx` | CREATE | Voice config panel |
| `src/renderer/components/character/__tests__/CharacterVoiceSettings.test.tsx` | CREATE | Component tests |
| `src/renderer/components/chat/Message.tsx` | MODIFY | Add TTSButton |
| `src/renderer/routes/characters/-components/CharacterDetailModal.tsx` | MODIFY | Add Voice tab |
| `src/renderer/character/index.ts` | MODIFY | Export voice store |
| `src/shared/file-extensions.ts` | MODIFY | (Future) Allow audio files |

**Total: ~12 files, ~350 lines**

---

## 9. States

| Component | Loading | Empty/Unsupported | Error | Normal |
|-----------|---------|------------------|-------|--------|
| TTSButton | — | Hidden (no speechSynthesis) | Toast on speak failure | Play/Pause icon |
| CharacterVoiceSettings | "Loading voices..." | "No voices available" | Retry button | Voice list + sliders |
| VoiceStore | Default config | — | — | Persisted config |

---

## 10. Mobile Considerations

- **iOS Safari**: Supports `speechSynthesis` with limited voices (requires iOS 7+)
- **Android Chrome**: Supports `speechSynthesis` with system TTS voices
- **Capacitor WebView**: Inherits platform Web Speech API support
- **Electron**: Uses Chrome's built-in TTS (includes Google voices on Windows/macOS)

---

## 11. Future Extensions (P3+)

- **ElevenLabs integration**: API-based high-quality TTS (requires API key)
- **Edge TTS**: Free high-quality TTS via Microsoft Edge's API
- **SSML support**: Enhanced speech control (pauses, emphasis, pronunciation)
- **Per-message voice selection**: Different voices for different characters in group chat
- **Audio message playback**: Attach and play audio files in chat
- **Background playback**: Continue TTS when app is minimized (Electron only)
