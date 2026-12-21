import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { ambientAudio } from '@/lib/ambient-audio'
import { getTodayISO } from '@/lib/date-utils'
import { idbStorage } from '@/lib/idb-storage'
import { ensureNotificationPermission, notifyPomodoroFinished } from '@/lib/notifications'
import { syncEngine } from '@/lib/sync-engine'
import { createId } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type { AmbientNoiseType, FocusSession, PomodoroMode } from '@/types'

export interface PomodoroDurations {
  focus: number
  short_break: number
  long_break: number
}

interface FocusStoreState {
  sessionNote?: string
  mode: PomodoroMode
  durations: PomodoroDurations
  remainingSeconds: number
  isRunning: boolean
  endTimeMs: number | null
  watchStart: number | null
  watchElapsed: number
  sessionStartedAt: string | null
  sessionSeconds: number | null
  completedFocusCount: number
  linkedTaskId: string | null
  noiseType: AmbientNoiseType
  noiseVolume: number
  noisePlaying: boolean
  focus_sessions: FocusSession[]
  hasHydrated: boolean

  setMode: (mode: PomodoroMode) => void
  setDuration: (mode: PomodoroMode, minutes: number, syncToSettings?: boolean) => void
  syncDurationsFromSettings: (focus: number, shortBreak: number, longBreak: number) => void
  startTimer: () => void
  pauseTimer: () => void
  toggleTimer: () => void
  resetTimer: () => void
  completeCurrentSession: (linkedTaskTitle: string | null, early?: boolean) => void
  tick: (linkedTaskTitle: string | null) => void
  setLinkedTaskId: (taskId: string | null) => void
  setNoiseType: (type: AmbientNoiseType) => void
  setNoiseVolume: (volume: number) => void
  toggleNoisePlaying: () => void
  deleteSession: (id: string) => void
  importFocusSessions: (sessions: FocusSession[], mode: 'merge' | 'replace') => void
  resetToFreshSeed: () => void

  // Remote sync actions (bypass local sync queue)
  applyRemoteSessions: (sessions: FocusSession[]) => void
  upsertRemoteSession: (session: FocusSession) => void
  removeRemoteSession: (id: string) => void
  setHasHydrated: (hydrated: boolean) => void
}

function getInitialDurations(): PomodoroDurations {
  const cloud = useSettingsStore.getState().cloud
  return {
    focus: cloud.focusDuration || 25,
    short_break: cloud.shortBreakDuration || 5,
    long_break: cloud.longBreakDuration || 15,
  }
}

const initialDurations = getInitialDurations()

