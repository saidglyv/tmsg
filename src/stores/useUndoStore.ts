import { create } from 'zustand'
import type { Translations } from '@/i18n/types'

export type UndoMessageKey = Exclude<keyof Translations['undo'], 'actionUndo'>

export interface UndoEntry {
  id: string
  messageKey: UndoMessageKey
  count?: number
  createdAt: number
  onUndo: () => void
}

interface UndoStoreState {
  current: UndoEntry | null
  pushUndo: (entry: Omit<UndoEntry, 'id' | 'createdAt'>) => void
  triggerUndo: () => boolean
  dismissUndo: () => void
}

let dismissTimer: number | null = null
const UNDO_TIMEOUT_MS = 5000

export const useUndoStore = create<UndoStoreState>()((set, get) => ({
  current: null,

  pushUndo: (entry) => {
    if (dismissTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(dismissTimer)
      dismissTimer = null
    }

    const next: UndoEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now(),
    }

    set({ current: next })

    if (typeof window !== 'undefined') {
      dismissTimer = window.setTimeout(() => {
        dismissTimer = null
        if (get().current?.id === next.id) {
          set({ current: null })
        }
      }, UNDO_TIMEOUT_MS)
    }
  },

  triggerUndo: () => {
    const active = get().current
    if (!active) return false

    if (dismissTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(dismissTimer)
      dismissTimer = null
    }

    set({ current: null })
    active.onUndo()
    return true
  },

  dismissUndo: () => {
    if (dismissTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(dismissTimer)
      dismissTimer = null
    }
    set({ current: null })
  },
}))
