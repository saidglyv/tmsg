import type {
  RealtimeChannel,
  RealtimePostgresChangesPayload,
  Session,
} from '@supabase/supabase-js'
import { getDictionary } from '@/i18n'
import {
  clearAllIdbStores,
  clearSyncQueue,
  getAllSyncQueueItems,
  getSyncQueueCount,
  putSyncQueueItem,
  removeSyncQueueItemIfUnchanged,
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
import { SEED_EPOCH_ISO } from '@/lib/utils'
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
  SyncOperation,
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
  isHydrated: () => boolean
  getLocalSnapshot: () => LocalSnapshot
  prepareLocalForCloudMerge: (remote: RemoteDataset) => LocalSnapshot
  resetLocalWorkspaceForAccountSwitch: () => void
  mergeRemoteDataset: (
    remote: RemoteDataset,
    pendingKeys: ReadonlySet<string>
  ) => void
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
}

const LAST_SYNCED_USER_ID_KEY = 'tmsg-last-user-id-v1'

function readLastSyncedUserId(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(LAST_SYNCED_USER_ID_KEY)
  } catch {
    return null
  }
}

function writeLastSyncedUserId(userId: string | null): void {
  if (typeof window === 'undefined') return
  try {
    if (userId) {
      window.localStorage.setItem(LAST_SYNCED_USER_ID_KEY, userId)
    } else {
      window.localStorage.removeItem(LAST_SYNCED_USER_ID_KEY)
    }
  } catch {
    // Ignore restricted storage errors
  }
}

function makeQueueKey(table: SyncTableName, recordId: string): string {
  return `${table}:${recordId}`
}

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

class OfflineSyncEngine {
  private adapter: SyncStoreAdapter | null = null
  private userId: string | null = null
  private realtimeChannel: RealtimeChannel | null = null
  private isFlushing = false
  private flushScheduledTimer: number | null = null
  private flushAgainAfterCurrent = false
  private settingsPushTimer: number | null = null
  private pendingSettingsPayload: { settings: CloudSettings; updatedAt: string } | null = null
  private isSyncingFull = false
  private initialized = false
  private authUnsubscribe: (() => void) | null = null

  registerAdapter(adapter: SyncStoreAdapter): void {
    this.adapter = adapter
  }

  init(): () => void {
    if (this.initialized) {
      return () => {}
    }
    this.initialized = true

    const handleOnline = () => {
      useSyncStore.getState().setIsOnline(true)
      if (this.userId && supabase) {
        void this.syncNow()
      }
    }

    const handleOffline = () => {
      useSyncStore.getState().setIsOnline(false)
      if (this.userId) {
        useSyncStore.getState().setStatus('offline')
      }
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline)
      window.addEventListener('offline', handleOffline)
    }

    void this.refreshPendingCount()

    if (!isSupabaseConfigured || !supabase) {
      useSyncStore.getState().setAuthInitialized(true)
      useSyncStore.getState().setStatus('local')
      return () => {
        if (typeof window !== 'undefined') {
          window.removeEventListener('online', handleOnline)
          window.removeEventListener('offline', handleOffline)
        }
        this.initialized = false
      }
    }

    const client = supabase

    const applySession = (session: Session | null) => {
      const nextUserId = session?.user?.id ?? null
      const nextEmail = session?.user?.email ?? ''
      const metaName =
        typeof session?.user?.user_metadata?.display_name === 'string'
          ? session.user.user_metadata.display_name
          : undefined

      const changedUser = this.userId !== nextUserId
      const prevPersistedUserId = readLastSyncedUserId()
      this.userId = nextUserId

      if (nextUserId) {
        if (prevPersistedUserId && prevPersistedUserId !== nextUserId) {
          void clearSyncQueue()
          this.adapter?.resetLocalWorkspaceForAccountSwitch()
        }
        writeLastSyncedUserId(nextUserId)
        useSyncStore.getState().setUser({
          id: nextUserId,
          email: nextEmail,
          displayName: metaName,
        })
        if (metaName && !useSettingsStore.getState().cloud.displayName) {
          useSettingsStore.getState().applyRemoteCloudSettings(
            { displayName: metaName },
            new Date(0).toISOString()
          )
        }
        if (changedUser) {
          this.subscribeRealtime(nextUserId)
          void this.waitForHydrationAndSync()
        }
      } else {
        this.unsubscribeRealtime()
        useSyncStore.getState().setUser(null)
      }
    }