export const useFocusStore = create<FocusStoreState>()(
  persist(
    (set, get) => ({
      mode: 'focus',
      watchStart: null,
      watchElapsed: 0,
      durations: initialDurations,
      remainingSeconds: initialDurations.focus * 60,
      isRunning: false,
      endTimeMs: null,
      sessionStartedAt: null,
      sessionSeconds: null,
      completedFocusCount: 0,
      linkedTaskId: null,
      noiseType: 'off',
      noiseVolume: 0.35,
      noisePlaying: false,
      focus_sessions: [],
      hasHydrated: false,

      setMode: (mode) => {
        if (get().isRunning && useSettingsStore.getState().cloud.mobile.strict) return
        const minutes = get().durations[mode]
        set({
          mode,
          remainingSeconds: minutes * 60,
          isRunning: false,
          endTimeMs: null,
          sessionNote: '',
          sessionStartedAt: null,
          sessionSeconds: null,
        })
      },

      setDuration: (mode, rawMinutes, syncToSettings = true) => {
        const max = mode === 'focus' ? 120 : 60
        const minutes = Math.max(1, Math.min(max, Math.round(rawMinutes)))
        const state = get()
        if (state.durations[mode] === minutes) return
        const nextDurations = { ...state.durations, [mode]: minutes }
        const shouldUpdateRemaining =
          state.mode === mode && !state.isRunning && !state.sessionStartedAt
        set({
          durations: nextDurations,
          ...(shouldUpdateRemaining
            ? { remainingSeconds: minutes * 60, endTimeMs: null, sessionStartedAt: null }
            : {}),
        })

        if (syncToSettings) {
          if (mode === 'focus') {
            useSettingsStore.getState().updateCloudSettings({ focusDuration: minutes })
          } else if (mode === 'short_break') {
            useSettingsStore.getState().updateCloudSettings({ shortBreakDuration: minutes })
          } else {
            useSettingsStore.getState().updateCloudSettings({ longBreakDuration: minutes })
          }
        }
      },

      syncDurationsFromSettings: (focus, shortBreak, longBreak) => {
        const state = get()
        const nextDurations: PomodoroDurations = {
          focus: Math.max(1, Math.min(120, Math.round(focus))),
          short_break: Math.max(1, Math.min(60, Math.round(shortBreak))),
          long_break: Math.max(1, Math.min(60, Math.round(longBreak))),
        }
        if (
          state.durations.focus === nextDurations.focus &&
          state.durations.short_break === nextDurations.short_break &&
          state.durations.long_break === nextDurations.long_break
        )
          return
        const shouldUpdateRemaining =
          !state.isRunning &&
          !state.sessionStartedAt &&
          state.durations[state.mode] !== nextDurations[state.mode]
        set({
          durations: nextDurations,
          ...(shouldUpdateRemaining ? { remainingSeconds: nextDurations[state.mode] * 60 } : {}),
        })
      },

      startTimer: () => {
        if (get().watchStart) return
        const state = get()
        if (state.isRunning) return
        const cloud = useSettingsStore.getState().cloud
        const seconds =
          state.remainingSeconds > 0 ? state.remainingSeconds : state.durations[state.mode] * 60
        const nowMs = Date.now()

        let nextNoiseType = state.noiseType
        let nextNoisePlaying = state.noisePlaying
        if (
          state.mode === 'focus' &&
          !state.noisePlaying &&
          state.noiseType === 'off' &&
          cloud.defaultAmbientNoise !== 'off'
        ) {
          nextNoiseType = cloud.defaultAmbientNoise
          nextNoisePlaying = true
        }

        set({
          isRunning: true,
          remainingSeconds: seconds,
          endTimeMs: nowMs + seconds * 1000,
          sessionStartedAt: state.sessionStartedAt ?? new Date(nowMs).toISOString(),
          sessionSeconds: state.sessionSeconds ?? state.durations[state.mode] * 60,
          noiseType: nextNoiseType,
          noisePlaying: nextNoisePlaying,
        })

        if (nextNoiseType !== 'off' && nextNoisePlaying) {
          ambientAudio.start(nextNoiseType, state.noiseVolume)
        }
        void ensureNotificationPermission({ promptBrowser: true })
      },

      pauseTimer: () => {
        if (useSettingsStore.getState().cloud.mobile.strict && get().isRunning) return
        const state = get()
        if (!state.isRunning) return
        const remaining = state.endTimeMs
          ? Math.max(0, Math.ceil((state.endTimeMs - Date.now()) / 1000))
          : state.remainingSeconds
        set({
          isRunning: false,
          endTimeMs: null,
          remainingSeconds: remaining,
        })
      },

      toggleTimer: () => {
        if (get().isRunning) {
          get().pauseTimer()
        } else {
          get().startTimer()
        }
      },

      resetTimer: () => {
        if (get().isRunning && useSettingsStore.getState().cloud.mobile.strict) return
        const state = get()
        if (state.noisePlaying) ambientAudio.stop()
        set({
          isRunning: false,
          noisePlaying: false,
          endTimeMs: null,
          sessionNote: '',
          sessionStartedAt: null,
          sessionSeconds: null,
          remainingSeconds: state.durations[state.mode] * 60,
        })
      },

      completeCurrentSession: (linkedTaskTitle, early = false) => {
        const state = get()
        const cloud = useSettingsStore.getState().cloud
        if (early && state.isRunning && cloud.mobile.strict) return
        const totalSec = state.sessionSeconds ?? state.durations[state.mode] * 60
        const remaining = state.endTimeMs
          ? Math.max(0, Math.ceil((state.endTimeMs - Date.now()) / 1000))
          : state.remainingSeconds
        const elapsedSec = early ? Math.max(0, totalSec - remaining) : totalSec
        const elapsedMin = Math.max(1, Math.round(elapsedSec / 60))
        const finished =
          !early && state.endTimeMs ? new Date(Math.min(state.endTimeMs, Date.now())) : new Date()
        const nowIso = finished.toISOString()

        const shouldLog = state.mode === 'focus' && (!early || elapsedSec >= 60)

        const newSession: FocusSession | null = shouldLog
          ? {
              id: createId(),
              task_id: state.linkedTaskId,
              task_title: linkedTaskTitle,
              mode: state.mode,
              duration_min: elapsedMin,
              started_at: state.sessionStartedAt ?? nowIso,
              completed_at: nowIso,
              date: getTodayISO(finished),
              updated_at: nowIso,
            }
          : null

        if (!early) {
          if (cloud.timerSoundEnabled) {
            ambientAudio.playCompletionChime(cloud.timerSoundVolume)
          }
          void notifyPomodoroFinished(state.mode, linkedTaskTitle)
        }

        const targetSessions = Math.max(1, cloud.sessionsBeforeLongBreak || 4)
        const nextFocusCount =
          state.mode === 'focus'
            ? !early || shouldLog
              ? state.completedFocusCount + 1
              : state.completedFocusCount
            : state.mode === 'long_break'
              ? 0
              : state.completedFocusCount

        let nextMode: PomodoroMode = 'focus'
        if (state.mode === 'focus') {
          nextMode =
            nextFocusCount > 0 && nextFocusCount % targetSessions === 0
              ? 'long_break'
              : 'short_break'
        }

        const nextDurationSec = state.durations[nextMode] * 60
        const dailyLimit = cloud.mobile.restAfter
        const autoFocusAllowed =
          !dailyLimit ||
          state.focus_sessions.reduce(
            (sum, x) => sum + (x.date === getTodayISO() && x.mode === 'focus' ? x.duration_min : 0),
            0
          ) < dailyLimit
        const shouldAutoStart =
          !early &&
          Date.now() - finished.getTime() < 60000 &&
          (nextMode !== 'focus' || autoFocusAllowed) &&
          ((nextMode !== 'focus' && cloud.autoStartBreaks) ||
            (nextMode === 'focus' && cloud.autoStartPomodoros))

        const nowMs = Date.now()

        if (!shouldAutoStart && state.noisePlaying) ambientAudio.stop()
        set({
          sessionNote: '',
          noisePlaying: shouldAutoStart && state.noisePlaying,
          isRunning: shouldAutoStart,
          endTimeMs: shouldAutoStart ? nowMs + nextDurationSec * 1000 : null,
          sessionStartedAt: shouldAutoStart ? new Date(nowMs).toISOString() : null,
          sessionSeconds: shouldAutoStart ? nextDurationSec : null,
          completedFocusCount: nextFocusCount,
          mode: nextMode,
          remainingSeconds: nextDurationSec,
          focus_sessions: newSession ? [newSession, ...state.focus_sessions] : state.focus_sessions,
        })

        if (newSession) {
          if (state.sessionNote?.trim()) {
            const mobile = useSettingsStore.getState().cloud.mobile
            useSettingsStore.getState().updateCloudSettings({
              mobile: {
                ...mobile,
                sessions: {
                  ...mobile.sessions,
                  [newSession.id]: { note: state.sessionNote.trim(), rating: 0 },
                },
              },
            })
          }
          syncEngine.enqueueFocusSessionUpsert(newSession)
          if (newSession.task_id) {
            useTaskStore.getState().addFocusMinutesToTask(newSession.task_id, elapsedMin)
          }
        }
      },

      tick: (linkedTaskTitle) => {
        const state = get()
        if (!state.isRunning || !state.endTimeMs) return
        const remaining = Math.max(0, Math.ceil((state.endTimeMs - Date.now()) / 1000))
        if (remaining <= 0) {
          get().completeCurrentSession(linkedTaskTitle, false)
        } else if (remaining !== state.remainingSeconds) {
          set({ remainingSeconds: remaining })
        }
      },

      setLinkedTaskId: (taskId) => set({ linkedTaskId: taskId }),

      setNoiseType: (type) => {
        const volume = get().noiseVolume
        if (type === 'off') {
          ambientAudio.stop()
          set({ noiseType: 'off', noisePlaying: false })
        } else {
          ambientAudio.start(type, volume)
          set({ noiseType: type, noisePlaying: true })
        }
      },

      setNoiseVolume: (volume) => {
        const clamped = Math.max(0, Math.min(1, volume))
        ambientAudio.setVolume(clamped)
        set({ noiseVolume: clamped })
      },

      toggleNoisePlaying: () => {
        const state = get()
        if (state.noiseType === 'off') {
          const fallback =
            useSettingsStore.getState().cloud.defaultAmbientNoise !== 'off'
              ? useSettingsStore.getState().cloud.defaultAmbientNoise
              : 'rain'
          ambientAudio.start(fallback, state.noiseVolume)
          set({ noiseType: fallback, noisePlaying: true })
          return
        }
        if (state.noisePlaying) {
          ambientAudio.stop()
          set({ noisePlaying: false })
        } else {
          ambientAudio.start(state.noiseType, state.noiseVolume)
          set({ noisePlaying: true })
        }
      },

      deleteSession: (id) => {
        const target = get().focus_sessions.find((s) => s.id === id)
        const nowIso = new Date().toISOString()
        set((state) => ({
          focus_sessions: state.focus_sessions.filter((s) => s.id !== id),
        }))
        if (target) {
          syncEngine.enqueueFocusSessionDelete(target, nowIso)
        }
      },

      importFocusSessions: (incoming, mode) => {
        if (mode === 'replace') {
          const now = new Date().toISOString()
          const nextIds = new Set(incoming.map((s) => s.id))
          for (const old of get().focus_sessions) {
            if (!nextIds.has(old.id)) syncEngine.enqueueFocusSessionDelete(old, now)
          }
          set({ focus_sessions: incoming })
          for (const s of incoming) syncEngine.enqueueFocusSessionUpsert(s)
          return
        }
        const map = new Map(get().focus_sessions.map((s) => [s.id, s]))
        for (const s of incoming) {
          map.set(s.id, s)
          syncEngine.enqueueFocusSessionUpsert(s)
        }
        set({
          focus_sessions: Array.from(map.values()).sort(
            (a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at)
          ),
        })
      },

      resetToFreshSeed: () => {
        set({ watchStart: null, watchElapsed: 0 })
        ambientAudio.stop()
        const durations = getInitialDurations()
        set({
          mode: 'focus',
          durations,
          remainingSeconds: durations.focus * 60,
          isRunning: false,
          endTimeMs: null,
          sessionNote: '',
          sessionStartedAt: null,
          sessionSeconds: null,
          completedFocusCount: 0,
          linkedTaskId: null,
          noiseType: 'off',
          noisePlaying: false,
          focus_sessions: [],
        })
      },

      applyRemoteSessions: (sessions) => set({ focus_sessions: sessions }),

      upsertRemoteSession: (session) =>
        set((state) => {
          const exists = state.focus_sessions.some((s) => s.id === session.id)
          if (!exists) {
            return {
              focus_sessions: [session, ...state.focus_sessions].sort(
                (a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at)
              ),
            }
          }
          return {
            focus_sessions: state.focus_sessions.map((s) => {
              if (s.id !== session.id) return s
              const localUpdated = s.updated_at ?? s.completed_at
              const remoteUpdated = session.updated_at ?? session.completed_at
              if (Date.parse(localUpdated) > Date.parse(remoteUpdated)) return s
              return session
            }),
          }
        }),

      removeRemoteSession: (id) =>
        set((state) => ({
          focus_sessions: state.focus_sessions.filter((s) => s.id !== id),
        })),

      setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),
    }),
    {
      name: 'tmsg-focus-v1',
      storage: createJSONStorage(() => idbStorage),
      partialize: (state) => ({
        watchStart: state.watchStart,
        watchElapsed: state.watchElapsed,
        mode: state.mode,
        sessionNote: state.sessionNote,
        sessionStartedAt: state.sessionStartedAt,
        sessionSeconds: state.sessionSeconds,
        endTimeMs: state.endTimeMs,
        remainingSeconds: state.remainingSeconds,
        isRunning: state.isRunning,
        durations: state.durations,
        completedFocusCount: state.completedFocusCount,
        linkedTaskId: state.linkedTaskId,
        noiseVolume: state.noiseVolume,
        focus_sessions: state.focus_sessions,
      }),
      onRehydrateStorage: () => (state) => {
        // Sessions persisted before sessionSeconds used the duration stored alongside them.
        if (state?.sessionStartedAt && state.sessionSeconds == null) {
          useFocusStore.setState({
            sessionSeconds: Math.max(state.remainingSeconds, state.durations[state.mode] * 60),
          })
        }
        state?.setHasHydrated(true)
      },
    }
  )
)
