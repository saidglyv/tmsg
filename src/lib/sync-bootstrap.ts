import {
  dbRowToFocusSession,
  dbRowToHabit,
  dbRowToProject,
  dbRowToTask,
  makeHabitLogId,
} from '@/lib/sync-mappers'
import { syncEngine, type LocalSnapshot, type RemoteDataset } from '@/lib/sync-engine'
import { SEED_EPOCH_ISO } from '@/lib/utils'
import { useFocusStore } from '@/stores/useFocusStore'
import { useHabitsStore } from '@/stores/useHabitsStore'
import {
  setCloudSettingsSyncListener,
  useSettingsStore,
} from '@/stores/useSettingsStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { useUndoStore } from '@/stores/useUndoStore'
import type { FocusSession, Habit, Project, Task } from '@/types'

function mergeProjects(
  local: Project[],
  remote: RemoteDataset['projects'],
  pendingKeys: ReadonlySet<string>
): Project[] {
  const byId = new Map<string, Project>()
  for (const item of local) {
    byId.set(item.id, item)
  }

  for (const row of remote) {
    const key = `projects:${row.id}`
    if (pendingKeys.has(key)) continue

    if (row.deleted_at) {
      byId.delete(row.id)
      continue
    }

    const existing = byId.get(row.id)
    if (!existing) {
      byId.set(row.id, dbRowToProject(row))
      continue
    }

    const localUpdated = existing.updated_at ?? existing.created_at ?? ''
    if (Date.parse(row.updated_at) >= (Date.parse(localUpdated) || 0)) {
      byId.set(row.id, dbRowToProject(row))
    }
  }

  return Array.from(byId.values()).sort((a, b) => a.order - b.order)
}

function mergeTasks(
  local: Task[],
  remote: RemoteDataset['tasks'],
  pendingKeys: ReadonlySet<string>
): Task[] {
  const byId = new Map<string, Task>()
  for (const item of local) {
    byId.set(item.id, item)
  }

  for (const row of remote) {
    const key = `tasks:${row.id}`
    if (pendingKeys.has(key)) continue

    if (row.deleted_at) {
      byId.delete(row.id)
      continue
    }

    const existing = byId.get(row.id)
    if (!existing) {
      byId.set(row.id, dbRowToTask(row))
      continue
    }

    if (Date.parse(row.updated_at) >= Date.parse(existing.updated_at)) {
      byId.set(row.id, dbRowToTask(row))
    }
  }

  return Array.from(byId.values()).sort((a, b) => a.order - b.order)
}

function mergeHabits(
  local: Habit[],
  remoteHabits: RemoteDataset['habits'],
  remoteLogs: RemoteDataset['habitLogs'],
  pendingKeys: ReadonlySet<string>
): Habit[] {
  const byId = new Map<string, Habit>()
  for (const item of local) {
    byId.set(item.id, { ...item, logs: { ...item.logs } })
  }

  for (const row of remoteHabits) {
    const key = `habits:${row.id}`
    if (pendingKeys.has(key)) continue

    if (row.deleted_at) {
      byId.delete(row.id)
      continue
    }

    const existing = byId.get(row.id)
    if (!existing) {
      byId.set(row.id, dbRowToHabit(row, {}))
      continue
    }

    const localUpdated = existing.updated_at ?? existing.created_at
    if (Date.parse(row.updated_at) >= (Date.parse(localUpdated) || 0)) {
      byId.set(row.id, dbRowToHabit(row, existing.logs))
    }
  }

  for (const logRow of remoteLogs) {
    const logId = makeHabitLogId(logRow.habit_id, logRow.log_date)
    if (pendingKeys.has(`habit_logs:${logId}`)) continue

    const habit = byId.get(logRow.habit_id)
    if (!habit) continue

    if (logRow.deleted_at || logRow.count <= 0) {
      delete habit.logs[logRow.log_date]
    } else {
      habit.logs[logRow.log_date] = logRow.count
    }
  }

  return Array.from(byId.values()).sort((a, b) => a.order - b.order)
}

