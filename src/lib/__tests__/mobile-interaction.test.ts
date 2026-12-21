import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { describe, it, expect, vi } from 'vitest'
import { droppedTime } from '@/components/calendar/calendar-layout'
import { createLayerStack } from '../layers'
import { wheelValue, rowHeight, clockMinutes } from '../wheel'
import { swipeAction, weekGesture } from '../swipe'
import { readMobile } from '../mobile-model'
import { fontIds, fontFiles, fontStack, resolveFont } from '../fonts'
import { useSettingsStore, sanitizeCloudSettings } from '@/stores/useSettingsStore'
import { useUiStore } from '@/stores/useUiStore'
import { useFocusStore } from '@/stores/useFocusStore'
import { useTaskStore } from '@/stores/useTaskStore'

vi.mock('@/lib/notifications', () => ({
  ensureNotificationPermission: vi.fn(),
  notifyPomodoroFinished: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }))

describe('mobile navigation', () => {
  it('pops one action per Back and tolerates unmounting an ancestor twice', () => {
    const stack = createLayerStack()
    const actions: string[] = []
    const page = stack.push({ close: () => actions.push('page') })
    const modal = stack.push({ close: () => actions.push('modal') })
    const popup = stack.push({
      close: () => {
        actions.push('popup')
        popup()
      },
    })
    expect(stack.back()).toBe(true)
    page()
    page()
    expect(stack.back()).toBe(true)
    modal()
    expect(stack.back()).toBe(false)
    expect(actions).toEqual(['popup', 'modal'])
  })
  it('keeps the first calendar draft on a repeated tap and clears stale selection on navigation', () => {
    const ui = useUiStore.getState()
    ui.selectTask('task')
    ui.setActiveSection('calendar')
    ui.setMobileQuickAddOpen(true, '2027-01-18')
    const key = useUiStore.getState().draftKey
    ui.setMobileQuickAddOpen(true)
    expect(useUiStore.getState().draftKey).toBe(key)
    expect(useUiStore.getState()).toMatchObject({ selectedTaskId: null, draftDate: '2027-01-18' })
    ui.setMobileQuickAddOpen(false)
    ui.setMobileQuickAddOpen(true)
    expect(useUiStore.getState().draftKey).not.toBe(key)
    ui.resetWorkspaceUi()
  })
  it('derives the released swipe from actual distance, including reverse and note gestures', () => {
    const p = readMobile({
      left: 'date',
      right: 'done',
      middleLeft: 'move',
      farLeft: 'delete',
      farRight: 'pin',
    })
    expect([-148, -147, -105, -104, 68, 129, 130].map((x) => swipeAction(x, p))).toEqual([
      'delete',
      'move',
      'move',
      'date',
      'done',
      'done',
      'pin',
    ])
    expect(swipeAction(80, p, true)).toBe('details')
  })
  it('retains unrelated edits through completion, reopen and restore', () => {
    const s = useTaskStore.getState()
    const { id } = s.addTask({ title: 'new' })
    s.updateTask(id, { title: 'edited', due_date: '2027-01-18', due_time: '00:05' })
    s.toggleTaskComplete(id)
    s.updateTask(id, { priority: 3 })
    s.toggleTaskComplete(id)
    s.deleteTask(id)
    s.recover(id)
    expect(useTaskStore.getState().tasks.find((t) => t.id === id)).toMatchObject({
      title: 'edited',
      due_date: '2027-01-18',
      due_time: '00:05',
      priority: 3,
      is_completed: false,
    })
  })
})
describe('edits during a session', () => {
  it('clears an orphaned time when removing the date via bulk edit', () => {
    const s = useTaskStore.getState()
    const { id } = s.addTask({ title: 'test', due_date: '2027-02-12', due_time: '15:33' })
    s.bulkUpdateTasks([id], { due_date: null })
    expect(useTaskStore.getState().tasks.find((t) => t.id === id)).toMatchObject({
      due_date: null,
      due_time: null,
    })
  })
  it('keeps the original time across pause and sync, guards strict mode and uses new settings on reset', () => {
    const state = useFocusStore.getState()
    const settings = useSettingsStore.getState()
    const strict = (flag: boolean) =>
      useSettingsStore.setState({
        cloud: { ...settings.cloud, mobile: { ...settings.cloud.mobile, strict: flag } },
      })
    vi.useFakeTimers()
    try {
      strict(false)
      state.setMode('focus')
      state.setDuration('focus', 25, false)
      state.startTimer()
      vi.advanceTimersByTime(7000)
      state.pauseTimer()
      state.syncDurationsFromSettings(40, 5, 15)
      expect(useFocusStore.getState()).toMatchObject({
        remainingSeconds: 1493,
        sessionSeconds: 1500,
      })
      state.startTimer()
      strict(true)
      state.pauseTimer()
      state.resetTimer()
      state.completeCurrentSession(null, true)
      state.setMode('short_break')
      expect(useFocusStore.getState()).toMatchObject({
        isRunning: true,
        mode: 'focus',
        sessionSeconds: 1500,
      })
      strict(false)
      state.resetTimer()
      expect(useFocusStore.getState()).toMatchObject({
        remainingSeconds: 2400,
        isRunning: false,
        sessionSeconds: null,
      })
    } finally {
      vi.useRealTimers()
      useSettingsStore.setState(settings, true)
      useFocusStore.setState(state, true)
    }
  })
})
it('snaps a dragged calendar block relative to the scrolled column, bounded to the day', () => {
  expect([0, 100, 121, 122, 188, 2000].map((top) => droppedTime(top, 100))).toEqual([
    '06:00',
    '06:00',
    '06:00',
    '06:30',
    '07:00',
    '23:30',
  ])
  expect(droppedTime(44, -44)).toBe('07:00')
})
it('keeps the tap after two horizontal week swipes and ignores diagonal scrolling', () => {
  expect([
    weekGesture(-203, 0),
    weekGesture(199, 0),
    weekGesture(1, 2),
    weekGesture(60, 72),
    weekGesture(-3, 20),
  ]).toEqual(['next', 'previous', 'tap', 'cancel', 'cancel'])
})

