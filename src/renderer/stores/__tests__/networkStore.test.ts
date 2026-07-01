import { describe, expect, it, beforeEach } from 'vitest'
import { useNetworkStore } from '@/stores/networkStore'

describe('networkStore', () => {
  beforeEach(() => {
    // Reset store to initial state before each test
    useNetworkStore.setState({
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      lastOnlineAt: null,
      lastOfflineAt: null,
    })
  })

  it('should initialize with navigator.onLine', () => {
    const state = useNetworkStore.getState()
    expect(state.isOnline).toBe(typeof navigator !== 'undefined' ? navigator.onLine : true)
    expect(state.lastOnlineAt).toBeNull()
    expect(state.lastOfflineAt).toBeNull()
  })

  it('setOnline should update isOnline to true and set lastOnlineAt', () => {
    // First go offline
    useNetworkStore.getState().setOffline()
    expect(useNetworkStore.getState().isOnline).toBe(false)

    // Now go online
    const before = Date.now()
    useNetworkStore.getState().setOnline()
    const state = useNetworkStore.getState()
    expect(state.isOnline).toBe(true)
    expect(state.lastOnlineAt).not.toBeNull()
    expect(state.lastOnlineAt!).toBeGreaterThanOrEqual(before)
  })

  it('setOffline should update isOnline to false and set lastOfflineAt', () => {
    const before = Date.now()
    useNetworkStore.getState().setOffline()
    const state = useNetworkStore.getState()
    expect(state.isOnline).toBe(false)
    expect(state.lastOfflineAt).not.toBeNull()
    expect(state.lastOfflineAt!).toBeGreaterThanOrEqual(before)
  })

  it('setOnline and setOffline should toggle correctly', () => {
    useNetworkStore.getState().setOffline()
    expect(useNetworkStore.getState().isOnline).toBe(false)

    useNetworkStore.getState().setOnline()
    expect(useNetworkStore.getState().isOnline).toBe(true)

    useNetworkStore.getState().setOffline()
    expect(useNetworkStore.getState().isOnline).toBe(false)
  })
})
