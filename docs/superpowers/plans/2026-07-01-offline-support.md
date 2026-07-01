# Offline Support Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement.

**Goal:** Add practical offline support to Chatbox — detect network status, show offline indicator, prevent failed sends, queue pending messages, and ensure local features work without internet.

**Architecture:** Three-layer approach: (1) Network status monitoring layer, (2) UI feedback layer (banner + disabled send), (3) Message queue layer (auto-retry on reconnect).

**Tech Stack:** React hooks, Zustand, electron-store, existing orchestration pipeline

---

## File Map

```
CREATE src/renderer/hooks/useNetworkStatus.ts        — online/offline detection hook
CREATE src/renderer/components/common/OfflineBanner.tsx — sticky offline indicator
CREATE src/renderer/stores/networkStore.ts            — Zustand store for network state
CREATE src/renderer/stores/messageQueueStore.ts        — Pending message queue with retry
CREATE src/renderer/hooks/__tests__/useNetworkStatus.test.ts
CREATE src/renderer/components/common/__tests__/OfflineBanner.test.tsx
CREATE src/renderer/stores/__tests__/messageQueueStore.test.ts
MODIFY src/renderer/components/InputBox/InputBox.tsx   — disable send when offline, show queue status
MODIFY src/renderer/stores/session/orchestration.ts    — detect network errors, queue on failure
MODIFY src/renderer/components/chat/MessageErrTips.tsx  — show offline-specific error message
MODIFY src/renderer/routes/__root.tsx                   — render OfflineBanner globally
```

---

### Task 1: Network Status Hook + Store

**Files:**
- CREATE: `src/renderer/hooks/useNetworkStatus.ts`
- CREATE: `src/renderer/stores/networkStore.ts`
- CREATE: `src/renderer/hooks/__tests__/useNetworkStatus.test.ts`

```typescript
// networkStore.ts
import { create } from 'zustand'

interface NetworkState {
  isOnline: boolean
  lastOnlineAt: number | null
  lastOfflineAt: number | null
  setOnline: () => void
  setOffline: () => void
}

export const useNetworkStore = create<NetworkState>((set) => ({
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  lastOnlineAt: null,
  lastOfflineAt: null,
  setOnline: () => set({ isOnline: true, lastOnlineAt: Date.now() }),
  setOffline: () => set({ isOnline: false, lastOfflineAt: Date.now() }),
}))
```

```typescript
// useNetworkStatus.ts
import { useEffect } from 'react'
import { useNetworkStore } from '@/stores/networkStore'

export function useNetworkStatus(): { isOnline: boolean } {
  const { isOnline, setOnline, setOffline } = useNetworkStore()

  useEffect(() => {
    const handleOnline = () => setOnline()
    const handleOffline = () => setOffline()

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    // Initialize from navigator.onLine
    if (navigator.onLine) setOnline()
    else setOffline()

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [setOnline, setOffline])

  return { isOnline }
}
```

**Tests:**
- `useNetworkStore` initializes with `navigator.onLine`
- `setOnline` / `setOffline` update the store correctly
- Hook dispatches `online`/`offline` events

---

### Task 2: Offline Banner

**Files:**
- CREATE: `src/renderer/components/common/OfflineBanner.tsx`
- CREATE: `src/renderer/components/common/__tests__/OfflineBanner.test.tsx`

```tsx
// OfflineBanner.tsx
import { Alert, Text, Group } from '@mantine/core'
import { IconWifiOff } from '@tabler/icons-react'
import { useNetworkStore } from '@/stores/networkStore'

export function OfflineBanner() {
  const isOnline = useNetworkStore((s) => s.isOnline)

  if (isOnline) return null

  return (
    <Alert
      variant="filled"
      color="yellow"
      radius={0}
      py="xs"
      style={{ position: 'sticky', top: 0, zIndex: 1000 }}
    >
      <Group justify="center" gap="xs">
        <IconWifiOff size={16} />
        <Text size="sm" fw={500}>
          You are offline. Messages cannot be sent until connection is restored.
          Your existing conversations are still viewable.
        </Text>
      </Group>
    </Alert>
  )
}
```

---

### Task 3: Message Queue Store

**Files:**
- CREATE: `src/renderer/stores/messageQueueStore.ts`
- CREATE: `src/renderer/stores/__tests__/messageQueueStore.test.ts`

