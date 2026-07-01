import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface QueuedMessage {
  id: string
  sessionId: string
  content: string
  createdAt: number
  retryCount: number
  maxRetries: number
  status: 'pending' | 'sending' | 'failed'
}

export interface MessageQueueState {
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
    (set) => ({
      queue: [],
      isProcessing: false,
      enqueue: (sessionId: string, content: string) => {
        const id = `queued-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        set((s) => ({
          queue: [
            ...s.queue,
            {
              id,
              sessionId,
              content,
              createdAt: Date.now(),
              retryCount: 0,
              maxRetries: 3,
              status: 'pending' as const,
            },
          ],
        }))
        return id
      },
      dequeue: (id) =>
        set((s) => ({ queue: s.queue.filter((q) => q.id !== id) })),
      markFailed: (id) =>
        set((s) => ({
          queue: s.queue.map((q) =>
            q.id === id
              ? { ...q, status: 'failed' as const, retryCount: q.retryCount + 1 }
              : q
          ),
        })),
      markSending: (id) =>
        set((s) => ({
          queue: s.queue.map((q) =>
            q.id === id ? { ...q, status: 'sending' as const } : q
          ),
        })),
      setProcessing: (processing) => set({ isProcessing: processing }),
      clearSessionQueue: (sessionId) =>
        set((s) => ({
          queue: s.queue.filter((q) => q.sessionId !== sessionId),
        })),
    }),
    { name: 'message-queue', partialize: (s) => ({ queue: s.queue }) }
  )
)