    void client.auth
      .getSession()
      .then(({ data }) => {
        applySession(data.session)
      })
      .catch(() => {
        // Keep offline/local usable even if auth check fails offline
      })
      .finally(() => {
        useSyncStore.getState().setAuthInitialized(true)
      })

    const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
      applySession(session)
    })

    this.authUnsubscribe = () => {
      authListener.subscription.unsubscribe()
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline)
        window.removeEventListener('offline', handleOffline)
      }
      this.unsubscribeRealtime()
      this.authUnsubscribe?.()
      this.authUnsubscribe = null
      if (this.flushScheduledTimer !== null) {
        window.clearTimeout(this.flushScheduledTimer)
        this.flushScheduledTimer = null
      }
      if (this.settingsPushTimer !== null) {
        window.clearTimeout(this.settingsPushTimer)
        this.settingsPushTimer = null
      }
      this.initialized = false
    }
  }

  private async waitForHydrationAndSync(): Promise<void> {
    const start = Date.now()
    while (this.adapter && !this.adapter.isHydrated() && Date.now() - start < 4000) {
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 60)
      })
    }
    await this.syncNow()
  }

  private async refreshPendingCount(): Promise<number> {
    const count = await getSyncQueueCount()
    useSyncStore.getState().setPendingCount(count)
    return count
  }

  async signInWithPassword(
    email: string,
    password: string
  ): Promise<{ error: string | null }> {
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
    if (!supabase || !this.userId) {
      return { error: null }
    }
    const { error } = await supabase.auth.updateUser({
      data: { display_name: trimmed },
    })
    if (error) {
      return { error: localizeAuthError(error.message) }
    }
    const current = useSyncStore.getState().user
    if (current) {
      useSyncStore.getState().setUser({ ...current, displayName: trimmed })
    }
    return { error: null }
  }

  async updateUserPassword(newPassword: string): Promise<{ error: string | null }> {
    const dict = getDictionary(useSettingsStore.getState().cloud.language)
    if (!supabase || !this.userId) {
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

  async signOut(): Promise<void> {
    this.unsubscribeRealtime()
    this.userId = null
    this.pendingSettingsPayload = null
    writeLastSyncedUserId(null)
    if (supabase) {
      await supabase.auth.signOut().catch(() => {
        // Ignore network errors when signing out locally
      })
    }
    await clearSyncQueue()
    this.adapter?.resetLocalWorkspaceForAccountSwitch()
    useSyncStore.getState().setPendingCount(0)
    useSyncStore.getState().setLastError(null)
    useSyncStore.getState().setLastSyncedAt(null)
    useSyncStore.getState().setUser(null)
    useSyncStore.getState().setLocalOnlyMode(true)
  }

  async wipeLocalWorkspace(): Promise<void> {
    this.unsubscribeRealtime()
    this.userId = null
    this.pendingSettingsPayload = null
    if (supabase) {
      await supabase.auth.signOut().catch(() => {
        // Ignore network errors when wiping locally
      })
    }
    await clearAllIdbStores()
    useSettingsStore.getState().resetFactorySettings()
    this.adapter?.resetLocalWorkspaceForAccountSwitch()
    useSyncStore.getState().setPendingCount(0)
    useSyncStore.getState().setLastError(null)
    useSyncStore.getState().setLastSyncedAt(null)
    useSyncStore.getState().setUser(null)
    useSyncStore.getState().setLocalOnlyMode(true)
  }

  scheduleSettingsPush(settings: CloudSettings, updatedAt: string): void {
    if (!this.userId || !supabase) return
    this.pendingSettingsPayload = { settings, updatedAt }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return
    }

    if (this.settingsPushTimer !== null) {
      window.clearTimeout(this.settingsPushTimer)
    }
    this.settingsPushTimer = window.setTimeout(() => {
      this.settingsPushTimer = null
      void this.flushPendingSettings()
    }, 350)
  }

  private async flushPendingSettings(): Promise<void> {
    if (!supabase || !this.userId || !this.pendingSettingsPayload) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) return

    const snapshot = this.pendingSettingsPayload
    const { error } = await supabase.from('user_settings').upsert(
      {
        user_id: this.userId,
        settings: snapshot.settings,
        updated_at: snapshot.updatedAt,
      },
      { onConflict: 'user_id' }
    )

    if (!error) {
      if (this.pendingSettingsPayload?.updatedAt === snapshot.updatedAt) {
        this.pendingSettingsPayload = null
      }
      useSyncStore.getState().setLastSyncedAt(new Date().toISOString())
    }
  }

  // Coalesces rapid mutations on the same record via deterministic `table:recordId` key.
  private enqueue(
    table: SyncTableName,
    recordId: string,
    operation: SyncOperation,
    payload: SyncRowWithoutUser,
    updatedAt: string
  ): void {
    if (!this.userId || !supabase) return

    const queueItem: SyncQueueItem = {
      queueKey: makeQueueKey(table, recordId),
      table,
      recordId,
      operation,
      payload,
      updatedAt,
      createdAt: new Date().toISOString(),
      retryCount: 0,
    }

    void putSyncQueueItem(queueItem).then(async () => {
      await this.refreshPendingCount()
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        useSyncStore.getState().setIsOnline(false)
        useSyncStore.getState().setStatus('offline')
        return
      }
      this.scheduleFlush()
    })
  }

  enqueueProjectUpsert(project: Project): void {
    const row = projectToDbRow(project, null)
    this.enqueue('projects', project.id, 'upsert', row, row.updated_at)
  }

  enqueueProjectDelete(project: Project, deletedAt: string): void {
    const row = projectToDbRow(project, deletedAt)
    this.enqueue('projects', project.id, 'delete', row, deletedAt)
  }

  enqueueTaskUpsert(task: Task): void {
    const row = taskToDbRow(task, null)
    this.enqueue('tasks', task.id, 'upsert', row, row.updated_at)
  }

  enqueueTaskDelete(task: Task, deletedAt: string): void {
    const row = taskToDbRow(task, deletedAt)
    this.enqueue('tasks', task.id, 'delete', row, deletedAt)
  }

  enqueueHabitUpsert(habit: Habit): void {
    const row = habitToDbRow(habit, null)
    this.enqueue('habits', habit.id, 'upsert', row, row.updated_at)
  }

  enqueueHabitDelete(habit: Habit, deletedAt: string): void {
    const row = habitToDbRow(habit, deletedAt)
    this.enqueue('habits', habit.id, 'delete', row, deletedAt)
  }

  enqueueHabitLogUpsert(
    habitId: string,
    logDate: string,
    count: number,
    updatedAt: string
  ): void {
    const deletedAt = count <= 0 ? updatedAt : null
    const row = habitLogToDbRow(habitId, logDate, count, updatedAt, deletedAt)
    this.enqueue(
      'habit_logs',
      makeHabitLogId(habitId, logDate),
      deletedAt ? 'delete' : 'upsert',
      row,
      updatedAt
    )
  }

  enqueueFocusSessionUpsert(session: FocusSession): void {
    const row = focusSessionToDbRow(session, null)
    this.enqueue('focus_sessions', session.id, 'upsert', row, row.updated_at)
  }

  enqueueFocusSessionDelete(session: FocusSession, deletedAt: string): void {
    const row = focusSessionToDbRow(session, deletedAt)
    this.enqueue('focus_sessions', session.id, 'delete', row, deletedAt)
  }

  private scheduleFlush(delayMs = 250): void {
    if (this.flushScheduledTimer !== null) {
      window.clearTimeout(this.flushScheduledTimer)
    }
    this.flushScheduledTimer = window.setTimeout(() => {
      this.flushScheduledTimer = null
      void this.flushQueue()
    }, delayMs)
  }

  async flushQueue(): Promise<boolean> {
    if (!supabase || !this.userId) return false

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      useSyncStore.getState().setIsOnline(false)
      useSyncStore.getState().setStatus('offline')
      return false
    }

    if (this.isFlushing) {
      this.flushAgainAfterCurrent = true
      return true
    }

    this.isFlushing = true
    const store = useSyncStore.getState()

    try {
      await this.flushPendingSettings()

      const items = await getAllSyncQueueItems()
      if (items.length === 0) {
        store.setPendingCount(0)
        if (store.status !== 'syncing') {
          store.setStatus('synced')
        }
        return true
      }

      store.setStatus('syncing')
      store.setLastError(null)

      const sorted = [...items].sort((a, b) => {
        const tableDiff = TABLE_PRIORITY[a.table] - TABLE_PRIORITY[b.table]
        if (tableDiff !== 0) return tableDiff
        return a.updatedAt.localeCompare(b.updatedAt)
      })

      for (const item of sorted) {
        const rowWithUser: Record<string, unknown> = {
          ...item.payload,
          user_id: this.userId,
        }

        const { error } = await supabase
          .from(item.table)
          .upsert(rowWithUser, { onConflict: 'user_id,id' })

        if (error) {
          if (isLikelyNetworkError(error)) {
            useSyncStore.getState().setStatus('offline')
            useSyncStore.getState().setLastError(
              getDictionary(useSettingsStore.getState().cloud.language).auth.networkError
            )
            return false
          }

          await putSyncQueueItem({
            ...item,
            retryCount: item.retryCount + 1,
          })
          useSyncStore.getState().setStatus('error')
          useSyncStore.getState().setLastError(error.message)
          return false
        }

        await removeSyncQueueItemIfUnchanged(item.queueKey, item.updatedAt)
        await this.refreshPendingCount()
      }

      const remaining = await this.refreshPendingCount()
      if (remaining === 0) {
        useSyncStore.getState().setStatus('synced')
        useSyncStore.getState().setLastSyncedAt(new Date().toISOString())
        useSyncStore.getState().setLastError(null)
      }
      return true
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        useSyncStore.getState().setStatus('offline')
        useSyncStore.getState().setLastError(
          getDictionary(useSettingsStore.getState().cloud.language).auth.networkError
        )
      } else {
        useSyncStore.getState().setStatus('error')
        useSyncStore.getState().setLastError(extractErrorMessage(err))
      }
      return false
    } finally {
      this.isFlushing = false
      if (this.flushAgainAfterCurrent) {
        this.flushAgainAfterCurrent = false
        this.scheduleFlush(100)
      }
    }
  }

  // Flushes local pending mutations first so unsent offline edits win over stale remote state.
  async syncNow(): Promise<void> {
    if (!supabase || !this.userId || !this.adapter) return
    if (this.isSyncingFull) return

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      useSyncStore.getState().setIsOnline(false)
      useSyncStore.getState().setStatus('offline')
      return
    }

    this.isSyncingFull = true
    useSyncStore.getState().setStatus('syncing')
    useSyncStore.getState().setLastError(null)

    try {
      const flushed = await this.flushQueue()
      if (!flushed) return

      const [
        projectsRes,
        tasksRes,
        habitsRes,
        habitLogsRes,
        sessionsRes,
        userSettingsRes,
      ] = await Promise.all([
        supabase.from('projects').select('*').eq('user_id', this.userId),
        supabase.from('tasks').select('*').eq('user_id', this.userId),
        supabase.from('habits').select('*').eq('user_id', this.userId),
        supabase.from('habit_logs').select('*').eq('user_id', this.userId),
        supabase.from('focus_sessions').select('*').eq('user_id', this.userId),
        supabase
          .from('user_settings')
          .select('*')
          .eq('user_id', this.userId)
          .maybeSingle(),
      ])

      const firstError =
        projectsRes.error ??
        tasksRes.error ??
        habitsRes.error ??
        habitLogsRes.error ??
        sessionsRes.error ??
        userSettingsRes.error

      if (firstError) {
        if (isLikelyNetworkError(firstError)) {
          useSyncStore.getState().setStatus('offline')
        } else {
          useSyncStore.getState().setStatus('error')
          useSyncStore.getState().setLastError(firstError.message)
        }
        return
      }

      const remote: RemoteDataset = {
        projects: (projectsRes.data ?? []) as DbProjectRow[],
        tasks: (tasksRes.data ?? []) as DbTaskRow[],
        habits: (habitsRes.data ?? []) as DbHabitRow[],
        habitLogs: (habitLogsRes.data ?? []) as DbHabitLogRow[],
        focusSessions: (sessionsRes.data ?? []) as DbFocusSessionRow[],
        userSettings: (userSettingsRes.data as DbUserSettingsRow | null) ?? null,
      }

      // Sync user_settings two-way
      const settingsState = useSettingsStore.getState()
      const localSettingsUpdatedAt = settingsState.cloudUpdatedAt
      if (remote.userSettings) {
        if (!localSettingsUpdatedAt || remote.userSettings.updated_at >= localSettingsUpdatedAt) {
          this.adapter.applyRemoteSettings(remote.userSettings)
        } else {
          await supabase.from('user_settings').upsert(
            {
              user_id: this.userId,
              settings: settingsState.cloud,
              updated_at: localSettingsUpdatedAt,
            },
            { onConflict: 'user_id' }
          )
        }
      } else {
        const seedUpdated = localSettingsUpdatedAt ?? new Date().toISOString()
        await supabase.from('user_settings').upsert(
          {
            user_id: this.userId,
            settings: settingsState.cloud,
            updated_at: seedUpdated,
          },
          { onConflict: 'user_id' }
        )
      }

      const pendingItems = await getAllSyncQueueItems()
      const pendingKeys = new Set(pendingItems.map((i) => i.queueKey))

      const localBeforeMerge = this.adapter.prepareLocalForCloudMerge(remote)
      const toPush: SyncQueueItem[] = []
      const nowIso = new Date().toISOString()

      const remoteProjectMap = new Map(remote.projects.map((r) => [r.id, r]))
      for (const project of localBeforeMerge.projects) {
        const rem = remoteProjectMap.get(project.id)
        const rawUpdated = project.updated_at ?? project.created_at ?? nowIso
        const localUpdated = rawUpdated === SEED_EPOCH_ISO ? nowIso : rawUpdated
        if (!rem || (!rem.deleted_at && rawUpdated > rem.updated_at)) {
          const normalizedProj =
            rawUpdated === SEED_EPOCH_ISO
              ? { ...project, created_at: nowIso, updated_at: nowIso }
              : project
          const row = projectToDbRow(normalizedProj, null)
          toPush.push({
            queueKey: makeQueueKey('projects', project.id),
            table: 'projects',
            recordId: project.id,
            operation: 'upsert',
            payload: row,
            updatedAt: localUpdated,
            createdAt: nowIso,
            retryCount: 0,
          })
        }
      }

      const remoteTaskMap = new Map(remote.tasks.map((r) => [r.id, r]))
      for (const task of localBeforeMerge.tasks) {
        const rem = remoteTaskMap.get(task.id)
        if (!rem || (!rem.deleted_at && task.updated_at > rem.updated_at)) {
          const normalizedTask =
            task.updated_at === SEED_EPOCH_ISO
              ? { ...task, created_at: nowIso, updated_at: nowIso }
              : task
          const row = taskToDbRow(normalizedTask, null)
          toPush.push({
            queueKey: makeQueueKey('tasks', task.id),
            table: 'tasks',
            recordId: task.id,
            operation: 'upsert',
            payload: row,
            updatedAt: row.updated_at,
            createdAt: nowIso,
            retryCount: 0,
          })
        }
      }

      const remoteHabitMap = new Map(remote.habits.map((r) => [r.id, r]))
      const remoteLogMap = new Map(remote.habitLogs.map((r) => [r.id, r]))
      for (const habit of localBeforeMerge.habits) {
        const rem = remoteHabitMap.get(habit.id)
        const rawUpdated = habit.updated_at ?? habit.created_at
        const effectiveUpdated = rawUpdated === SEED_EPOCH_ISO ? nowIso : rawUpdated
        if (!rem || (!rem.deleted_at && rawUpdated > rem.updated_at)) {
          const normalizedHabit =
            rawUpdated === SEED_EPOCH_ISO
              ? { ...habit, created_at: nowIso, updated_at: nowIso }
              : habit
          const row = habitToDbRow(normalizedHabit, null)
          toPush.push({
            queueKey: makeQueueKey('habits', habit.id),
            table: 'habits',
            recordId: habit.id,
            operation: 'upsert',
            payload: row,
            updatedAt: row.updated_at,
            createdAt: nowIso,
            retryCount: 0,
          })
        }

        if (!rem?.deleted_at) {
          for (const [logDate, count] of Object.entries(habit.logs)) {
            if (count <= 0) continue
            const logId = makeHabitLogId(habit.id, logDate)
            const remLog = remoteLogMap.get(logId)
            if (
              !remLog ||
              (!remLog.deleted_at &&
                remLog.count !== count &&
                rawUpdated > remLog.updated_at)
            ) {
              const row = habitLogToDbRow(habit.id, logDate, count, effectiveUpdated, null)
              toPush.push({
                queueKey: makeQueueKey('habit_logs', logId),
                table: 'habit_logs',
                recordId: logId,
                operation: 'upsert',
                payload: row,
                updatedAt: row.updated_at,
                createdAt: nowIso,
                retryCount: 0,
              })
            }
          }
        }
      }

      const remoteSessionMap = new Map(remote.focusSessions.map((r) => [r.id, r]))
      for (const session of localBeforeMerge.focusSessions) {
        const rem = remoteSessionMap.get(session.id)
        const localUpdated = session.updated_at ?? session.completed_at
        if (!rem || (!rem.deleted_at && localUpdated > rem.updated_at)) {
          const row = focusSessionToDbRow(session, null)
          toPush.push({
            queueKey: makeQueueKey('focus_sessions', session.id),
            table: 'focus_sessions',
            recordId: session.id,
            operation: 'upsert',
            payload: row,
            updatedAt: row.updated_at,
            createdAt: nowIso,
            retryCount: 0,
          })
        }
      }

      this.adapter.mergeRemoteDataset(remote, pendingKeys)

      if (toPush.length > 0) {
        for (const item of toPush) {
          await putSyncQueueItem(item)
        }
        await this.refreshPendingCount()
        await this.flushQueue()
      } else {
        useSyncStore.getState().setStatus('synced')
        useSyncStore.getState().setLastSyncedAt(new Date().toISOString())
      }
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        useSyncStore.getState().setStatus('offline')
      } else {
        useSyncStore.getState().setStatus('error')
        useSyncStore.getState().setLastError(extractErrorMessage(err))
      }
    } finally {
      this.isSyncingFull = false
    }
  }

  private unsubscribeRealtime(): void {
    if (this.realtimeChannel && supabase) {
      void supabase.removeChannel(this.realtimeChannel)
      this.realtimeChannel = null
    }
  }

  private subscribeRealtime(userId: string): void {
    if (!supabase) return
    this.unsubscribeRealtime()

    const filter = `user_id=eq.${userId}`
    const channel = supabase
      .channel(`tmsg-sync-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'projects', filter },
        (payload: RealtimePostgresChangesPayload<DbProjectRow>) => {
          void this.handleRealtimeChange('projects', payload)
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks', filter },
        (payload: RealtimePostgresChangesPayload<DbTaskRow>) => {
          void this.handleRealtimeChange('tasks', payload)
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'habits', filter },
        (payload: RealtimePostgresChangesPayload<DbHabitRow>) => {
          void this.handleRealtimeChange('habits', payload)
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'habit_logs', filter },
        (payload: RealtimePostgresChangesPayload<DbHabitLogRow>) => {
          void this.handleRealtimeChange('habit_logs', payload)
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'focus_sessions', filter },
        (payload: RealtimePostgresChangesPayload<DbFocusSessionRow>) => {
          void this.handleRealtimeChange('focus_sessions', payload)
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_settings', filter },
        (payload: RealtimePostgresChangesPayload<DbUserSettingsRow>) => {
          if (payload.eventType !== 'DELETE' && 'user_id' in payload.new) {
            this.adapter?.applyRemoteSettings(payload.new as DbUserSettingsRow)
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' && useSyncStore.getState().isOnline) {
          if (useSyncStore.getState().pendingCount === 0 && !this.isSyncingFull) {
            useSyncStore.getState().setStatus('synced')
          }
        }
      })

    this.realtimeChannel = channel
  }

  private async handleRealtimeChange<T extends { id: string; updated_at?: string }>(
    table: SyncTableName,
    payload: RealtimePostgresChangesPayload<T>
  ): Promise<void> {
    if (!this.adapter) return

    const isDeleteEvent = payload.eventType === 'DELETE'
    const newRecord =
      !isDeleteEvent && 'id' in payload.new ? (payload.new as T) : null
    const oldRecord = 'id' in payload.old ? (payload.old as Partial<T>) : null
    const recordId = newRecord?.id ?? oldRecord?.id

    if (!recordId) return

    const pendingItems = await getAllSyncQueueItems()
    const pendingItem = pendingItems.find(
      (item) => item.queueKey === makeQueueKey(table, recordId)
    )
    if (pendingItem && newRecord?.updated_at && pendingItem.updatedAt > newRecord.updated_at) {
      return
    }

    switch (table) {
      case 'projects':
        this.adapter.applyRemoteProject(
          newRecord as DbProjectRow | null,
          isDeleteEvent ? recordId : undefined
        )
        break
      case 'tasks':
        this.adapter.applyRemoteTask(
          newRecord as DbTaskRow | null,
          isDeleteEvent ? recordId : undefined
        )
        break
      case 'habits':
        this.adapter.applyRemoteHabit(
          newRecord as DbHabitRow | null,
          isDeleteEvent ? recordId : undefined
        )
        break
      case 'habit_logs':
        this.adapter.applyRemoteHabitLog(
          newRecord as DbHabitLogRow | null,
          isDeleteEvent ? recordId : undefined
        )
        break
      case 'focus_sessions':
        this.adapter.applyRemoteFocusSession(
          newRecord as DbFocusSessionRow | null,
          isDeleteEvent ? recordId : undefined
        )
        break
    }
  }
}

export const syncEngine = new OfflineSyncEngine()
