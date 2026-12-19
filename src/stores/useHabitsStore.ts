import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { detectSystemLanguage, getDictionary } from '@/i18n'
import { addDaysISO, getTodayISO } from '@/lib/date-utils'
import { idbStorage } from '@/lib/idb-storage'
import { syncEngine } from '@/lib/sync-engine'
import { SEED_EPOCH_ISO, createId } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { AppLanguage, Habit, HabitIconName } from '@/types'

export interface CreateHabitInput {
  name: string
  icon: HabitIconName
  color: string
  daily_goal: number
  unit: string
}

interface HabitsStoreState {
  habits: Habit[]
  hasHydrated: boolean
  addHabit: (input: CreateHabitInput) => Habit
  updateHabit: (
    id: string,
    patch: Partial<Pick<Habit, 'name' | 'icon' | 'color' | 'daily_goal' | 'unit'>>
  ) => void
  deleteHabit: (id: string) => void
  incrementHabitLog: (id: string, dateISO?: string) => void
  decrementHabitLog: (id: string, dateISO?: string) => void
  toggleHabitDate: (id: string, dateISO: string) => void
  importHabits: (habits: Habit[], mode: 'merge' | 'replace') => void
  resetToFreshSeed: () => void

  // Remote sync actions (bypass local sync queue)
  applyRemoteHabits: (habits: Habit[]) => void
  upsertRemoteHabit: (habit: Habit) => void
  removeRemoteHabit: (id: string) => void
  applyRemoteHabitLog: (habitId: string, logDate: string, count: number | null) => void
  setHasHydrated: (hydrated: boolean) => void
}

function createInitialHabits(options?: {
  lang?: AppLanguage
  timestampIso?: string
}): Habit[] {
  const stamp = options?.timestampIso ?? SEED_EPOCH_ISO
  const today = getTodayISO()
  const activeLang = options?.lang ?? detectSystemLanguage()
  const isRu = activeLang === 'ru'

  const buildLogs = (offsets: number[], value: number): Record<string, number> => {
    const logs: Record<string, number> = {}
    for (const offset of offsets) {
      logs[addDaysISO(offset)] = value
    }
    return logs
  }

  return [
    {
      id: createId(),
      name: isRu ? 'Пить воду' : 'Hydration',
      icon: 'droplets',
      color: '#06b6d4',
      daily_goal: 6,
      unit: isRu ? 'стак.' : 'glasses',
      logs: {
        ...buildLogs([-1, -2, -3, -4, -6, -7, -9, -11, -12, -15, -18, -21], 6),
        [today]: 3,
      },
      created_at: stamp,
      updated_at: stamp,
      order: 0,
    },
    {
      id: createId(),
      name: isRu ? 'Чтение 20 минут' : 'Read 20 minutes',
      icon: 'book-open',
      color: '#8b5cf6',
      daily_goal: 1,
      unit: isRu ? 'раз' : 'times',
      logs: buildLogs([-1, -2, -3, -5, -6, -8, -10, -14, -15, -19, -22, -25], 1),
      created_at: stamp,
      updated_at: stamp,
      order: 1,
    },
    {
      id: createId(),
      name: isRu ? 'Утренняя зарядка' : 'Morning mobility',
      icon: 'dumbbell',
      color: '#10b981',
      daily_goal: 1,
      unit: isRu ? 'раз' : 'times',
      logs: {
        ...buildLogs([-1, -2, -4, -5, -7, -8, -11, -13, -16, -20], 1),
        [today]: 1,
      },
      created_at: stamp,
      updated_at: stamp,
      order: 2,
    },
  ]
}

