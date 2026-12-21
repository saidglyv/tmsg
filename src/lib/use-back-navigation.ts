import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { layers } from './layers'

export function useBackNavigation(hasRoute: boolean, popRoute: () => boolean) {
  const hasLayer = useSyncExternalStore(layers.subscribe, layers.hasLayers)
  const active = hasRoute || hasLayer
  const route = useRef(popRoute)
  const popping = useRef(false)
  const reconcile = useRef(() => {})
  useLayoutEffect(() => {
    route.current = popRoute
    // Android delivers one cancelable event directly. Only browser history needs a sentinel.
    reconcile.current = () => {
      if (window.TmsgNative || popping.current) return
      const marked = !!window.history.state?.tmsgLayer
      if (active && !marked) window.history.pushState({ tmsgLayer: true }, '')
      else if (!active && marked) {
        popping.current = true
        window.history.back()
      }
    }
    reconcile.current()
  }, [active, popRoute])

  useLayoutEffect(() => {
    const back = () => layers.back() || route.current()
    const native = (event: Event) => {
      if (!event.defaultPrevented && back()) event.preventDefault()
    }
    const key = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.defaultPrevented ||
        !window.matchMedia('(max-width: 767px)').matches
      )
        return
      if (back()) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    }
    const history = () => {
      if (!popping.current) back()
      popping.current = false
      queueMicrotask(() => reconcile.current())
    }
    window.addEventListener('tmsg-back', native)
    window.addEventListener('keydown', key, true)
    window.addEventListener('popstate', history)
    return () => {
      window.removeEventListener('tmsg-back', native)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('popstate', history)
    }
  }, [])
}
