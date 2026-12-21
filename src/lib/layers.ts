import { createContext, useContext, useLayoutEffect, useRef } from 'react'

// A mounted layer owns exactly one Back action. Removal by identity is important when
// an underlying screen goes away before its child finishes the exit animation.
type Entry = { close: () => void; page?: HTMLElement; sheet?: boolean }
export function createLayerStack() {
  const entries: Entry[] = []
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((listener) => listener())
  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    hasLayers: () => entries.length > 0,
    pages: () => entries.filter((layer) => layer.page),
    push(layer: Entry) {
      entries.push(layer)
      notify()
      return () => {
        const index = entries.indexOf(layer)
        if (index < 0) return
        entries.splice(index, 1)
        notify()
      }
    },
    back() {
      const top = entries.at(-1)
      if (!top) return false
      top.close()
      return true
    },
  }
}
export const layers = createLayerStack()
export const LayerActive = createContext(true)

function updatePages() {
  const base = document.querySelector<HTMLElement>('.safe-area-app')
  const pages = layers.pages()
  ;[base, ...pages.map((p) => p.page)].forEach((page, index) => {
    if (!page) return
    const next = pages[index]
    page.inert = !!next
    page.classList.toggle('under-page', !!next && !next.sheet)
    if (!next) {
      page.style.transform = ''
      page.style.transition = ''
    }
  })
}

export function useBackLayer(
  open: boolean,
  close: () => void,
  page?: React.RefObject<HTMLElement | null>,
  sheet?: boolean
) {
  const active = useContext(LayerActive) && open
  const callback = useRef(close)
  useLayoutEffect(() => {
    callback.current = close
  })
  useLayoutEffect(() => {
    if (!active) return
    const node = page?.current ?? undefined
    const remove = layers.push({ close: () => callback.current(), page: node, sheet })
    if (node) updatePages()
    return () => {
      remove()
      if (node) updatePages()
    }
  }, [active, page, sheet])
}
