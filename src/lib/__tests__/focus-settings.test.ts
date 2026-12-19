import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import { useFocusStore } from '@/stores/useFocusStore'

vi.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }))

it('keeps paused progress when preferences change and applies new minutes on reset', async () => {
  await useFocusStore.persist.rehydrate()
  useFocusStore.setState({
    durations: { focus: 25, short_break: 5, long_break: 15 },
    mode: 'focus', isRunning: false, remainingSeconds: 813,
    sessionStartedAt: '2026-12-01T10:30:00Z',
  })
  const paused = useFocusStore.getState()
  paused.syncDurationsFromSettings(25, 5, 15)
  expect(useFocusStore.getState()).toBe(paused)
  paused.syncDurationsFromSettings(30, 10, 15)
  expect(useFocusStore.getState().remainingSeconds).toBe(813)
  paused.resetTimer()
  expect(useFocusStore.getState().remainingSeconds).toBe(1800)
  paused.syncDurationsFromSettings(20, 10, 15)
  expect(useFocusStore.getState().remainingSeconds).toBe(1200)
})
