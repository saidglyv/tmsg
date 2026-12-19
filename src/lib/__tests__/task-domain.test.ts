import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'
import { idbStorage } from '@/lib/idb-storage'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { requestTaskDeletion } from '@/lib/task-deletion'
import { selectTaskView } from '@/lib/task-domain'
import { createInitialData } from '@/stores/seed-tasks'
import { useTaskStore } from '@/stores/useTaskStore'
import { useUiStore } from '@/stores/useUiStore'
import { useUndoStore } from '@/stores/useUndoStore'

vi.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }))

const initial = { ...createInitialData().tasks[0], id: 'test', priority: 1 as const,
  due_date: '2026-12-19', recurrence: null, is_completed: false, status: 'todo' as const }

beforeEach(async () => {
  await useTaskStore.persist.rehydrate()
  useTaskStore.setState({ tasks: [initial] })
  useUndoStore.getState().dismissUndo()
  useUiStore.getState().resetWorkspaceUi()
})

it('keeps selection, search, layout and navigation out of the persisted store', () => {
  const save = vi.spyOn(idbStorage, 'setItem')
  const ui = useUiStore.getState()
  ui.selectTask('test')
  ui.toggleTaskSelection('test')
  ui.setActiveView({ type: 'smart', id: 'next7' })
  ui.setSearchOpen(true)
  ui.setActiveSection('calendar')
  ui.setTaskLayoutMode('kanban')
  expect(save).not.toHaveBeenCalled()
  useTaskStore.getState().updateTask('test', { title: 'Edited' })
  expect(save).toHaveBeenCalledOnce()
  save.mockRestore()
})

it.each(['date', 'priority', 'status', 'bulk status', 'bulk edit'])(
  'undoes only the %s transition, keeping later text edits', (action) => {
    const store = useTaskStore.getState()
    if (action === 'date') store.updateTask('test', { due_date: null })
    if (action === 'priority') store.updateTask('test', { priority: 3 })
    if (action === 'status') store.setTaskStatus('test', 'done')
    if (action === 'bulk status') store.bulkCompleteTasks(['test'])
    if (action === 'bulk edit') store.bulkUpdateTasks(['test'], { priority: 0, due_date: null })
    const edited = { title: 'New title', description_md: '**Keep**' }
    store.updateTask('test', edited)
    expect(useUndoStore.getState().triggerUndo()).toBe(true)
    expect(useTaskStore.getState().tasks[0]).toMatchObject({
      ...edited, due_date: initial.due_date, priority: 1,
      status: 'todo', is_completed: false, completed_at: null,
    })
  }
)

it('orders Completed chronologically and uses the same date boundaries for counts and lists', () => {
  const done = { ...initial, is_completed: true, status: 'done' as const }
  const tasks = [
    { ...done, id: 'older', completed_at: '2026-12-19T14:00:00+04:00' },
    { ...done, id: 'latest', completed_at: '2026-12-19T11:00:00Z' },
    initial,
    { ...initial, id: 'tomorrow', due_date: '2026-12-20' },
  ]
  const today = selectTaskView(tasks, { type: 'smart', id: 'today' }, '2026-12-19')
  expect(today.counts.today).toBe(1)
  expect(today.visibleTasks).toEqual([initial])
  const tomorrow = selectTaskView(tasks, { type: 'smart', id: 'today' }, '2026-12-20')
  expect(tomorrow.counts.today).toBe(tomorrow.visibleTasks.length)
  expect(tomorrow.visibleTasks).toHaveLength(2)
  const completed = selectTaskView(tasks, { type: 'smart', id: 'completed' }, '2026-12-19')
  expect(completed.visibleTasks).toEqual(completed.completedTasks)
  expect(completed.visibleTasks.map((task) => task.id)).toEqual(['latest', 'older'])
})

it.each([true, false])('applies confirmBeforeDelete=%s to individual and bulk actions', (enabled) => {
  useSettingsStore.getState().updateCloudSettings({ confirmBeforeDelete: enabled })
  const second = { ...initial, id: 'two' }
  for (const target of ['test', ['test', 'two']]) {
    useTaskStore.setState({ tasks: [initial, second] })
    requestTaskDeletion(target)
    const pending = useUiStore.getState().pendingDeletion
    if (enabled) {
      expect(useTaskStore.getState().tasks).toHaveLength(2)
      expect(pending?.count).toBe(Array.isArray(target) ? 2 : 1)
      pending?.confirm()
      useUiStore.setState({ pendingDeletion: null })
    } else {
      expect(pending).toBeNull()
    }
    expect(useTaskStore.getState().tasks).toHaveLength(Array.isArray(target) ? 0 : 1)
  }
})