```typescript
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface QueuedMessage {
  id: string
  sessionId: string
  content: string
  createdAt: number
  retryCount: number
  maxRetries: number
  status: 'pending' | 'sending' | 'failed'
}

interface MessageQueueState {
  queue: QueuedMessage[]
  isProcessing: boolean
  enqueue: (sessionId: string, content: string) => string
  dequeue: (id: string) => void
  markFailed: (id: string) => void
  markSending: (id: string) => void
  setProcessing: (processing: boolean) => void
  clearSessionQueue: (sessionId: string) => void
}

export const useMessageQueueStore = create<MessageQueueState>()(
  persist(
    (set, get) => ({
      queue: [],
      isProcessing: false,
      enqueue: (sessionId, content) => {
        const id = `queued-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        set((s) => ({
          queue: [...s.queue, { id, sessionId, content, createdAt: Date.now(), retryCount: 0, maxRetries: 3, status: 'pending' }],
        }))
        return id
      },
      dequeue: (id) => set((s) => ({ queue: s.queue.filter((q) => q.id !== id) })),
      markFailed: (id) => set((s) => ({ queue: s.queue.map((q) => q.id === id ? { ...q, status: 'failed', retryCount: q.retryCount + 1 } : q) })),
      markSending: (id) => set((s) => ({ queue: s.queue.map((q) => q.id === id ? { ...q, status: 'sending' } : q) })),
      setProcessing: (processing) => set({ isProcessing: processing }),
      clearSessionQueue: (sessionId) => set((s) => ({ queue: s.queue.filter((q) => q.sessionId !== sessionId) })),
    }),
    { name: 'message-queue' }
  )
)
```

---

### Task 4: Integrate into InputBox

**Files:**
- MODIFY: `src/renderer/components/InputBox/InputBox.tsx`

Changes:
1. Import `useNetworkStatus` and `useMessageQueueStore`
2. Disable the send button when offline
3. Show a tooltip "You are offline" on the disabled send button
4. Show queue count badge when there are queued messages
5. When online and queue has pending items, process them

```tsx
// In the component body:
const { isOnline } = useNetworkStatus()
const { queue, enqueue } = useMessageQueueStore()

// Replace submit handler to check connectivity:
const handleSubmit = async () => {
  if (!isOnline) {
    enqueue(sessionId!, messageText)
    // Show confirmation toast
    return
  }
  // ... existing submit logic ...
}
```

---

### Task 5: Enhanced Error Handling in Orchestration

**Files:**
- MODIFY: `src/renderer/stores/session/orchestration.ts`

In the catch block of `orchestrateGeneration()`, detect network errors:

```typescript
// Near line 414, in the catch handler:
catch (err: unknown) {
  // Detect network errors
  if (err instanceof TypeError && err.message === 'Failed to fetch') {
    // This is a network error - mark as offline-friendly
    err = new ChatboxAIAPIError(
      'You appear to be offline. The message has been saved and will be sent when the connection is restored.',
      'offline',
    )
  }
  // ... existing error handling ...
}
```

Also add the `offline` error code to the error types.

---

### Task 6: Offline-specific Error UI

**Files:**
- MODIFY: `src/renderer/components/chat/MessageErrTips.tsx`

Add a case for offline errors that shows:
```tsx
{errorCode === 'offline' && (
  <Alert color="yellow" icon={<IconWifiOff size={16} />}>
    <Text size="sm">{msg.error}</Text>
  </Alert>
)}
```

---

### Task 7: Global Offline Banner

**Files:**
- MODIFY: `src/renderer/routes/__root.tsx`

Add `<OfflineBanner />` at the top of the layout, above the main content area.
Read the file to find where existing global UI elements are rendered (like error boundaries, etc.).

---

### Task 8: Auto-Process Queue on Reconnect

Add an effect in InputBox or a dedicated hook that watches `isOnline` transitions and processes the queue:

```typescript
// In InputBox.tsx or a new hook:
const isOnline = useNetworkStore((s) => s.isOnline)
const { queue, dequeue, markSending, markFailed, setProcessing } = useMessageQueueStore()

useEffect(() => {
  if (!isOnline || queue.length === 0 || isProcessing) return

  const processQueue = async () => {
    setProcessing(true)
    for (const item of queue) {
      if (item.status !== 'pending') continue
      markSending(item.id)
      try {
        // Submit the message via existing chat submission
        await submitQueuedMessage(item)
        dequeue(item.id)
      } catch {
        markFailed(item.id)
      }
    }
    setProcessing(false)
  }

  processQueue()
}, [isOnline, queue.length])
```

---

## Summary

| # | Task | Files | Type | Lines |
|---|------|-------|------|-------|
| 1 | Network status hook + store | 3 | CREATE | 60 |
| 2 | Offline banner component | 2 | CREATE | 50 |
| 3 | Message queue store | 2 | CREATE | 70 |
| 4 | InputBox integration | 1 | MODIFY | +20 |
| 5 | Orchestration error handling | 1 | MODIFY | +5 |
| 6 | Offline error UI | 1 | MODIFY | +10 |
| 7 | Global offline banner | 1 | MODIFY | +3 |
| 8 | Auto-process queue | 1 | MODIFY | +25 |
| | **Total** | **12** | | **~240 lines** |
