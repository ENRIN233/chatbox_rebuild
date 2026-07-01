import { useEffect } from 'react'
import { useNetworkStore } from '@/stores/networkStore'

export function useNetworkStatus(): { isOnline: boolean } {
  const isOnline = useNetworkStore((s) => s.isOnline)
  const setOnline = useNetworkStore((s) => s.setOnline)
  const setOffline = useNetworkStore((s) => s.setOffline)

  useEffect(() => {
    const handleOnline = () => setOnline()
    const handleOffline = () => setOffline()

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    // Sync with current state
    if (navigator.onLine) setOnline()
    else setOffline()

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [setOnline, setOffline])

  return { isOnline }
}
