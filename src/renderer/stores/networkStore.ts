import { create } from 'zustand'

export interface NetworkState {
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
