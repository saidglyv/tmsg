import {
  dbRowToFocusSession,
  dbRowToHabit,
  dbRowToProject,
  dbRowToTask,
  makeHabitLogId,
} from '@/lib/sync-mappers'
import { syncEngine, type RemoteDataset } from '@/lib/sync-engine'
import { useFocusStore } from '@/stores/useFocusStore'
import { useHabitsStore } from '@/stores/useHabitsStore'
import {
  setCloudSettingsSyncListener,
  useSettingsStore,
} from '@/stores/useSettingsStore'
import { useTaskStore } from '@/stores/useTaskStore'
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
    if (row.updated_at >= localUpdated) {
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

    if (row.updated_at >= existing.updated_at) {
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
    if (row.updated_at >= localUpdated) {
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
    if (row.updated_at >= localUpdated) {
      byId.set(row.id, dbRowToFocusSession(row))
    }
  }

  return Array.from(byId.values()).sort((a, b) =>
    b.completed_at.localeCompare(a.completed_at)
  )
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
