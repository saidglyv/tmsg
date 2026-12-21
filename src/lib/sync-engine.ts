import { mergeOrganizer } from './mobile-model'
import type { RealtimeChannel, Session } from '@supabase/supabase-js'
import { getDictionary } from '@/i18n'
import {
  adoptLocalFiles,
  clearAllIdbStores,
  enqueueMissingItems,
  finishQueueAttempt,
  idbStorage,
  getSyncQueueItem,
  makeQueueKey,
  migrateLegacyQueue,
  getAllSyncQueueItems,
  getSyncQueueCount,
  putSyncQueueItem,
} from '@/lib/idb-storage'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import {
  focusSessionToDbRow,
  habitLogToDbRow,
  habitToDbRow,
  makeHabitLogId,
  projectToDbRow,
  taskToDbRow,
} from '@/lib/sync-mappers'
import { collectLocalChanges, mutation } from '@/lib/sync-reconcile'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useSyncStore } from '@/stores/useSyncStore'
import type {
  CloudSettings,
  DbFocusSessionRow,
  DbHabitLogRow,
  DbHabitRow,
  DbProjectRow,
  DbTaskRow,
  DbUserSettingsRow,
  FocusSession,
  Habit,
  Project,
  SyncQueueItem,
  SyncRowWithoutUser,
  SyncTableName,
  Task,
} from '@/types'

export interface RemoteDataset {
  projects: DbProjectRow[]
  tasks: DbTaskRow[]
  habits: DbHabitRow[]
  habitLogs: DbHabitLogRow[]
  focusSessions: DbFocusSessionRow[]
  userSettings: DbUserSettingsRow | null
}

export interface LocalSnapshot {
  projects: Project[]
  tasks: Task[]
  habits: Habit[]
  focusSessions: FocusSession[]
}

export interface SyncStoreAdapter {
  whenHydrated: () => Promise<void>
  prepareLocalForCloudMerge: (remote: RemoteDataset) => LocalSnapshot
  resetLocalWorkspaceForAccountSwitch: () => void
  mergeRemoteDataset: (remote: RemoteDataset, pendingKeys: ReadonlySet<string>) => void
  applyRemoteProject: (row: DbProjectRow | null, deletedId?: string) => void
  applyRemoteTask: (row: DbTaskRow | null, deletedId?: string) => void
  applyRemoteHabit: (row: DbHabitRow | null, deletedId?: string) => void
  applyRemoteHabitLog: (row: DbHabitLogRow | null, deletedId?: string) => void
  applyRemoteFocusSession: (row: DbFocusSessionRow | null, deletedId?: string) => void
  applyRemoteSettings: (row: DbUserSettingsRow) => void
}

const TABLE_PRIORITY: Readonly<Record<SyncTableName, number>> = {
  projects: 0,
  tasks: 1,
  habits: 2,
  habit_logs: 3,
  focus_sessions: 4,
  user_settings: 5,
}

const LAST_SYNCED_USER_ID_KEY = 'tmsg-last-user-id-v1'

function isLikelyNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true
  if (err instanceof TypeError) return true
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = String((err as { message: unknown }).message).toLowerCase()
    return (
      msg.includes('failed to fetch') ||
      msg.includes('network') ||
      msg.includes('load failed') ||
      msg.includes('fetch') ||
      msg.includes('offline') ||
      msg.includes('timeout')
    )
  }
  return false
}

function extractErrorMessage(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'message' in err) {
    return String((err as { message: unknown }).message)
  }
  return 'Sync error'
}

export function localizeAuthError(message: string): string {
  const dict = getDictionary(useSettingsStore.getState().cloud.language)
  const lower = message.toLowerCase()
  if (lower.includes('invalid login credentials')) {
    return dict.auth.invalidCredentials
  }
  if (lower.includes('email not confirmed')) {
    return dict.auth.emailNotConfirmed
  }
  if (lower.includes('user already registered')) {
    return dict.auth.userAlreadyExists
  }
  if (lower.includes('password should be at least')) {
    return dict.auth.shortPassword
  }
  if (lower.includes('unable to validate email') || lower.includes('invalid format')) {
    return dict.auth.invalidEmail
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return dict.auth.rateLimited
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return dict.auth.networkError
  }
  return message
}