export const useHabitsStore = create<HabitsStoreState>()(
  persist(
    (set, get) => ({
      habits: createInitialHabits(),
      hasHydrated: false,

      addHabit: (input) => {
        const now = new Date().toISOString()
        const existing = get().habits
        const maxOrder =
          existing.length > 0 ? Math.max(...existing.map((h) => h.order)) : -1
        const defaultUnit = getDictionary(useSettingsStore.getState().cloud.language).habits
          .defaultUnit
        const habit: Habit = {
          id: createId(),
          name: input.name.trim(),
          icon: input.icon,
          color: input.color,
          daily_goal: Math.max(1, Math.min(100, Math.round(input.daily_goal))),
          unit: input.unit.trim() || defaultUnit,
          logs: {},
          created_at: now,
          updated_at: now,
          order: maxOrder + 1,
        }
        set((state) => ({ habits: [...state.habits, habit] }))
        syncEngine.enqueueHabitUpsert(habit)
        return habit
      },

      updateHabit: (id, patch) => {
        const now = new Date().toISOString()
        let updatedHabit: Habit | null = null
        set((state) => ({
          habits: state.habits.map((h) => {
            if (h.id !== id) return h
            updatedHabit = {
              ...h,
              ...patch,
              daily_goal:
                patch.daily_goal !== undefined
                  ? Math.max(1, Math.min(100, Math.round(patch.daily_goal)))
                  : h.daily_goal,
              updated_at: now,
            }
            return updatedHabit
          }),
        }))
        if (updatedHabit) {
          syncEngine.enqueueHabitUpsert(updatedHabit)
        }
      },

      deleteHabit: (id) => {
        const target = get().habits.find((h) => h.id === id)
        const now = new Date().toISOString()
        set((state) => ({
          habits: state.habits.filter((h) => h.id !== id),
        }))
        if (target) {
          syncEngine.enqueueHabitDelete(target, now)
        }
      },

      incrementHabitLog: (id, dateISO = getTodayISO()) => {
        const now = new Date().toISOString()
        let nextCount: number | null = null
        set((state) => ({
          habits: state.habits.map((h) => {
            if (h.id !== id) return h
            const current = h.logs[dateISO] ?? 0
            const next =
              h.daily_goal === 1
                ? current >= 1
                  ? 0
                  : 1
                : current >= h.daily_goal
                  ? 0
                  : current + 1

            nextCount = next
            const nextLogs = { ...h.logs }
            if (next <= 0) {
              delete nextLogs[dateISO]
            } else {
              nextLogs[dateISO] = next
            }
            return { ...h, logs: nextLogs, updated_at: now }
          }),
        }))
        if (nextCount !== null) {
          syncEngine.enqueueHabitLogUpsert(id, dateISO, nextCount, now)
        }
      },

      decrementHabitLog: (id, dateISO = getTodayISO()) => {
        const now = new Date().toISOString()
        let nextCount: number | null = null
        set((state) => ({
          habits: state.habits.map((h) => {
            if (h.id !== id) return h
            const current = h.logs[dateISO] ?? 0
            const next = Math.max(0, current - 1)
            nextCount = next
            const nextLogs = { ...h.logs }
            if (next <= 0) {
              delete nextLogs[dateISO]
            } else {
              nextLogs[dateISO] = next
            }
            return { ...h, logs: nextLogs, updated_at: now }
          }),
        }))
        if (nextCount !== null) {
          syncEngine.enqueueHabitLogUpsert(id, dateISO, nextCount, now)
        }
      },

      toggleHabitDate: (id, dateISO) => {
        const now = new Date().toISOString()
        let nextCount: number | null = null
        set((state) => ({
          habits: state.habits.map((h) => {
            if (h.id !== id) return h
            const current = h.logs[dateISO] ?? 0
            const nextLogs = { ...h.logs }
            if (current >= h.daily_goal) {
              delete nextLogs[dateISO]
              nextCount = 0
            } else {
              nextLogs[dateISO] = h.daily_goal
              nextCount = h.daily_goal
            }
            return { ...h, logs: nextLogs, updated_at: now }
          }),
        }))
        if (nextCount !== null) {
          syncEngine.enqueueHabitLogUpsert(id, dateISO, nextCount, now)
        }
      },

      importHabits: (incoming, mode) => {
        const now = new Date().toISOString()
        if (mode === 'replace') {
          const nextIds = new Set(incoming.map((h) => h.id))
          for (const old of get().habits) {
            if (!nextIds.has(old.id)) syncEngine.enqueueHabitDelete(old, now)
          }
          set({ habits: incoming })
          for (const h of incoming) {
            syncEngine.enqueueHabitUpsert(h)
            for (const [d, c] of Object.entries(h.logs)) {
              if (c > 0) syncEngine.enqueueHabitLogUpsert(h.id, d, c, now)
            }
          }
          return
        }

        const map = new Map(get().habits.map((h) => [h.id, h]))
        for (const h of incoming) {
          const prev = map.get(h.id)
          const mergedLogs = { ...(prev?.logs ?? {}), ...h.logs }
          const mergedHabit: Habit = { ...h, logs: mergedLogs }
          map.set(h.id, mergedHabit)
          syncEngine.enqueueHabitUpsert(mergedHabit)
          for (const [d, c] of Object.entries(mergedLogs)) {
            if (c > 0) syncEngine.enqueueHabitLogUpsert(h.id, d, c, now)
          }
        }
        set({
          habits: Array.from(map.values()).sort((a, b) => a.order - b.order),
        })
      },

      resetToFreshSeed: () => {
        const fresh = createInitialHabits({
          lang: useSettingsStore.getState().cloud.language,
        })
        set({ habits: fresh })
      },

      applyRemoteHabits: (habits) => set({ habits }),

      upsertRemoteHabit: (habit) =>
        set((state) => {
          const exists = state.habits.some((h) => h.id === habit.id)
          if (!exists) {
            return { habits: [...state.habits, habit] }
          }
          return {
            habits: state.habits.map((h) => {
              if (h.id !== habit.id) return h
              if (h.updated_at && habit.updated_at && Date.parse(h.updated_at) > Date.parse(habit.updated_at)) {
                return h
              }
              return { ...habit, logs: h.logs }
            }),
          }
        }),

      removeRemoteHabit: (id) =>
        set((state) => ({
          habits: state.habits.filter((h) => h.id !== id),
        })),

      applyRemoteHabitLog: (habitId, logDate, count) =>
        set((state) => ({
          habits: state.habits.map((h) => {
            if (h.id !== habitId) return h
            const nextLogs = { ...h.logs }
            if (count === null || count <= 0) {
              delete nextLogs[logDate]
            } else {
              nextLogs[logDate] = count
            }
            return { ...h, logs: nextLogs }
          }),
        })),

      setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),
    }),
    {
      name: 'tmsg-habits-v1',
      storage: createJSONStorage(() => idbStorage),
      partialize: (state) => ({
        habits: state.habits,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true)
      },
    }
  )
)