function mergeFocusSessions(
  local: FocusSession[],
  remote: RemoteDataset['focusSessions'],
  pendingKeys: ReadonlySet<string>
): FocusSession[] {
  const byId = new Map<string, FocusSession>()
  for (const item of local) {
    byId.set(item.id, item)
  }

  for (const row of remote) {
    const key = `focus_sessions:${row.id}`
    if (pendingKeys.has(key)) continue

    if (row.deleted_at) {
      byId.delete(row.id)
      continue
    }

    const existing = byId.get(row.id)
    if (!existing) {
      byId.set(row.id, dbRowToFocusSession(row))
      continue
    }

    const localUpdated = existing.updated_at ?? existing.completed_at
    if (Date.parse(row.updated_at) >= (Date.parse(localUpdated) || 0)) {
      byId.set(row.id, dbRowToFocusSession(row))
    }
  }

  return Array.from(byId.values()).sort((a, b) =>
    b.completed_at.localeCompare(a.completed_at)
  )
}

// v1.0.0 stamped the built-in examples with the installation time. Never let
// those untouched rows win over an existing workspace, even on an id collision.
function isDemo(row: { id: string; created_at?: string; updated_at?: string }): boolean {
  const stamp = row.updated_at ?? row.created_at
  if (stamp === SEED_EPOCH_ISO) return true
  return Boolean(stamp && stamp === row.created_at &&
    /^(proj-(work|personal)|task-sample-[1-5]|habit-(water|reading|workout))$/.test(row.id))
}

function prepareLocalSnapshotForCloud(remote: RemoteDataset): LocalSnapshot {
  const taskState = useTaskStore.getState()
  const habitState = useHabitsStore.getState()
  const { focus_sessions: focusSessions } = useFocusStore.getState()
  const hasData = remote.projects.length || remote.tasks.length ||
    remote.habits.length || remote.focusSessions.length
  if (!hasData) {
    return { projects: taskState.projects, tasks: taskState.tasks, habits: habitState.habits, focusSessions }
  }

  // Preserve dependencies of real local data. Existing remote parents are
  // restored by merge, not copied back from the old demo.
  const remoteTaskIds = new Set(remote.tasks.map((t) => t.id))
  const linked = new Set(focusSessions.map((s) => s.task_id))
  const tasks = taskState.tasks.filter((t) =>
    !isDemo(t) || (linked.has(t.id) && !remoteTaskIds.has(t.id))
  )
  const remoteProjectIds = new Set(remote.projects.map((p) => p.id))
  const referenced = new Set(tasks.map((t) => t.project_id))
  const projects = taskState.projects.filter((p) =>
    !isDemo(p) || (referenced.has(p.id) && !remoteProjectIds.has(p.id))
  )
  const habits = habitState.habits.filter((h) => !isDemo(h))
  if (projects.length !== taskState.projects.length) taskState.applyRemoteProjects(projects)
  if (tasks.length !== taskState.tasks.length) taskState.applyRemoteTasks(tasks)
  if (habits.length !== habitState.habits.length) habitState.applyRemoteHabits(habits)

  // The composite primary key also protects legacy and repeat:* ids. Changing
  // them here would break references held by pending mutations and backups.
  return { projects, tasks, habits, focusSessions }
}

