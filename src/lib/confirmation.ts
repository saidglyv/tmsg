import { useLayoutEffect, useRef } from 'react'
import { create } from 'zustand'
import { useSyncStore } from '@/stores/useSyncStore'

type Prompt = {
  title: string
  item: string
  destructive: boolean
  finish: (ok: boolean) => void
}

export const usePrompt = create<{ current: Prompt | null }>(() => ({ current: null }))

// The requesting view owns the decision. Navigating away, changing accounts or
// pressing Back must never authorize a pending import or deletion.
export function useConfirmation() {
  const active = useRef(false)
  const pending = useRef<Prompt | null>(null)
  useLayoutEffect(() => {
    active.current = true
    const unsubscribe = useSyncStore.subscribe((state, prev) => {
      if (state.user?.id !== prev.user?.id) pending.current?.finish(false)
    })
    return () => {
      unsubscribe()
      active.current = false
      pending.current?.finish(false)
    }
  }, [])
  return (title: string, item: string, destructive = true) =>
    new Promise<boolean>((resolve) => {
      if (!active.current || usePrompt.getState().current) return resolve(false)
      const prompt: Prompt = {
        title,
        item,
        destructive,
        finish(ok) {
          if (pending.current !== prompt) return
          pending.current = null
          usePrompt.setState({ current: null })
          resolve(ok)
        },
      }
      pending.current = prompt
      usePrompt.setState({ current: prompt })
    })
}