function byPriority(a: SyncQueueItem, b: SyncQueueItem): number {
  return (
    TABLE_PRIORITY[a.table] - TABLE_PRIORITY[b.table] ||
    Date.parse(a.updatedAt) - Date.parse(b.updatedAt)
  )
}

async function loadRows<T>(scope: SessionScope, table: SyncTableName): Promise<T[]> {
  const rows: T[] = []
  if (!supabase) return rows
  // Advance by the actual response length, even on projects with a smaller API cap.
  while (!scope.signal.aborted) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .eq('user_id', scope.userId)
      .order('id')
      .range(rows.length, rows.length + 999)
      .abortSignal(scope.signal)
    if (error) throw error
    if (!data.length) break
    rows.push(...(data as T[]))
  }
  return rows
}

interface SessionScope {
  userId: string
  signal: AbortSignal
  needsPull?: boolean
  adoptingLocal?: boolean
}

class OfflineSyncEngine {
  private adapter: SyncStoreAdapter | null = null
  private scope: SessionScope | null = null
  private epoch = new AbortController()
  private realtimeChannel: RealtimeChannel | null = null
  private inFlightFlushPromise: Promise<boolean> | null = null
  private fullSync: Promise<void> | null = null
  private flushTimer: number | null = null
  private initialized = false
  private signingOut = false
  private owner: string | null = null

  registerAdapter(adapter: SyncStoreAdapter): void {
    this.adapter = adapter
  }

  private invalidate(): AbortSignal {
    this.epoch.abort()
    this.epoch = new AbortController()
    this.scope = null
    this.signingOut = false
    this.inFlightFlushPromise = null
    this.fullSync = null
    if (this.flushTimer !== null) window.clearTimeout(this.flushTimer)
    this.flushTimer = null
    if (this.realtimeChannel && supabase) {
      void supabase.removeChannel(this.realtimeChannel)
      this.realtimeChannel = null
    }
    return this.epoch.signal
  }

  init(): () => void {
    if (this.initialized) return () => {}
    this.initialized = true
    this.owner = null
    const state = useSyncStore.getState()
    const online = () => {
      state.setIsOnline(true)
      void this.syncNow()
    }
    const offline = () => {
      state.setIsOnline(false)
      if (this.scope) state.setStatus('offline')
    }
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)

