import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getDictionary } from '@/i18n'
import { finishOnboarding, initializeOnboarding } from '@/lib/onboarding'
import {
  clearAllIdbStores,
  finishQueueAttempt,
  getAllSyncQueueItems,
  getSyncQueueCount,
  migrateLegacyQueue,
  putSyncQueueItem,
} from '@/lib/idb-storage'
import { bootstrapSync } from '@/lib/sync-bootstrap'
import { syncEngine } from '@/lib/sync-engine'
import { taskToDbRow } from '@/lib/sync-mappers'
import { mutation } from '@/lib/sync-reconcile'
import { clearUpdateCache } from '@/lib/update-checker'
import { useFocusStore } from '@/stores/useFocusStore'
import { useHabitsStore } from '@/stores/useHabitsStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useSyncStore } from '@/stores/useSyncStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { useUndoStore } from '@/stores/useUndoStore'
import type { DbTaskRow, Task } from '@/types'

const client = vi.hoisted(() => ({
  auth: { getSession: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn() },
  from: vi.fn(),
  channel: vi.fn(),
  removeChannel: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: client, isSupabaseConfigured: true }))

function deferred<T>() {
  let resolve!: (result: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const stamp = '2026-12-01T10:00:00.000Z'
const task: Task = {
  id: 'shared-id',
  title: 'Draft',
  project_id: null,
  description_md: '',
  status: 'todo',
  is_completed: false,
  priority: 0,
  order: 1,
  tags: [],
  recurrence: null,
  due_date: null,
  due_time: null,
  duration_min: null,
  completed_at: null,
  focused_minutes: 0,
  pomodoro_sessions: 0,
  created_at: stamp,
  updated_at: stamp,
  subtasks: [],
}
const session = (id: string) => ({ user: { id, email: id + '@example.org' } })
const serverTask = (user_id: string, patch: Partial<Task> = {}): DbTaskRow => ({
  user_id,
  ...taskToDbRow({ ...task, title: user_id, ...patch }),
})
const ok = { error: null, status: 201, data: [{ updated_at: stamp }] }
const bad = { error: { message: 'invalid row' }, status: 400, data: null }
type Reply = typeof ok | typeof bad
const send = vi.fn(async (_table: string, _row: Record<string, unknown>): Promise<Reply> => ok)
const page = vi.fn(async (table: string, userId: string, start: number, end: number) =>
  table === 'tasks' ? [serverTask(userId)].slice(start, end + 1) : []
)
const confirm = vi.fn(() => true)
let cleanup: (() => void) | undefined
let changeAccount: (id: string | null) => void
let onTask: (event: unknown) => void

function mockTransport() {
  client.auth.getSession.mockResolvedValue({ data: { session: session('A') } })
  client.auth.onAuthStateChange.mockImplementation((listener) => {
    changeAccount = (id) => listener(id ? 'SIGNED_IN' : 'SIGNED_OUT', id ? session(id) : null)
    return { data: { subscription: { unsubscribe: vi.fn() } } }
  })
  client.auth.signOut.mockResolvedValue({ error: null })
  client.channel.mockImplementation(() => ({
    on(_type: string, options: { table: string }, callback: typeof onTask) {
      if (options.table === 'tasks') onTask = callback
      return this
    },
    subscribe() {
      return this
    },
  }))
  // Ignore aborts deliberately. Late completions must be harmless even on a
  // transport that has already sent the request and cannot cancel it.
  client.from.mockImplementation((table: string) => ({
    upsert: (row: Record<string, unknown>) => ({
      select: () => ({ abortSignal: () => send(table, row) }),
    }),
    select: () => ({
      eq: (_column: string, userId: string) => ({
        order: () => ({
          range: (start: number, end: number) => ({
            abortSignal: async () => ({ data: await page(table, userId, start, end), error: null }),
          }),
        }),
        abortSignal: () => ({
          maybeSingle: async () => ({
            data: { user_id: userId, settings: { displayName: userId }, updated_at: stamp },
            error: null,
          }),
        }),
      }),
    }),
  }))
}

const waitFor = (check: () => void) => vi.waitFor(check, { interval: 5, timeout: 2500 })

async function ready(id = 'A') {
  if (!cleanup) cleanup = bootstrapSync()
  await waitFor(() => {
    expect(useSyncStore.getState().user?.id).toBe(id)
    expect(useSyncStore.getState().status).toBe('synced')
  })
}

beforeEach(async () => {
  vi.resetAllMocks()
  const storage = new Map<string, string>()
  vi.stubGlobal('window', {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    confirm,
    setTimeout,
    clearTimeout,
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
  })
  vi.stubGlobal('navigator', { onLine: true, language: 'en' })
  await waitFor(() =>
    expect(
      [useTaskStore, useHabitsStore, useFocusStore].every((store) => store.persist.hasHydrated())
    ).toBe(true)
  )
  await clearAllIdbStores()
  useTaskStore.setState({ projects: [], tasks: [] })
  useHabitsStore.setState({ habits: [] })
  useFocusStore.setState({ focus_sessions: [] })
  useSettingsStore.getState().resetCloudSettings()
  useSyncStore.setState({ isOnline: true, user: null, authInitialized: false, status: 'local' })
  mockTransport()
})

afterEach(() => {
  cleanup?.()
  cleanup = undefined
  useUndoStore.getState().dismissUndo()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('keeps first-run setup open across email login and syncs only the chosen projects and preferences', async () => {
  client.auth.getSession.mockResolvedValue({ data: { session: null } })
  useSyncStore.setState({ localOnlyMode: false })
  cleanup = bootstrapSync()
  await waitFor(() => expect(useSyncStore.getState().authInitialized).toBe(true))
  initializeOnboarding()
  expect(useSettingsStore.getState().onboardingStep).toBe('welcome')
  useSettingsStore.getState().setOnboardingStep('email')
  changeAccount('A')
  await ready()
  const { cloud, local } = useSettingsStore.getState()
  expect(local.onboardingCompleted).toBe(false)
  const settings = { enabledModules: { ...cloud.enabledModules, habits: false }, accentColor: '#14b8a6' }
  finishOnboarding(settings, ['work'], getDictionary('en'))
  await syncEngine.flushQueue()
  expect(send.mock.calls).toHaveLength(2)
  expect(send).toHaveBeenCalledWith('projects', expect.objectContaining({ user_id: 'A', name: 'Work' }))
  expect(send).toHaveBeenCalledWith(
    'user_settings',
    expect.objectContaining({
      user_id: 'A',
      settings: { ...cloud, ...settings },
    })
  )
  expect(useSettingsStore.getState().local.onboardingCompleted).toBe(true)
  expect(useSyncStore.getState()).toMatchObject({ user: { id: 'A' }, localOnlyMode: false })
})

describe('session boundaries (A1)', () => {
  it('drops a delayed pull and old realtime events after switching accounts', async () => {
    await ready()
    const late = deferred<DbTaskRow[]>()
    const started = deferred<void>()
    const oldOnTask = onTask
    page.mockImplementation(async (table, id, start) => {
      if (table !== 'tasks' || start > 0) return []
      if (id === 'B') return [serverTask('B')]
      started.resolve()
      return late.promise
    })
    const pull = syncEngine.syncNow()
    await started.promise
    useSettingsStore.getState().updateLocalSettings({ alwaysOnTop: true })
    useSettingsStore.getState().updateCloudSettings({ displayName: 'private A', vimModeEnabled: false })
    changeAccount('B')
    await ready('B')
    late.resolve([serverTask('A', { id: 'private A' })])
    await pull
    oldOnTask({ eventType: 'INSERT', new: serverTask('A', { id: 'late' }) })
    await getSyncQueueCount('B')
    expect(useTaskStore.getState().tasks.map((t) => t.title)).toEqual(['B'])
    expect(useSettingsStore.getState().cloud).toMatchObject({ displayName: 'B', vimModeEnabled: true })
    expect(useSettingsStore.getState().local.alwaysOnTop).toBe(true)
    expect(await getSyncQueueCount('A')).toBe(1)
    expect(send).not.toHaveBeenCalled()
    expect(client.removeChannel).toHaveBeenCalled()
  })

  it('confirms logout, falls back locally, and never sends the rest of A’s batch as B', async () => {
    await ready()
    const late = deferred<Reply>()
    send.mockReturnValueOnce(late.promise)
    syncEngine.enqueueTaskUpsert(task)
    syncEngine.enqueueTaskUpsert({ ...task, id: 'z' })
    const flush = syncEngine.flushQueue()
    await waitFor(() => expect(send).toHaveBeenCalledOnce())
    confirm.mockReturnValueOnce(false)
    expect(await syncEngine.signOut()).toBe(false)
    expect(client.auth.signOut).not.toHaveBeenCalled()
    const network = { error: new TypeError('network failure') }
    client.auth.signOut.mockResolvedValue(network)
    client.auth.getSession.mockResolvedValue({ data: { session: null } })
    expect(await syncEngine.signOut()).toBe(true)
    expect(client.auth.signOut.mock.calls).toEqual([[{ scope: 'global' }], [{ scope: 'local' }]])
    expect(confirm).toHaveBeenCalledTimes(2)
    changeAccount('B')
    await ready('B')
    late.resolve(ok)
    await flush
    expect(send).toHaveBeenCalledOnce()
    expect(send.mock.calls[0][1].user_id).toBe('A')
    expect(await getSyncQueueCount('A')).toBe(2)
    expect(await getSyncQueueCount('B')).toBe(0)
    expect(useTaskStore.getState().tasks.map((t) => t.title)).toEqual(['B'])
  })
})

describe('queue concurrency (A2)', () => {
  it.each([
    ['failure', bad],
    ['success', ok],
  ] as const)('retains V2 on V1 %s in the same millisecond', async (_label, response) => {
    await ready()
    const late = deferred<Reply>()
    send.mockReturnValueOnce(late.promise)
    syncEngine.enqueueTaskUpsert({ ...task, title: 'V1' })
    const first = syncEngine.flushQueue()
    expect(syncEngine.flushQueue()).toBe(first)
    await waitFor(() => expect(send).toHaveBeenCalledOnce())
    const [v1] = await getAllSyncQueueItems('A')
    syncEngine.enqueueTaskUpsert({ ...task, title: 'V2' })
    const [v2] = await getAllSyncQueueItems('A')
    expect(v2.mutationId).not.toBe(v1.mutationId)
    expect(v2.updatedAt).toBe(v1.updatedAt)
    late.resolve(response)
    await first
    expect(await getAllSyncQueueItems('A')).toEqual([v2])
    expect(v2).toMatchObject({ retryCount: 0, payload: { title: 'V2' } })
    expect(useSyncStore.getState().status).not.toBe('synced')
  })

  it('waits for the active flush before starting a pull', async () => {
    await ready()
    page.mockClear()
    const late = deferred<Reply>()
    send.mockReturnValueOnce(late.promise)
    syncEngine.enqueueTaskUpsert(task)
    const flush = syncEngine.flushQueue()
    await waitFor(() => expect(send).toHaveBeenCalledOnce())
    const pull = syncEngine.syncNow()
    await getSyncQueueCount('A')
    expect(page).not.toHaveBeenCalled()
    late.resolve(ok)
    await Promise.all([flush, pull])
    expect(page).toHaveBeenCalled()
  })
})

it('A3: reconciles an ignored stale edit with the newer server tombstone', async () => {
  await ready()
  const edited = { ...task, updated_at: '2026-12-01T12:30:00+02:00' }
  const deletedAt = '2026-12-01T11:00:00Z'
  const tombstone = { ...serverTask('A'), updated_at: deletedAt, deleted_at: deletedAt }
  useSyncStore.getState().setIsOnline(false)
  useTaskStore.setState({ tasks: [edited] })
  syncEngine.enqueueTaskUpsert(edited)
  send.mockImplementation(async (_table, row) => {
    // PostgreSQL BEFORE UPDATE skips a stale upsert (zero returned rows).
    return Date.parse(String(row.updated_at)) < Date.parse(tombstone.updated_at)
      ? { ...ok, data: [] }
      : ok
  })
  page.mockImplementation(async (table, _id, start) => (table === 'tasks' && !start ? [tombstone] : []))
  useSyncStore.getState().setIsOnline(true)
  await syncEngine.syncNow()
  await syncEngine.syncNow()
  expect(send).toHaveBeenCalledOnce()
  expect(useTaskStore.getState().tasks).toEqual([])
  expect(await getSyncQueueCount('A')).toBe(0)
})

it('F7: merges two independent offline completions into one occurrence per series', async () => {
  const original = { ...task, recurrence: 'daily' as const, due_date: '2026-01-01' }
  function complete(id: string) {
    useTaskStore.setState({ tasks: [{ ...original, id }] })
    useTaskStore.getState().toggleTaskComplete(id)
    return useTaskStore.getState().tasks.find((t) => !t.is_completed)!
  }
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 18, 23, 59))
  const device1 = complete(task.id)
  vi.setSystemTime(new Date(2026, 11, 19, 0, 1))
  const device2 = complete(task.id)
  vi.useRealTimers()
  expect(device1.due_date).not.toBe(device2.due_date)
  expect(device1.id).toBe(device2.id)
  expect(complete('unrelated').id).not.toBe(device1.id)
  useTaskStore.setState({ tasks: [device2] })
  page.mockImplementation(async (table, id, start) =>
    table === 'tasks' && !start ? [serverTask(id, device1)] : []
  )
  await ready()
  expect(useTaskStore.getState().tasks.map((t) => t.id)).toEqual([device1.id])
  useTaskStore.getState().toggleTaskComplete(device1.id)
  expect(useTaskStore.getState().tasks[0].id).toBe('repeat:shared-id:2')
})

it('continues after a bad row and keeps it visible after the retry limit', async () => {
  await ready()
  send.mockImplementation(async (_table, row) => (row.id === 'bad' ? bad : ok))
  syncEngine.enqueueTaskUpsert({ ...task, id: 'bad' })
  syncEngine.enqueueTaskUpsert({ ...task, id: 'good' })
  for (let i = 0; i < 4; i++) await syncEngine.flushQueue()
  expect(send.mock.calls.map(([, row]) => row.id)).toEqual(['bad', 'good', 'bad', 'bad'])
  expect(await getAllSyncQueueItems('A')).toMatchObject([{ retryCount: 3, failed: 'invalid row' }])
  expect(useSyncStore.getState()).toMatchObject({ pendingCount: 1, status: 'error' })
})

it('retains failed cloud settings across a cache clear without reporting success', async () => {
  await ready()
  send.mockResolvedValue({ ...bad, status: 500 })
  useSettingsStore.getState().updateCloudSettings({ displayName: 'queued' })
  await syncEngine.syncNow()
  clearUpdateCache()
  expect(useSyncStore.getState()).toMatchObject({ status: 'error', pendingCount: 1 })
  expect(await getAllSyncQueueItems('A')).toMatchObject([{ table: 'user_settings', userId: 'A' }])
})

it('reads all pages, including the last partial page, with a stable offset', async () => {
  const rows = Array.from({ length: 1001 }, (_, i) => serverTask('A', { id: String(i) }))
  page.mockImplementation(async (table, _id, start, end) =>
    table === 'tasks' ? rows.slice(start, end + 1) : []
  )
  await ready()
  expect(page).toHaveBeenCalledWith('tasks', 'A', 1000, 1999)
  expect(useTaskStore.getState().tasks).toHaveLength(rows.length)
})

it('keeps fallback counts, ownership and mutation checks consistent across IDB recovery', async () => {
  const broken = vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(() => {
    throw new DOMException('storage unavailable')
  })
  const first = mutation('A', 'tasks', task.id, taskToDbRow(task))
  const second = mutation('A', 'tasks', task.id, taskToDbRow({ ...task, title: 'next' }))
  await putSyncQueueItem(first)
  await putSyncQueueItem(second)
  expect(await finishQueueAttempt(first)).toBe(false)
  expect(await getSyncQueueCount('A')).toBe(1)
  expect(await getSyncQueueCount('B')).toBe(0)
  broken.mockRestore()
  expect(await getAllSyncQueueItems('A')).toEqual([second])
  expect(await finishQueueAttempt(second)).toBe(true)
  expect(await getSyncQueueCount('A')).toBe(0)
})

it('never assigns an ownerless v1 queue to the next account', async () => {
  window.localStorage.setItem(
    'tmsg-sync-queue-v1',
    JSON.stringify([
      {
        table: 'tasks',
        recordId: task.id,
        queueKey: 'tasks:' + task.id,
        payload: taskToDbRow(task),
      },
    ])
  )
  await migrateLegacyQueue(null)
  await migrateLegacyQueue('B')
  expect(await getSyncQueueCount('B')).toBe(0)
  expect(await getSyncQueueCount('unassigned')).toBe(1)
})

it('only syncs after the last persisted store finishes hydration', async () => {
  const gate = deferred<void>()
  const persist = useTaskStore.persist
  vi.spyOn(persist, 'hasHydrated').mockReturnValue(false)
  const watched = vi.spyOn(persist, 'onFinishHydration').mockImplementation((done) => {
    void gate.promise.then(() => done(useTaskStore.getState()))
    return vi.fn()
  })
  cleanup = bootstrapSync()
  await waitFor(() => expect(watched).toHaveBeenCalled())
  expect(client.from).not.toHaveBeenCalled()
  expect(useSyncStore.getState().authInitialized).toBe(false)
  gate.resolve()
  await ready()
})

it('removes untouched v1 examples and preserves edited tasks and their parent', async () => {
  useTaskStore.setState({
    projects: [
      {
        id: 'proj-work',
        name: 'Work',
        icon: 'folder',
        color: '#112233',
        order: 0,
        created_at: stamp,
        updated_at: stamp,
      },
    ],
    tasks: [
      { ...task, id: 'task-sample-1' },
      { ...task, id: 'task-sample-2', project_id: 'proj-work', updated_at: '2026-12-02T00:00:00Z' },
    ],
  })
  useHabitsStore.setState({
    habits: [
      {
        id: 'habit-water',
        name: 'Water',
        color: '#112233',
        icon: 'droplets',
        daily_goal: 1,
        unit: 'times',
        logs: {},
        order: 0,
        created_at: stamp,
        updated_at: stamp,
      },
    ],
  })
  await ready()
  expect(send.mock.calls.map(([, row]) => row.id)).toEqual(['proj-work', 'task-sample-2'])
  expect(useHabitsStore.getState().habits).toEqual([])
})

it.each(['deleteProject', 'removeRemoteProject'] as const)(
  'clears the default project on %s',
  (remove) => {
    const project = { id: 'p', name: 'Inbox', icon: 'folder' as const, color: '#123456', order: 0 }
    useTaskStore.setState({ projects: [project] })
    useSettingsStore.getState().updateCloudSettings({ defaultProjectId: project.id })
    useTaskStore.getState()[remove](project.id)
    expect(useSettingsStore.getState().cloud.defaultProjectId).toBeNull()
  }
)

it('keeps the SDK session visible on sign-out failure instead of pretending to log out', async () => {
  await ready()
  client.auth.signOut.mockResolvedValue({ error: { message: 'sign-out failed' } })
  expect(await syncEngine.signOut()).toBe(false)
  expect(useSyncStore.getState()).toMatchObject({
    user: { id: 'A' },
    status: 'error',
    lastError: 'sign-out failed',
    authInitialized: true,
  })
})

it('replays only the returning owner’s pending edits while offline', async () => {
  await ready()
  useSyncStore.getState().setIsOnline(false)
  syncEngine.enqueueTaskUpsert({ ...task, title: 'offline A', updated_at: '2026-12-02T00:00:00Z' })
  expect(await syncEngine.signOut()).toBe(true)
  changeAccount('B')
  await waitFor(() => expect(useSyncStore.getState().user?.id).toBe('B'))
  expect(useTaskStore.getState().tasks.some((t) => t.title === 'offline A')).toBe(false)
  changeAccount('A')
  await waitFor(() => expect(useSyncStore.getState().user?.id).toBe('A'))
  expect(useTaskStore.getState().tasks.some((t) => t.title === 'offline A')).toBe(true)
  expect(useSyncStore.getState()).toMatchObject({ status: 'offline', pendingCount: 1 })
})

it('does not replay a superseded IDB copy after acknowledging a fallback edit', async () => {
  const first = mutation('A', 'tasks', task.id, taskToDbRow(task))
  const second = mutation('A', 'tasks', task.id, taskToDbRow({ ...task, title: 'next' }))
  await putSyncQueueItem(first)
  const broken = vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(() => {
    throw new DOMException('storage unavailable')
  })
  await putSyncQueueItem(second)
  expect(await finishQueueAttempt(second)).toBe(true)
  expect(await getSyncQueueCount('A')).toBe(0)
  broken.mockRestore()
  expect(await getSyncQueueCount('A')).toBe(0)
})

it('preserves local organizer records at first login and clears them on account switch', async () => {
  useSyncStore.setState({ localOnlyMode: true })
  const settings = useSettingsStore.getState()
  settings.updateCloudSettings({ mobile: { ...settings.cloud.mobile, tags: ['from-local'] } })
  await ready()
  expect(useSettingsStore.getState().cloud.mobile.tags).toEqual(['from-local'])
  changeAccount('B')
  await ready('B')
  expect(useSettingsStore.getState().cloud.mobile.tags).toEqual([])
})