export function bootstrapSync(): () => void {
  setCloudSettingsSyncListener((settings, updatedAt) => {
    useFocusStore
      .getState()
      .syncDurationsFromSettings(
        settings.focusDuration,
        settings.shortBreakDuration,
        settings.longBreakDuration
      )
    syncEngine.scheduleSettingsPush(settings, updatedAt)
  })

  syncEngine.registerAdapter({
    isHydrated: () =>
      useTaskStore.getState().hasHydrated &&
      useHabitsStore.getState().hasHydrated &&
      useFocusStore.getState().hasHydrated,

    getLocalSnapshot: () => ({
      projects: useTaskStore.getState().projects,
      tasks: useTaskStore.getState().tasks,
      habits: useHabitsStore.getState().habits,
      focusSessions: useFocusStore.getState().focus_sessions,
    }),

    prepareLocalForCloudMerge: (remote) => prepareLocalSnapshotForCloud(remote),

    resetLocalWorkspaceForAccountSwitch: () => {
      useUndoStore.getState().dismissUndo()
      useTaskStore.getState().resetToFreshSeed()
      useHabitsStore.getState().resetToFreshSeed()
      useFocusStore.getState().resetToFreshSeed()
    },

    mergeRemoteDataset: (remote, pendingKeys) => {
      const taskState = useTaskStore.getState()
      const habitsState = useHabitsStore.getState()
      const focusState = useFocusStore.getState()

      const mergedProjects = mergeProjects(taskState.projects, remote.projects, pendingKeys)
      const mergedTasks = mergeTasks(taskState.tasks, remote.tasks, pendingKeys)
      const mergedHabits = mergeHabits(
        habitsState.habits,
        remote.habits,
        remote.habitLogs,
        pendingKeys
      )
      const mergedSessions = mergeFocusSessions(
        focusState.focus_sessions,
        remote.focusSessions,
        pendingKeys
      )

      const settings = useSettingsStore.getState()
      if (settings.cloud.defaultProjectId &&
          !mergedProjects.some((p) => p.id === settings.cloud.defaultProjectId)) {
        settings.updateCloudSettings({ defaultProjectId: null })
      }
      taskState.applyRemoteProjects(mergedProjects)
      taskState.applyRemoteTasks(mergedTasks)
      habitsState.applyRemoteHabits(mergedHabits)
      focusState.applyRemoteSessions(mergedSessions)
    },

    applyRemoteProject: (row, deletedId) => {
      const taskState = useTaskStore.getState()
      if (!row || row.deleted_at) {
        const id = row?.id ?? deletedId
        if (id) taskState.removeRemoteProject(id)
        return
      }
      taskState.upsertRemoteProject(dbRowToProject(row))
    },

    applyRemoteTask: (row, deletedId) => {
      const taskState = useTaskStore.getState()
      if (!row || row.deleted_at) {
        const id = row?.id ?? deletedId
        if (id) taskState.removeRemoteTask(id)
        return
      }
      taskState.upsertRemoteTask(dbRowToTask(row))
    },

    applyRemoteHabit: (row, deletedId) => {
      const habitsState = useHabitsStore.getState()
      if (!row || row.deleted_at) {
        const id = row?.id ?? deletedId
        if (id) habitsState.removeRemoteHabit(id)
        return
      }
      habitsState.upsertRemoteHabit(dbRowToHabit(row))
    },

    applyRemoteHabitLog: (row, deletedId) => {
      const habitsState = useHabitsStore.getState()
      if (!row) {
        if (deletedId && deletedId.includes('::')) {
          const [habitId, logDate] = deletedId.split('::')
          if (habitId && logDate) {
            habitsState.applyRemoteHabitLog(habitId, logDate, null)
          }
        }
        return
      }
      if (row.deleted_at || row.count <= 0) {
        habitsState.applyRemoteHabitLog(row.habit_id, row.log_date, null)
      } else {
        habitsState.applyRemoteHabitLog(row.habit_id, row.log_date, row.count)
      }
    },

    applyRemoteFocusSession: (row, deletedId) => {
      const focusState = useFocusStore.getState()
      if (!row || row.deleted_at) {
        const id = row?.id ?? deletedId
        if (id) focusState.removeRemoteSession(id)
        return
      }
      focusState.upsertRemoteSession(dbRowToFocusSession(row))
    },

    applyRemoteSettings: (row) => {
      useSettingsStore.getState().applyRemoteCloudSettings(row.settings, row.updated_at)
      const next = useSettingsStore.getState().cloud
      useFocusStore
        .getState()
        .syncDurationsFromSettings(
          next.focusDuration,
          next.shortBreakDuration,
          next.longBreakDuration
        )
    },
  })

  const cleanupEngine = syncEngine.init()
  return () => {
    setCloudSettingsSyncListener(null)
    cleanupEngine()
  }
}
