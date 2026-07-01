import { create } from 'zustand'

export interface CacheMetrics {
  cacheReadTokens: number
  cacheCreationTokens: number
  cacheHitRatio: number
  totalTokens: number
}

interface CacheMetricsState {
  lastMetrics: CacheMetrics | null
  setMetrics: (metrics: CacheMetrics) => void
  clearMetrics: () => void
}

export const useCacheMetricsStore = create<CacheMetricsState>((set) => ({
  lastMetrics: null,
  setMetrics: (metrics) => set({ lastMetrics: metrics }),
  clearMetrics: () => set({ lastMetrics: null }),
}))
