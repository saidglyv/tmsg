import { makeQueueKey } from '@/lib/idb-storage'
import type { LocalSnapshot, RemoteDataset } from '@/lib/sync-engine'
import {
  focusSessionToDbRow,
  habitLogToDbRow,
  habitToDbRow,
  makeHabitLogId,
  projectToDbRow,
  taskToDbRow,
} from '@/lib/sync-mappers'
import { createId, SEED_EPOCH_ISO } from '@/lib/utils'
import type { SyncQueueItem, SyncRowWithoutUser, SyncTableName } from '@/types'

export function mutation(
  userId: string,
  table: SyncTableName,
  recordId: string,
  payload: SyncRowWithoutUser
): SyncQueueItem {
  return {
    userId, table, recordId, payload,
    queueKey: makeQueueKey(userId, table, recordId),
    mutationId: createId(),
    operation: 'deleted_at' in payload && payload.deleted_at ? 'delete' : 'upsert',
    updatedAt: payload.updated_at,
    createdAt: new Date().toISOString(),
    retryCount: 0,
  }
}

// Local-only edits made before signing in have no queue entry yet.
export function collectLocalChanges(
  userId: string, local: LocalSnapshot, remote: RemoteDataset
): SyncQueueItem[] {
  const changes: SyncQueueItem[] = []
  const now = new Date().toISOString()
  function compare(
    table: Exclude<SyncTableName, 'user_settings' | 'habit_logs'>,
    rows: Array<Exclude<SyncRowWithoutUser, { settings: unknown }>>,
    server: Array<{ id: string; deleted_at: string | null; updated_at: string }>
  ) {
    const byId = new Map(server.map((row) => [row.id, row]))
    for (const row of rows) {
      const existing = byId.get(row.id)
      if (existing && (existing.deleted_at ||
          Date.parse(row.updated_at) <= Date.parse(existing.updated_at))) continue
      const payload = row.updated_at === SEED_EPOCH_ISO
        ? { ...row, created_at: now, updated_at: now }
        : row
      changes.push(mutation(userId, table, row.id, payload))
    }
  }

  compare('projects', local.projects.map((p) => projectToDbRow(p)), remote.projects)
  compare('tasks', local.tasks.map((t) => taskToDbRow(t)), remote.tasks)
  compare('habits', local.habits.map((h) => habitToDbRow(h)), remote.habits)
  compare('focus_sessions', local.focusSessions.map((s) => focusSessionToDbRow(s)), remote.focusSessions)

  const deleted = new Set(remote.habits.filter((h) => h.deleted_at).map((h) => h.id))
  const logs = new Set(remote.habitLogs.map((log) => log.id))
  for (const habit of local.habits) {
    if (deleted.has(habit.id)) continue
    // A habit's updated_at cannot establish which device changed a specific day.
    // Existing log edits are represented by their own pending mutations.
    for (const [date, count] of Object.entries(habit.logs)) {
      const id = makeHabitLogId(habit.id, date)
      if (logs.has(id) || count <= 0) continue
      const stamp = habit.updated_at ?? habit.created_at
      const row = habitLogToDbRow(habit.id, date, count, stamp === SEED_EPOCH_ISO ? now : stamp)
      changes.push(mutation(userId, 'habit_logs', id, row))
    }
  }
  return changes
}
