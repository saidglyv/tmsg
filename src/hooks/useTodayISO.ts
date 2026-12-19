import { useSyncExternalStore } from 'react'
import { getTodayISO } from '@/lib/date-utils'

const listeners = new Set<() => void>()
let timer: number

function scheduleMidnight() {
  window.clearTimeout(timer)
  const midnight = new Date()
  midnight.setHours(24, 0, 0, 0)
  timer = window.setTimeout(refresh, Math.max(1, midnight.getTime() - Date.now()))
}

function refresh() {
  scheduleMidnight()
  listeners.forEach((notify) => notify())
}

function subscribe(notify: () => void) {
  listeners.add(notify)
  if (listeners.size === 1) {
    scheduleMidnight()
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
  }
  return () => {
    listeners.delete(notify)
    if (!listeners.size) {
      window.clearTimeout(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }
}

export function useTodayISO() {
  return useSyncExternalStore(subscribe, getTodayISO)
}