    let unsubscribe: (() => void) | undefined
    let disposed = false
    if (isSupabaseConfigured && supabase) {
      const initial = this.epoch.signal
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        if (disposed || (this.signingOut && (!session || session.user.id === this.owner))) return
        void this.applySession(session)
      })
      unsubscribe = () => data.subscription.unsubscribe()
      void supabase.auth
        .getSession()
        .then(({ data, error }) => {
          if (initial.aborted) return
          if (error) throw error
          return this.applySession(data.session)
        })
        .catch((error) => {
          if (!initial.aborted) {
            state.setAuthInitialized(true)
            this.reportError(error)
          }
        })
    } else {
      state.setAuthInitialized(true)
      state.setStatus('local')
    }

    return () => {
      disposed = true
      unsubscribe?.()
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
      this.invalidate()
      this.initialized = false
    }
  }

  private async applySession(session: Session | null): Promise<void> {
    const state = useSyncStore.getState()
    const userId = session?.user.id ?? null
    const name = session?.user.user_metadata?.display_name
    const displayName = typeof name === 'string' ? name : undefined
    const user = userId ? { id: userId, email: session?.user.email ?? '', displayName } : null
    if (user && this.scope?.userId === user.id) {
      state.setUser(user)
      return
    }

    const signal = this.invalidate()
    state.setAuthInitialized(false)
    state.setUser(null)
    state.setPendingCount(0)
    state.setLastError(null)
    state.setLastSyncedAt(null)
    try {
      await this.adapter?.whenHydrated()
      if (signal.aborted) return
      // Read the old localStorage marker as well as the durable IDB copy.
      const owner = this.owner ?? ((await idbStorage.getItem(LAST_SYNCED_USER_ID_KEY)) || null)
      if (signal.aborted) return
      this.owner = owner
      await migrateLegacyQueue(owner)
      if (signal.aborted) return
      const pending = userId ? await getAllSyncQueueItems(userId) : []
      if (signal.aborted) return

      const adoptingLocal = !this.owner && !!userId && state.localOnlyMode
      if (adoptingLocal && userId) {
        await adoptLocalFiles(userId)
        if (signal.aborted) return
      }
      if (this.owner !== userId) {
        const settings = useSettingsStore.getState()
        settings.resetCloudSettings(displayName, adoptingLocal ? settings.cloud.mobile : undefined)
        if (this.owner) this.adapter?.resetLocalWorkspaceForAccountSwitch()
        this.owner = userId
        await idbStorage.setItem(LAST_SYNCED_USER_ID_KEY, userId ?? '')
        if (signal.aborted) return
      }
      if (userId) {
        const scope: SessionScope = { userId, signal, adoptingLocal }
        this.scope = scope
        // Replay unacknowledged edits on this device even if the network is down.
        for (const item of pending.sort(byPriority)) {
          this.applyRow(item.table, { ...item.payload, user_id: userId }, item.recordId)
        }
        state.setPendingCount(pending.length)
        state.setUser(user)
        this.subscribeRealtime(scope)
        void this.syncNow()
      }
      state.setAuthInitialized(true)
    } catch (error) {
      if (signal.aborted) return
      if (this.owner && this.owner !== userId) {
        useSettingsStore.getState().resetCloudSettings()
        this.adapter?.resetLocalWorkspaceForAccountSwitch()
      }
      state.setAuthInitialized(true)
      this.reportError(error)
    }
  }

  private reportError(error: unknown): void {
    const state = useSyncStore.getState()
    state.setLastError(extractErrorMessage(error))
    state.setStatus(isLikelyNetworkError(error) ? 'offline' : 'error')
  }

  async signInWithPassword(email: string, password: string): Promise<{ error: string | null }> {
    const dict = getDictionary(useSettingsStore.getState().cloud.language)
    if (!supabase) {
      return { error: dict.auth.notConfigured }
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (error) {
      return { error: localizeAuthError(error.message) }
    }
    return { error: null }
  }

  async signUpWithPassword(
    email: string,
    password: string
  ): Promise<{ error: string | null; needsEmailConfirmation: boolean }> {
    const dict = getDictionary(useSettingsStore.getState().cloud.language)
    if (!supabase) {
      return { error: dict.auth.notConfigured, needsEmailConfirmation: false }
    }
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    })
    if (error) {
      return { error: localizeAuthError(error.message), needsEmailConfirmation: false }
    }
    return {
      error: null,
      needsEmailConfirmation: data.session === null,
    }
  }

  async updateProfileDisplayName(displayName: string): Promise<{ error: string | null }> {
    const trimmed = displayName.trim()
    useSettingsStore.getState().updateCloudSettings({ displayName: trimmed })
    if (!supabase || !this.scope) {
      return { error: null }
    }
    const { signal } = this.scope
    const { error } = await supabase.auth.updateUser({
      data: { display_name: trimmed },
    })
    if (error) {
      return { error: localizeAuthError(error.message) }
    }
    const current = useSyncStore.getState().user
    if (!signal.aborted && current) {
      useSyncStore.getState().setUser({ ...current, displayName: trimmed })
    }
    return { error: null }
  }

  async updateUserPassword(newPassword: string): Promise<{ error: string | null }> {
    const dict = getDictionary(useSettingsStore.getState().cloud.language)
    if (!supabase || !this.scope) {
      return { error: dict.auth.notConfigured }
    }
    if (newPassword.length < 6) {
      return { error: dict.auth.shortPassword }
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    if (error) {
      return { error: localizeAuthError(error.message) }
    }
    return { error: null }
  }

  async signOut(): Promise<boolean> {
    const scope = this.scope
    if (!scope || !supabase || this.signingOut) return false
    const state = useSyncStore.getState()
    try {
      const count = await getSyncQueueCount(scope.userId)
      if (scope.signal.aborted) return false
      const dict = getDictionary(useSettingsStore.getState().cloud.language)
      if (count && !window.confirm(dict.sync.confirmSignOut)) return false
    } catch (error) {
      if (!scope.signal.aborted) this.reportError(error)
      return false
    }

    const signal = this.invalidate()
    this.signingOut = true
    state.setAuthInitialized(false)
    try {
      const { error } = await supabase.auth.signOut({ scope: 'global' }).catch((error) => ({ error }))
      if (signal.aborted) return false
      if (error) {
        // The SDK removes local credentials before attempting remote revocation
        // with scope=local. Even this call can still return a network error.
        const local = await supabase.auth.signOut({ scope: 'local' }).catch((error) => ({ error }))
        if (signal.aborted) return false
        if (local.error) {
          const check = await supabase.auth.getSession()
          if (signal.aborted) return false
          if (check.error || check.data.session) throw local.error
        }
      }
      state.setLocalOnlyMode(true)
      await this.applySession(null)
      return !this.scope && this.owner === null
    } catch (error) {
      if (!signal.aborted) {
        this.signingOut = false
        this.scope = { userId: scope.userId, signal }
        this.subscribeRealtime(this.scope)
        state.setAuthInitialized(true)
        this.reportError(error)
      }
      return false
    }
  }

  async wipeLocalWorkspace(): Promise<boolean> {
    if (this.scope && !(await this.signOut())) return false
    const signal = this.epoch.signal
    await clearAllIdbStores()
    if (signal.aborted) return false
    useSettingsStore.getState().resetFactorySettings(true)
    this.adapter?.resetLocalWorkspaceForAccountSwitch()
    useSyncStore.getState().setLocalOnlyMode(true)
    return true
  }

  scheduleSettingsPush(settings: CloudSettings, updatedAt: string): void {
    if (this.scope) {
      this.enqueue('user_settings', this.scope.userId, { settings, updated_at: updatedAt })
    }
  }

  private enqueue(table: SyncTableName, recordId: string, payload: SyncRowWithoutUser): void {
    const scope = this.scope
    if (!scope) return
    const state = useSyncStore.getState()
    state.setStatus(state.isOnline ? 'syncing' : 'offline')
    void putSyncQueueItem(mutation(scope.userId, table, recordId, payload))
      .then(() => getSyncQueueCount(scope.userId))
      .then((count) => {
        if (scope.signal.aborted) return
        state.setPendingCount(count)
        if (count) this.scheduleFlush(scope)
      })
      .catch((error) => {
        if (!scope.signal.aborted) this.reportError(error)
      })
  }

  enqueueProjectUpsert(project: Project): void {
    const row = projectToDbRow(project, null)
    this.enqueue('projects', project.id, row)
  }

  enqueueProjectDelete(project: Project, deletedAt: string): void {
    const row = projectToDbRow(project, deletedAt)
    this.enqueue('projects', project.id, row)
  }

  enqueueTaskUpsert(task: Task): void {
    const row = taskToDbRow(task, null)
    this.enqueue('tasks', task.id, row)
  }

  enqueueTaskDelete(task: Task, deletedAt: string): void {
    const row = taskToDbRow(task, deletedAt)
    this.enqueue('tasks', task.id, row)
  }

  enqueueHabitUpsert(habit: Habit): void {
    const row = habitToDbRow(habit, null)
    this.enqueue('habits', habit.id, row)
  }

  enqueueHabitDelete(habit: Habit, deletedAt: string): void {
    const row = habitToDbRow(habit, deletedAt)
    this.enqueue('habits', habit.id, row)
  }

  enqueueHabitLogUpsert(habitId: string, logDate: string, count: number, updatedAt: string): void {
    const deletedAt = count <= 0 ? updatedAt : null
    const row = habitLogToDbRow(habitId, logDate, count, updatedAt, deletedAt)
    this.enqueue('habit_logs', makeHabitLogId(habitId, logDate), row)
  }

  enqueueFocusSessionUpsert(session: FocusSession): void {
    const row = focusSessionToDbRow(session, null)
    this.enqueue('focus_sessions', session.id, row)
  }

  enqueueFocusSessionDelete(session: FocusSession, deletedAt: string): void {
    const row = focusSessionToDbRow(session, deletedAt)
    this.enqueue('focus_sessions', session.id, row)
  }

  private scheduleFlush(scope: SessionScope, delay = 250): void {
    if (scope.signal.aborted || !useSyncStore.getState().isOnline) return
    if (this.flushTimer !== null) window.clearTimeout(this.flushTimer)
    this.flushTimer = window.setTimeout(() => {
      this.flushTimer = null
      if (scope.signal.aborted) return
      if (this.fullSync) {
        this.scheduleFlush(scope, delay)
        return
      }
      if (scope.needsPull) void this.syncNow()
      else void this.flushQueue()
    }, delay)
  }

  flushQueue(): Promise<boolean> {
    const scope = this.scope
    if (!scope || !useSyncStore.getState().isOnline) return Promise.resolve(false)
    if (this.inFlightFlushPromise) return this.inFlightFlushPromise
    if (this.flushTimer !== null) window.clearTimeout(this.flushTimer)
    this.flushTimer = null
    const flight = this.sendQueuedChanges(scope)
      .catch((error) => {
        if (!scope.signal.aborted) this.reportError(error)
        return false
      })
      .then((success) => {
        if (scope.signal.aborted) return false
        this.inFlightFlushPromise = null
        if (success && scope.needsPull && !this.fullSync) void this.syncNow()
        return success
      })
    this.inFlightFlushPromise = flight
    return flight
  }

  private async sendQueuedChanges(scope: SessionScope): Promise<boolean> {
    if (!supabase) return false
    const { userId, signal } = scope
    const items = await getAllSyncQueueItems(userId)
    if (signal.aborted) return false
    const state = useSyncStore.getState()
    state.setPendingCount(items.length)
    if (items.length) state.setStatus('syncing')
    let failure: unknown
    for (const item of items.sort(byPriority)) {
      if (signal.aborted) return false
      if (item.failed) continue
      const onConflict = item.table === 'user_settings' ? 'user_id' : 'user_id,id'
      try {
        const { error, status, data } = await supabase
          .from(item.table)
          .upsert({ ...item.payload, user_id: userId }, { onConflict })
          .select('updated_at')
          .abortSignal(signal)
        if (signal.aborted) return false
        if (error) {
          const permanent = status >= 400 && status < 500 && ![401, 408, 429].includes(status)
          if (await finishQueueAttempt(item, { message: error.message, permanent })) {
            failure = error
          }
          if (!permanent) break
          continue
        }
        // BEFORE UPDATE returns NULL for a stale write. Pull the winning row.
        if (data?.length === 0) scope.needsPull = true
        await finishQueueAttempt(item)
      } catch (error) {
        if (signal.aborted) return false
        await finishQueueAttempt(item, { message: extractErrorMessage(error), permanent: false })
        failure = error
        break
      }
    }
    if (signal.aborted) return false
    const remaining = await getAllSyncQueueItems(userId)
    if (signal.aborted) return false
    state.setPendingCount(remaining.length)
    const failed = remaining.find((item) => item.failed)
    if (failure || failed) this.reportError(failure ?? { message: failed?.failed })
    const retryable = remaining.some((item) => !item.failed)
    if (retryable) {
      this.scheduleFlush(scope, failure ? 3000 : 250)
    }
    if (!remaining.length && !this.fullSync && !scope.needsPull) this.markSynced()
    return !failure || !retryable
  }

  private markSynced(): void {
    const state = useSyncStore.getState()
    if (state.pendingCount || !state.isOnline) return
    state.setLastSyncedAt(new Date().toISOString())
    state.setLastError(null)
    state.setStatus('synced')
  }

  syncNow(): Promise<void> {
    const scope = this.scope
    if (!scope || !useSyncStore.getState().isOnline) return Promise.resolve()
    if (this.fullSync) return this.fullSync
    const sync = this.synchronize(scope)
      .catch((error) => {
        if (!scope.signal.aborted) this.reportError(error)
      })
      .finally(() => {
        if (scope.signal.aborted) return
        this.fullSync = null
      })
    this.fullSync = sync
    return sync
  }

  private async synchronize(scope: SessionScope): Promise<void> {
    if (!supabase || !this.adapter) return
    const { userId, signal } = scope
    const state = useSyncStore.getState()
    state.setStatus('syncing')
    scope.needsPull = true
    if (!(await this.flushQueue()) || signal.aborted) return

    const [projects, tasks, habits, habitLogs, focusSessions, settings] = await Promise.all([
      loadRows<DbProjectRow>(scope, 'projects'),
      loadRows<DbTaskRow>(scope, 'tasks'),
      loadRows<DbHabitRow>(scope, 'habits'),
      loadRows<DbHabitLogRow>(scope, 'habit_logs'),
      loadRows<DbFocusSessionRow>(scope, 'focus_sessions'),
      supabase.from('user_settings').select('*').eq('user_id', userId).abortSignal(signal).maybeSingle(),
    ])
    if (signal.aborted) return
    if (settings.error) throw settings.error
    const remote: RemoteDataset = {
      projects,
      tasks,
      habits,
      habitLogs,
      focusSessions,
      userSettings: settings.data,
    }
    const queued = await getAllSyncQueueItems(userId)
    if (signal.aborted) return
    const pending = new Set(queued.map((item) => `${item.table}:${item.recordId}`))
    const local = this.adapter.prepareLocalForCloudMerge(remote)
    const changes = collectLocalChanges(userId, local, remote)
    if (!pending.has(`user_settings:${userId}`)) {
      const { cloud, cloudUpdatedAt } = useSettingsStore.getState()
      const row = remote.userSettings
      if (row && (!cloudUpdatedAt || Date.parse(row.updated_at) >= Date.parse(cloudUpdatedAt))) {
        this.adapter.applyRemoteSettings(row)
        if (scope.adoptingLocal) {
          const state = useSettingsStore.getState()
          const merged = mergeOrganizer(cloud.mobile, state.cloud.mobile)
          if (JSON.stringify(merged) !== JSON.stringify(state.cloud.mobile))
            state.updateCloudSettings({ mobile: merged })
        }
      } else {
        changes.push(
          mutation(userId, 'user_settings', userId, {
            settings: cloud,
            updated_at: cloudUpdatedAt ?? new Date().toISOString(),
          })
        )
      }
    }
    scope.adoptingLocal = false
    this.adapter.mergeRemoteDataset(remote, pending)
    await enqueueMissingItems(changes)
    if (signal.aborted) return
    scope.needsPull = false
    if (!(await this.flushQueue()) || signal.aborted) return
    if (scope.needsPull) this.scheduleFlush(scope)
    else this.markSynced()
  }

  private subscribeRealtime(scope: SessionScope): void {
    if (!supabase) return
    const { userId, signal } = scope
    const channel = supabase.channel(`tmsg-sync-${userId}`)
    const filter = `user_id=eq.${userId}`
    for (const table of Object.keys(TABLE_PRIORITY) as SyncTableName[]) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter }, (event) => {
        if (signal.aborted) return
        const removed = event.eventType === 'DELETE'
        const row = removed ? event.old : event.new
        if (!('user_id' in row) || row.user_id !== userId) return
        const id = table === 'user_settings' ? userId : 'id' in row ? row.id : null
        if (typeof id !== 'string') return
        void getSyncQueueItem(makeQueueKey(userId, table, id))
          .then((pending) => {
            if (signal.aborted || pending) return
            this.applyRow(table, removed ? null : row, id)
          })
          .catch((error) => {
            if (!signal.aborted) this.reportError(error)
          })
      })
    }
    // SUBSCRIBED only confirms transport connectivity.
    this.realtimeChannel = channel.subscribe()
  }

  private applyRow(table: SyncTableName, row: unknown, id: string): void {
    const adapter = this.adapter
    if (!adapter) return
    switch (table) {
      case 'projects':
        return adapter.applyRemoteProject(row as DbProjectRow | null, id)
      case 'tasks':
        return adapter.applyRemoteTask(row as DbTaskRow | null, id)
      case 'habits':
        return adapter.applyRemoteHabit(row as DbHabitRow | null, id)
      case 'habit_logs':
        return adapter.applyRemoteHabitLog(row as DbHabitLogRow | null, id)
      case 'focus_sessions':
        return adapter.applyRemoteFocusSession(row as DbFocusSessionRow | null, id)
      case 'user_settings':
        if (row) adapter.applyRemoteSettings(row as DbUserSettingsRow)
    }
  }
}

export const syncEngine = new OfflineSyncEngine()
