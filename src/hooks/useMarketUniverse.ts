import { useCallback, useEffect, useRef, useState } from 'react'
import { apiReachabilityErrorMessage, fetchWithRetry } from '../lib/fetchWithRetry.ts'
import { apiUrl } from '../services/servicesAPI.ts'
import type { UniverseItem } from '../types/stock'

export function useMarketUniverse() {
  const [marketUniverse, setMarketUniverse] = useState<UniverseItem[]>([])
  const [universeLoading, setUniverseLoading] = useState(false)
  const [universeError, setUniverseError] = useState('')
  const hasLoadedUniverseRef = useRef(false)

  const loadUniverse = useCallback(async ({ force = false } = {}) => {
    setUniverseLoading(true)
    setUniverseError('')

    try {
      const url = force ? apiUrl('/api/universe?force=1') : apiUrl('/api/universe')

      const response = await fetchWithRetry(url)
      let payload: { error?: string; data?: UniverseItem[] } = {}
      try {
        payload = await response.json()
      } catch {
        payload = {}
      }

      if (!response.ok) {
        setUniverseError(payload.error ?? 'Could not load the market universe.')
        return
      }

      setMarketUniverse(payload.data ?? [])
    } catch {
      setUniverseError(apiReachabilityErrorMessage())
    } finally {
      setUniverseLoading(false)
    }
  }, [])

  useEffect(() => {
    if (hasLoadedUniverseRef.current) {
      return
    }

    hasLoadedUniverseRef.current = true
    void loadUniverse()
  }, [loadUniverse])

  return { marketUniverse, universeLoading, universeError, loadUniverse }
}