describe('snap wheel', () => {
  it('changes once at the midpoint and clamps overscroll at either end', () => {
    const values = [-90, 0, 27.9, 28, 29, 55, 56, 84, 180 * rowHeight].map((x) =>
      wheelValue(x, 1, 120)
    )
    expect(values).toEqual([1, 1, 1, 2, 2, 2, 2, 3, 120])
    expect(wheelValue(59 * rowHeight, 0, 59)).toBe(59)
  })
  it('keeps noon, midnight and 24-hour values distinct', () => {
    expect(clockMinutes(12, 5, 0)).toBe(5)
    expect(clockMinutes(12, 5, 1)).toBe(725)
    expect(clockMinutes(23, 59)).toBe(1439)
  })
})
describe('offline type library', () => {
  it('ships all referenced faces as WOFF2, and includes licenses', () => {
    expect(fontIds.length).toBe(37)
    for (const id of fontIds) {
      if (id === 'system') continue
      expect(readFileSync('public/fonts/' + id + '/OFL.txt', 'utf8')).toMatch(/open font license/i)
      for (const file of fontFiles(id)) {
        expect(
          readFileSync('public' + file.url)
            .subarray(0, 4)
            .toString()
        ).toBe('wOF2')
      }
      expect(fontStack(id)).toContain('tmsg-' + id)
    }
  })
  it('migrates legacy aliases, rejects injected names and honors newer synced choices', () => {
    expect(resolveFont('mono')).toBe('jetbrains-mono')
    expect(resolveFont('sans')).toBe('inter')
    const base = sanitizeCloudSettings({ fontFamily: 'manrope', fontScale: 'lg' })
    expect(sanitizeCloudSettings({ fontFamily: '../other' }, base)).toEqual(base)
    const store = useSettingsStore.getState()
    try {
      store.applyRemoteCloudSettings({ ...base, fontFamily: 'fira-code' }, '2099-02-02T00:00:00Z')
      store.applyRemoteCloudSettings(base, '2099-02-01T00:00:00Z')
      expect(useSettingsStore.getState().cloud).toMatchObject({
        fontFamily: 'fira-code',
        fontScale: 'lg',
      })
    } finally {
      useSettingsStore.setState(store, true)
    }
  })
})
