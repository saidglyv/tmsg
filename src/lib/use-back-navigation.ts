import { useEffect, useRef } from 'react'

/**
 * Intercepts Android hardware / gesture Back navigation via History API (`pushState` + `popstate`)
 * so active sheets, modals, drawers, search, multi-select, or secondary views close first
 * instead of exiting the WebView application.
 */
export function useBackNavigation(
  hasActiveLayer: boolean,
  onPopTopLayer: () => boolean
): void {
  const sentinelActiveRef = useRef(false)
  const latestHandlerRef = useRef(onPopTopLayer)
  const hasActiveLayerRef = useRef(hasActiveLayer)

  useEffect(() => {
    latestHandlerRef.current = onPopTopLayer
    hasActiveLayerRef.current = hasActiveLayer
  }, [onPopTopLayer, hasActiveLayer])

  useEffect(() => {
    if (typeof window === 'undefined') return

    if (hasActiveLayer && !sentinelActiveRef.current) {
      window.history.pushState({ tmsgLayer: true }, '')
      sentinelActiveRef.current = true
    }
  }, [hasActiveLayer])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const handlePopState = () => {
      sentinelActiveRef.current = false
      if (!hasActiveLayerRef.current) return

      const handled = latestHandlerRef.current()
      if (handled) {
        window.setTimeout(() => {
          if (hasActiveLayerRef.current && !sentinelActiveRef.current) {
            window.history.pushState({ tmsgLayer: true }, '')
            sentinelActiveRef.current = true
          }
        }, 0)
      }
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])
}
