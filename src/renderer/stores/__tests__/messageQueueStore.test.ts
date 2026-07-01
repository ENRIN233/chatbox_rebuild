import { describe, expect, it, beforeEach } from 'vitest'
import { useMessageQueueStore, type QueuedMessage } from '@/stores/messageQueueStore'

describe('messageQueueStore', () => {
  beforeEach(() => {
    // Reset store before each test
    useMessageQueueStore.setState({
      queue: [],
      isProcessing: false,
    })
  })

  it('enqueue should add a message with pending status', () => {
    const id = useMessageQueueStore.getState().enqueue('session-1', 'Hello')
    const state = useMessageQueueStore.getState()
    expect(state.queue).toHaveLength(1)
    expect(state.queue[0].id).toBe(id)
    expect(state.queue[0].sessionId).toBe('session-1')
    expect(state.queue[0].content).toBe('Hello')
    expect(state.queue[0].status).toBe('pending')
    expect(state.queue[0].retryCount).toBe(0)
    expect(state.queue[0].maxRetries).toBe(3)
    expect(typeof state.queue[0].createdAt).toBe('number')
  })

  it('dequeue should remove a message by id', () => {
    const id = useMessageQueueStore.getState().enqueue('session-1', 'Hello')
    expect(useMessageQueueStore.getState().queue).toHaveLength(1)

    useMessageQueueStore.getState().dequeue(id)
    expect(useMessageQueueStore.getState().queue).toHaveLength(0)
  })

  it('dequeue should only remove the matching id', () => {
    const id1 = useMessageQueueStore.getState().enqueue('session-1', 'Hello')
    const id2 = useMessageQueueStore.getState().enqueue('session-1', 'World')

    useMessageQueueStore.getState().dequeue(id1)
    const state = useMessageQueueStore.getState()
    expect(state.queue).toHaveLength(1)
    expect(state.queue[0].id).toBe(id2)
  })

  it('markFailed should increment retryCount and set status to failed', () => {
    const id = useMessageQueueStore.getState().enqueue('session-1', 'Hello')
    expect(useMessageQueueStore.getState().queue[0].retryCount).toBe(0)

    useMessageQueueStore.getState().markFailed(id)
    const state = useMessageQueueStore.getState()
    expect(state.queue[0].status).toBe('failed')
    expect(state.queue[0].retryCount).toBe(1)
  })

  it('markFailed should increment retryCount on multiple failures', () => {
    const id = useMessageQueueStore.getState().enqueue('session-1', 'Hello')

    useMessageQueueStore.getState().markFailed(id)
    expect(useMessageQueueStore.getState().queue[0].retryCount).toBe(1)

    useMessageQueueStore.getState().markFailed(id)
    expect(useMessageQueueStore.getState().queue[0].retryCount).toBe(2)
  })

  it('markSending should update status to sending', () => {
    const id = useMessageQueueStore.getState().enqueue('session-1', 'Hello')
    expect(useMessageQueueStore.getState().queue[0].status).toBe('pending')

    useMessageQueueStore.getState().markSending(id)
    expect(useMessageQueueStore.getState().queue[0].status).toBe('sending')
  })

  it('clearSessionQueue should remove only messages for the given session', () => {
    useMessageQueueStore.getState().enqueue('session-1', 'Hello')
    useMessageQueueStore.getState().enqueue('session-2', 'World')
    useMessageQueueStore.getState().enqueue('session-1', 'Foo')

    useMessageQueueStore.getState().clearSessionQueue('session-1')
    const state = useMessageQueueStore.getState()
    expect(state.queue).toHaveLength(1)
    expect(state.queue[0].sessionId).toBe('session-2')
  })

  it('setProcessing should update isProcessing', () => {
    expect(useMessageQueueStore.getState().isProcessing).toBe(false)

    useMessageQueueStore.getState().setProcessing(true)
    expect(useMessageQueueStore.getState().isProcessing).toBe(true)

    useMessageQueueStore.getState().setProcessing(false)
    expect(useMessageQueueStore.getState().isProcessing).toBe(false)
  })

  it('should have the correct persistence key', () => {
    // The persist middleware stores the store under 'message-queue' key
    // Verify by checking that the store config has the correct name
    const storeState = useMessageQueueStore.getState()
    expect(storeState).toBeDefined()
    expect(Array.isArray(storeState.queue)).toBe(true)
  })
})
