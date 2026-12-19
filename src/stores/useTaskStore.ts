import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { arrayMove } from '@dnd-kit/sortable'
import { detectSystemLanguage } from '@/i18n'
import { addDaysISO, computeNextRecurrenceDateISO, getTodayISO } from '@/lib/date-utils'
import { idbStorage } from '@/lib/idb-storage'
import { syncEngine } from '@/lib/sync-engine'
import { SEED_EPOCH_ISO, createId } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useUndoStore } from '@/stores/useUndoStore'
import type {
  ActiveView,
  AppLanguage,
  AppSection,
  Priority,
  Project,
  ProjectIconName,
  Recurrence,
  Task,
  TaskLayoutMode,
  TaskStatus,
} from '@/types'

export interface CreateTaskInput {
  title: string
  project_id?: string | null
  description_md?: string
  due_date?: string | null
  due_time?: string | null
  duration_min?: number | null
  priority?: Priority
  status?: TaskStatus
  tags?: string[]
  recurrence?: Recurrence
}

export type UpdateTaskInput = Partial<
  Pick<
    Task,
    | 'project_id'
    | 'title'
    | 'description_md'
    | 'due_date'
    | 'due_time'
    | 'duration_min'
    | 'priority'
    | 'status'
    | 'tags'
    | 'recurrence'
  >
>

interface TaskStoreState {
  projects: Project[]
  tasks: Task[]
  activeView: ActiveView
  taskLayoutMode: TaskLayoutMode
  selectedTaskId: string | null
  selectedTaskIds: string[]
  lastSelectedAnchorId: string | null
  activeSection: AppSection
  isSearchOpen: boolean
  isSidebarOpen: boolean
  isZenMode: boolean
  isMobileQuickAddOpen: boolean
  isMobileMoreOpen: boolean
  hasHydrated: boolean

  addTask: (input: CreateTaskInput) => Task
  duplicateTask: (id: string) => Task | null
  updateTask: (id: string, patch: UpdateTaskInput) => void
  deleteTask: (id: string) => void
  toggleTaskComplete: (id: string) => void
  setTaskStatus: (id: string, status: TaskStatus) => void
  addFocusMinutesToTask: (id: string, minutes: number) => void
  rolloverOverdueTasks: () => number
  reorderTasks: (activeId: string, overId: string) => void

  toggleTaskSelection: (
    id: string,
    orderedVisibleIds?: string[],
    shiftKey?: boolean
  ) => void
  selectAllTasks: (ids: string[]) => void
  clearTaskSelection: () => void
  bulkCompleteTasks: (ids: string[]) => void
  bulkUpdateTasks: (ids: string[], patch: UpdateTaskInput) => void
  bulkDeleteTasks: (ids: string[]) => void

  addSubtask: (taskId: string, title: string) => void
  toggleSubtask: (taskId: string, subtaskId: string) => void
  updateSubtask: (taskId: string, subtaskId: string, title: string) => void
  deleteSubtask: (taskId: string, subtaskId: string) => void

  addTagToTask: (taskId: string, tag: string) => void
  removeTagFromTask: (taskId: string, tag: string) => void

  addProject: (input: { name: string; color: string; icon: ProjectIconName }) => Project
  updateProject: (
    id: string,
    patch: Partial<Pick<Project, 'name' | 'color' | 'icon'>>
  ) => void
  deleteProject: (id: string) => void

  importProjectsAndTasks: (
    projects: Project[],
    tasks: Task[],
    mode: 'merge' | 'replace'
  ) => void
  loadSampleTasks: () => void
  resetToFreshSeed: () => void

  // Actions — Remote Sync (bypass local sync queue)
  applyRemoteProjects: (projects: Project[]) => void
  applyRemoteTasks: (tasks: Task[]) => void
  upsertRemoteProject: (project: Project) => void
  removeRemoteProject: (id: string) => void
  upsertRemoteTask: (task: Task) => void
  removeRemoteTask: (id: string) => void

  setActiveView: (view: ActiveView) => void
  setTaskLayoutMode: (mode: TaskLayoutMode) => void
  selectTask: (id: string | null) => void
  setActiveSection: (section: AppSection) => void
  setSearchOpen: (open: boolean) => void
  setSidebarOpen: (open: boolean) => void
  setZenMode: (zen: boolean) => void
  toggleZenMode: () => void
  setMobileQuickAddOpen: (open: boolean) => void
  setMobileMoreOpen: (open: boolean) => void
  setHasHydrated: (hydrated: boolean) => void
}

function createInitialData(options?: {
  lang?: AppLanguage
  timestampIso?: string
}): { projects: Project[]; tasks: Task[] } {
  const stamp = options?.timestampIso ?? SEED_EPOCH_ISO
  const today = getTodayISO()
  const tomorrow = addDaysISO(1)
  const in3Days = addDaysISO(3)
  const activeLang = options?.lang ?? detectSystemLanguage()
  const isRu = activeLang === 'ru'

  const workProjectId = createId()
  const personalProjectId = createId()

  const projects: Project[] = [
    {
      id: workProjectId,
      name: isRu ? 'Инженерия' : 'Engineering',
      color: '#5e7bff',
      icon: 'code',
      order: 0,
      created_at: stamp,
      updated_at: stamp,
    },
    {
      id: personalProjectId,
      name: isRu ? 'Личное' : 'Personal',
      color: '#1f9d73',
      icon: 'home',
      order: 1,
      created_at: stamp,
      updated_at: stamp,
    },
  ]

  const tasks: Task[] = [
    {
      id: createId(),
      project_id: workProjectId,
      title: isRu
        ? 'Настроить обратный прокси Nginx и заголовки TLS'
        : 'Configure Nginx reverse proxy and TLS headers',
      description_md: isRu
        ? 'Проверить `proxy_set_header`, таймауты WebSocket и редирект HTTP -> HTTPS на staging-узле.'
        : 'Verify `proxy_set_header`, WebSocket upgrade timeouts, and HTTP -> HTTPS redirect on staging.',
      due_date: today,
      due_time: '16:00',
      duration_min: 45,
      priority: 3,
      status: 'in_progress',
      tags: ['infra', 'nginx'],
      is_completed: false,
      completed_at: null,
      recurrence: null,
      subtasks: [
        {
          id: createId(),
          title: isRu ? 'Обновить конфиг upstream' : 'Update upstream block configuration',
          is_completed: true,
        },
        {
          id: createId(),
          title: isRu ? 'Проверить `nginx -t` и перезагрузить воркеры' : 'Validate `nginx -t` and reload workers',
          is_completed: false,
        },
      ],
      focused_minutes: 25,
      pomodoro_sessions: 1,
      order: 0,
      created_at: stamp,
      updated_at: stamp,
    },
    {
      id: createId(),
      project_id: workProjectId,
      title: isRu
        ? 'Ревью PR #42 — обработка очереди офлайн-синхронизации'
        : 'Review PR #42 — offline sync queue retry handling',
      description_md: isRu
        ? '- Проверить идемпотентность `upsert`\n- Убедиться в отсутствии гонок при восстановлении сети'
        : '- Verify `upsert` idempotency\n- Check reconnect race conditions under flaky network',
      due_date: today,
      due_time: '18:00',
      duration_min: 30,
      priority: 2,
      status: 'todo',
      tags: ['review'],
      is_completed: false,
      completed_at: null,
      recurrence: null,
      subtasks: [],
      focused_minutes: 0,
      pomodoro_sessions: 0,
      order: 1,
      created_at: stamp,
      updated_at: stamp,
    },
    {
      id: createId(),
      project_id: null,
      title: isRu
        ? 'Подготовить bash-скрипт резервного копирования PostgreSQL'
        : 'Prepare Linux backup script for PostgreSQL dumps',
      description_md: isRu
        ? 'Ротация архивов за 14 дней через `pg_dump` и проверка контрольных сумм.'
        : '14-day retention window with `pg_dump` compression and SHA-256 verification.',
      due_date: today,
      due_time: null,
      duration_min: 45,
      priority: 2,
      status: 'todo',
      tags: ['linux', 'ops'],
      is_completed: false,
      completed_at: null,
      recurrence: 'weekly',
      subtasks: [],
      focused_minutes: 0,
      pomodoro_sessions: 0,
      order: 2,
      created_at: stamp,
      updated_at: stamp,
    },
    {
      id: createId(),
      project_id: personalProjectId,
      title: isRu ? 'Тренировка в зале' : 'Gym workout',
      description_md: isRu ? 'Базовая силовая + 15 минут заминки.' : 'Compound lifts + 15m mobility.',
      due_date: tomorrow,
      due_time: '19:30',
      duration_min: 60,
      priority: 1,
      status: 'todo',
      tags: ['health'],
      is_completed: false,
      completed_at: null,
      recurrence: null,
      subtasks: [],
      focused_minutes: 0,
      pomodoro_sessions: 0,
      order: 3,
      created_at: stamp,
      updated_at: stamp,
    },
    {
      id: createId(),
      project_id: personalProjectId,
      title: isRu ? 'Продлить домен и проверить DNS-записи' : 'Renew domain and audit DNS records',
      description_md: '',
      due_date: in3Days,
      due_time: null,
      duration_min: 15,
      priority: 0,
      status: 'todo',
      tags: ['admin'],
      is_completed: false,
      completed_at: null,
      recurrence: null,
      subtasks: [],
      focused_minutes: 0,
      pomodoro_sessions: 0,
      order: 4,
      created_at: stamp,
      updated_at: stamp,
    },
  ]

  return { projects, tasks }
}

function normalizeHydratedTask(raw: Task): Task {
  const isCompleted = Boolean(raw.is_completed)
  const status: TaskStatus = isCompleted
    ? 'done'
    : raw.status === 'in_progress'
      ? 'in_progress'
      : 'todo'
  return {
    ...raw,
    status,
    focused_minutes: typeof raw.focused_minutes === 'number' ? raw.focused_minutes : 0,
    pomodoro_sessions: typeof raw.pomodoro_sessions === 'number' ? raw.pomodoro_sessions : 0,
    subtasks: Array.isArray(raw.subtasks) ? raw.subtasks : [],
    tags: Array.isArray(raw.tags) ? raw.tags : [],
  }
}

function buildNextRecurringTask(completedTask: Task, existingTasks: Task[], now: string): Task | null {
  if (!completedTask.recurrence) return null
  const nextDueDate = computeNextRecurrenceDateISO(
    completedTask.due_date,
    completedTask.recurrence
  )

  // Overdue tasks use the local day for scheduling. Identify the next
  // occurrence by its position in the series so different clocks agree.
  const previous = /^repeat:(.+):(\d+)$/.exec(completedTask.id)
  const rootId = previous?.[1] ?? completedTask.id
  const occurrenceId = `repeat:${rootId}:${Number(previous?.[2] ?? 0) + 1}`
  if (existingTasks.some((task) => task.id === occurrenceId)) return null

  const minOrder =
    existingTasks.length > 0 ? Math.min(...existingTasks.map((t) => t.order)) - 1 : 0

  return {
    id: occurrenceId,
    project_id: completedTask.project_id,
    title: completedTask.title,
    description_md: completedTask.description_md,
    due_date: nextDueDate,
    due_time: completedTask.due_time,
    duration_min: completedTask.duration_min,
    priority: completedTask.priority,
    status: 'todo',
    tags: [...completedTask.tags],
    is_completed: false,
    completed_at: null,
    recurrence: completedTask.recurrence,
    subtasks: completedTask.subtasks.map((sub, index) => ({
      id: `${occurrenceId}:${index}`,
      title: sub.title,
      is_completed: false,
    })),
    focused_minutes: 0,
    pomodoro_sessions: 0,
    order: minOrder,
    created_at: now,
    updated_at: now,
  }
}

function clearMissingDefaultProject(projects: Project[]) {
  const settings = useSettingsStore.getState()
  const id = settings.cloud.defaultProjectId
  if (id && !projects.some((p) => p.id === id)) {
    settings.updateCloudSettings({ defaultProjectId: null })
  }
}

const seed = createInitialData()

export const useTaskStore = create<TaskStoreState>()(
  persist(
    (set, get) => ({
      projects: seed.projects,
      tasks: seed.tasks,
      activeView: { type: 'smart', id: 'today' },
      taskLayoutMode: 'list',
      selectedTaskId: seed.tasks[0]?.id ?? null,
      selectedTaskIds: [],
      lastSelectedAnchorId: null,
      activeSection: 'tasks',
      isSearchOpen: false,
      isSidebarOpen: false,
      isZenMode: false,
      isMobileQuickAddOpen: false,
      isMobileMoreOpen: false,
      hasHydrated: false,

      addTask: (input) => {
        const now = new Date().toISOString()
        const existingTasks = get().tasks
        const minOrder =
          existingTasks.length > 0
            ? Math.min(...existingTasks.map((t) => t.order)) - 1
            : 0

        const status: TaskStatus = input.status ?? 'todo'
        const isCompleted = status === 'done'

        const task: Task = {
          id: createId(),
          project_id: input.project_id ?? null,
          title: input.title.trim(),
          description_md: input.description_md ?? '',
          due_date: input.due_date ?? null,
          due_time: input.due_time ?? null,
          duration_min: input.duration_min ?? null,
          priority: input.priority ?? 0,
          status,
          tags: input.tags ?? [],
          is_completed: isCompleted,
          completed_at: isCompleted ? now : null,
          recurrence: input.recurrence ?? null,
          subtasks: [],
          focused_minutes: 0,
          pomodoro_sessions: 0,
          order: minOrder,
          created_at: now,
          updated_at: now,
        }

        set((state) => ({
          tasks: [task, ...state.tasks],
        }))

        syncEngine.enqueueTaskUpsert(task)
        return task
      },

      duplicateTask: (id) => {
        const source = get().tasks.find((t) => t.id === id)
        if (!source) return null
        const now = new Date().toISOString()
        const existingTasks = get().tasks
        const minOrder =
          existingTasks.length > 0
            ? Math.min(...existingTasks.map((t) => t.order)) - 1
            : 0

        const copy: Task = {
          ...source,
          id: createId(),
          title: source.title,
          is_completed: false,
          completed_at: null,
          status: source.status === 'done' ? 'todo' : source.status,
          subtasks: source.subtasks.map((sub) => ({
            id: createId(),
            title: sub.title,
            is_completed: sub.is_completed,
          })),
          tags: [...source.tags],
          focused_minutes: 0,
          pomodoro_sessions: 0,
          order: minOrder,
          created_at: now,
          updated_at: now,
        }

        set((state) => ({
          tasks: [copy, ...state.tasks],
          selectedTaskId: copy.id,
        }))
        syncEngine.enqueueTaskUpsert(copy)
        return copy
      },

      updateTask: (id, patch) => {
        const previous = get().tasks.find((t) => t.id === id) ?? null
        const now = new Date().toISOString()
        let updatedTask: Task | null = null
        set((state) => ({
          tasks: state.tasks.map((task) => {
            if (task.id !== id) return task
            const nextStatus = patch.status ?? task.status
            const nextCompleted =
              patch.status !== undefined ? patch.status === 'done' : task.is_completed
            updatedTask = {
              ...task,
              ...patch,
              status: nextStatus,
              is_completed: nextCompleted,
              completed_at:
                patch.status !== undefined
                  ? nextCompleted
                    ? task.completed_at ?? now
                    : null
                  : task.completed_at,
              updated_at: now,
            }
            return updatedTask
          }),
        }))
        if (updatedTask) {
          syncEngine.enqueueTaskUpsert(updatedTask)
          if (
            previous &&
            patch.due_date !== undefined &&
            patch.due_date !== previous.due_date
          ) {
            const snapshot = { ...previous }
            useUndoStore.getState().pushUndo({
              messageKey: 'taskRescheduled',
              onUndo: () => {
                const restored: Task = {
                  ...snapshot,
                  updated_at: new Date().toISOString(),
                }
                set((state) => ({
                  tasks: state.tasks.map((t) => (t.id === restored.id ? restored : t)),
                }))
                syncEngine.enqueueTaskUpsert(restored)
              },
            })
          }
        }
      },

      deleteTask: (id) => {
        const target = get().tasks.find((task) => task.id === id)
        const targetIndex = get().tasks.findIndex((task) => task.id === id)
        const prevSelectedId = get().selectedTaskId
        const now = new Date().toISOString()
        set((state) => ({
          tasks: state.tasks.filter((task) => task.id !== id),
          selectedTaskId: state.selectedTaskId === id ? null : state.selectedTaskId,
          selectedTaskIds: state.selectedTaskIds.filter((item) => item !== id),
        }))
        if (target) {
          syncEngine.enqueueTaskDelete(target, now)
          const snapshot = { ...target }
          useUndoStore.getState().pushUndo({
            messageKey: 'taskDeleted',
            onUndo: () => {
              const restored: Task = {
                ...snapshot,
                updated_at: new Date().toISOString(),
              }
              set((state) => {
                if (state.tasks.some((t) => t.id === restored.id)) return state
                const copy = [...state.tasks]
                const insertAt = Math.min(Math.max(0, targetIndex), copy.length)
                copy.splice(insertAt, 0, restored)
                return {
                  tasks: copy,
                  selectedTaskId:
                    prevSelectedId === restored.id ? restored.id : state.selectedTaskId,
                }
              })
              syncEngine.enqueueTaskUpsert(restored)
            },
          })
        }
      },

      toggleTaskComplete: (id) => {
        const target = get().tasks.find((t) => t.id === id)
        if (!target) return
        const nextStatus: TaskStatus = target.is_completed ? 'todo' : 'done'
        get().setTaskStatus(id, nextStatus)
      },

      setTaskStatus: (id, status) => {
        const previous = get().tasks.find((t) => t.id === id) ?? null
        const now = new Date().toISOString()
        let updatedTask: Task | null = null
        let spawnedTask: Task | null = null

        set((state) => {
          const current = state.tasks.find((t) => t.id === id)
          if (!current) return state

          const nextCompleted = status === 'done'
          const becameCompleted = !current.is_completed && nextCompleted

          updatedTask = {
            ...current,
            status,
            is_completed: nextCompleted,
            completed_at: nextCompleted ? current.completed_at ?? now : null,
            updated_at: now,
          }

          if (becameCompleted && current.recurrence) {
            spawnedTask = buildNextRecurringTask(current, state.tasks, now)
          }

          const mapped = state.tasks.map((t) => (t.id === id && updatedTask ? updatedTask : t))
          return {
            tasks: spawnedTask ? [spawnedTask, ...mapped] : mapped,
            selectedTaskIds: nextCompleted
              ? state.selectedTaskIds.filter((item) => item !== id)
              : state.selectedTaskIds,
          }
        })

        if (updatedTask) {
          syncEngine.enqueueTaskUpsert(updatedTask)
        }
        if (spawnedTask) {
          syncEngine.enqueueTaskUpsert(spawnedTask)
        }

        if (previous && previous.is_completed !== (status === 'done')) {
          const snapshot = { ...previous }
          const spawnedSnapshot = spawnedTask ? { ...(spawnedTask as Task) } : null
          useUndoStore.getState().pushUndo({
            messageKey: status === 'done' ? 'taskCompleted' : 'taskReopened',
            onUndo: () => {
              const undoTime = new Date().toISOString()
              const restored: Task = {
                ...snapshot,
                updated_at: undoTime,
              }
              set((state) => ({
                tasks: state.tasks
                  .filter((t) => (spawnedSnapshot ? t.id !== spawnedSnapshot.id : true))
                  .map((t) => (t.id === restored.id ? restored : t)),
              }))
              syncEngine.enqueueTaskUpsert(restored)
              if (spawnedSnapshot) {
                syncEngine.enqueueTaskDelete(spawnedSnapshot, undoTime)
              }
            },
          })
        }
      },

      toggleTaskSelection: (id, orderedVisibleIds, shiftKey) => {
        set((state) => {
          const current = new Set(state.selectedTaskIds)
          const anchor = state.lastSelectedAnchorId

          if (
            shiftKey &&
            anchor &&
            orderedVisibleIds &&
            orderedVisibleIds.includes(anchor) &&
            orderedVisibleIds.includes(id)
          ) {
            const startIdx = orderedVisibleIds.indexOf(anchor)
            const endIdx = orderedVisibleIds.indexOf(id)
            const [from, to] =
              startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx]
            for (let i = from; i <= to; i += 1) {
              current.add(orderedVisibleIds[i])
            }
            return {
              selectedTaskIds: Array.from(current),
              lastSelectedAnchorId: id,
            }
          }

          if (current.has(id)) {
            current.delete(id)
          } else {
            current.add(id)
          }

          return {
            selectedTaskIds: Array.from(current),
            lastSelectedAnchorId: id,
          }
        })
      },

      selectAllTasks: (ids) =>
        set({
          selectedTaskIds: Array.from(new Set(ids)),
          lastSelectedAnchorId: ids[ids.length - 1] ?? null,
        }),

      clearTaskSelection: () =>
        set({
          selectedTaskIds: [],
          lastSelectedAnchorId: null,
        }),

      bulkCompleteTasks: (ids) => {
        if (ids.length === 0) return
        const idSet = new Set(ids)
        const now = new Date().toISOString()
        const snapshots: Task[] = []
        const updatedList: Task[] = []
        const spawnedList: Task[] = []

        set((state) => {
          const workingTasks = [...state.tasks]
          const mapped = workingTasks.map((task) => {
            if (!idSet.has(task.id) || task.is_completed) return task
            snapshots.push({ ...task })
            const next: Task = {
              ...task,
              status: 'done',
              is_completed: true,
              completed_at: task.completed_at ?? now,
              updated_at: now,
            }
            updatedList.push(next)
            if (task.recurrence) {
              const spawned = buildNextRecurringTask(
                task,
                [...spawnedList, ...workingTasks],
                now
              )
              if (spawned) spawnedList.push(spawned)
            }
            return next
          })

          return {
            tasks: [...spawnedList, ...mapped],
            selectedTaskIds: [],
            lastSelectedAnchorId: null,
          }
        })

        for (const t of updatedList) syncEngine.enqueueTaskUpsert(t)
        for (const s of spawnedList) syncEngine.enqueueTaskUpsert(s)

        if (snapshots.length > 0) {
          useUndoStore.getState().pushUndo({
            messageKey: 'bulkCompleted',
            count: snapshots.length,
            onUndo: () => {
              const undoTime = new Date().toISOString()
              const snapMap = new Map(snapshots.map((s) => [s.id, s]))
              const spawnedIds = new Set(spawnedList.map((s) => s.id))
              const restoredTasks: Task[] = []

              set((state) => ({
                tasks: state.tasks
                  .filter((t) => !spawnedIds.has(t.id))
                  .map((t) => {
                    const snap = snapMap.get(t.id)
                    if (!snap) return t
                    const restored = { ...snap, updated_at: undoTime }
                    restoredTasks.push(restored)
                    return restored
                  }),
              }))

              for (const r of restoredTasks) syncEngine.enqueueTaskUpsert(r)
              for (const sp of spawnedList) syncEngine.enqueueTaskDelete(sp, undoTime)
            },
          })
        }
      },

      bulkUpdateTasks: (ids, patch) => {
        if (ids.length === 0) return
        const idSet = new Set(ids)
        const now = new Date().toISOString()
        const snapshots: Task[] = []
        const updatedList: Task[] = []

        set((state) => ({
          tasks: state.tasks.map((task) => {
            if (!idSet.has(task.id)) return task
            snapshots.push({ ...task })
            const nextStatus = patch.status ?? task.status
            const nextCompleted =
              patch.status !== undefined ? patch.status === 'done' : task.is_completed
            const next: Task = {
              ...task,
              ...patch,
              status: nextStatus,
              is_completed: nextCompleted,
              completed_at:
                patch.status !== undefined
                  ? nextCompleted
                    ? task.completed_at ?? now
                    : null
                  : task.completed_at,
              updated_at: now,
            }
            updatedList.push(next)
            return next
          }),
          selectedTaskIds: [],
          lastSelectedAnchorId: null,
        }))

        for (const t of updatedList) syncEngine.enqueueTaskUpsert(t)

        if (snapshots.length > 0) {
          useUndoStore.getState().pushUndo({
            messageKey: 'bulkUpdated',
            count: snapshots.length,
            onUndo: () => {
              const undoTime = new Date().toISOString()
              const snapMap = new Map(snapshots.map((s) => [s.id, s]))
              const restoredTasks: Task[] = []
              set((state) => ({
                tasks: state.tasks.map((t) => {
                  const snap = snapMap.get(t.id)
                  if (!snap) return t
                  const restored = { ...snap, updated_at: undoTime }
                  restoredTasks.push(restored)
                  return restored
                }),
              }))
              for (const r of restoredTasks) syncEngine.enqueueTaskUpsert(r)
            },
          })
        }
      },

      bulkDeleteTasks: (ids) => {
        if (ids.length === 0) return
        const idSet = new Set(ids)
        const now = new Date().toISOString()
        const removed: Task[] = []

        set((state) => {
          for (const task of state.tasks) {
            if (idSet.has(task.id)) removed.push({ ...task })
          }
          return {
            tasks: state.tasks.filter((task) => !idSet.has(task.id)),
            selectedTaskId:
              state.selectedTaskId && idSet.has(state.selectedTaskId)
                ? null
                : state.selectedTaskId,
            selectedTaskIds: [],
            lastSelectedAnchorId: null,
          }
        })

        for (const t of removed) syncEngine.enqueueTaskDelete(t, now)

        if (removed.length > 0) {
          useUndoStore.getState().pushUndo({
            messageKey: 'bulkDeleted',
            count: removed.length,
            onUndo: () => {
              const undoTime = new Date().toISOString()
              const restored = removed.map((t) => ({ ...t, updated_at: undoTime }))
              set((state) => {
                const existingIds = new Set(state.tasks.map((t) => t.id))
                const toInsert = restored.filter((r) => !existingIds.has(r.id))
                return {
                  tasks: [...toInsert, ...state.tasks].sort((a, b) => a.order - b.order),
                }
              })
              for (const r of restored) syncEngine.enqueueTaskUpsert(r)
            },
          })
        }
      },

      addFocusMinutesToTask: (id, minutes) => {
        if (minutes <= 0) return
        const now = new Date().toISOString()
        let updatedTask: Task | null = null
        set((state) => ({
          tasks: state.tasks.map((task) => {
            if (task.id !== id) return task
            updatedTask = {
              ...task,
              focused_minutes: (task.focused_minutes ?? 0) + minutes,
              pomodoro_sessions: (task.pomodoro_sessions ?? 0) + 1,
              updated_at: now,
            }
            return updatedTask
          }),
        }))
        if (updatedTask) {
          syncEngine.enqueueTaskUpsert(updatedTask)
        }
      },

      rolloverOverdueTasks: () => {
        const today = getTodayISO()
        const now = new Date().toISOString()
        const rolled: Task[] = []
        set((state) => ({
          tasks: state.tasks.map((task) => {
            if (task.is_completed || !task.due_date || task.due_date >= today) {
              return task
            }
            const next: Task = {
              ...task,
              due_date: today,
              updated_at: now,
            }
            rolled.push(next)
            return next
          }),
        }))
        for (const task of rolled) {
          syncEngine.enqueueTaskUpsert(task)
        }
        return rolled.length
      },

      reorderTasks: (activeId, overId) => {
        if (activeId === overId) return
        const changedTasks: Task[] = []
        set((state) => {
          const sorted = [...state.tasks].sort((a, b) => a.order - b.order)
          const oldIndex = sorted.findIndex((t) => t.id === activeId)
          const newIndex = sorted.findIndex((t) => t.id === overId)
          if (oldIndex === -1 || newIndex === -1) return state

          const moved = arrayMove(sorted, oldIndex, newIndex)
          const now = new Date().toISOString()
          const updated = moved.map((task, idx) => {
            if (task.order === idx) return task
            const nextTask: Task = { ...task, order: idx, updated_at: now }
            changedTasks.push(nextTask)
            return nextTask
          })
          return { tasks: updated }
        })
        for (const task of changedTasks) {
          syncEngine.enqueueTaskUpsert(task)
        }
      },

      addSubtask: (taskId, title) => {
        const trimmed = title.trim()
        if (!trimmed) return
        const now = new Date().toISOString()
        let updatedTask: Task | null = null
        set((state) => ({
          tasks: state.tasks.map((task) => {
            if (task.id !== taskId) return task
            updatedTask = {
              ...task,
              subtasks: [
                ...task.subtasks,
                { id: createId(), title: trimmed, is_completed: false },
              ],
              updated_at: now,
            }
            return updatedTask
          }),
        }))
        if (updatedTask) {
          syncEngine.enqueueTaskUpsert(updatedTask)
        }
      },

      toggleSubtask: (taskId, subtaskId) => {
        const now = new Date().toISOString()
        let updatedTask: Task | null = null
        set((state) => ({
          tasks: state.tasks.map((task) => {
            if (task.id !== taskId) return task
            updatedTask = {
              ...task,
              subtasks: task.subtasks.map((sub) =>
                sub.id === subtaskId
                  ? { ...sub, is_completed: !sub.is_completed }
                  : sub
              ),
              updated_at: now,
            }
            return updatedTask
          }),
        }))
        if (updatedTask) {
          syncEngine.enqueueTaskUpsert(updatedTask)
        }
      },

      updateSubtask: (taskId, subtaskId, title) => {
        const now = new Date().toISOString()
        let updatedTask: Task | null = null
        set((state) => ({
          tasks: state.tasks.map((task) => {
            if (task.id !== taskId) return task
            updatedTask = {
              ...task,
              subtasks: task.subtasks.map((sub) =>
                sub.id === subtaskId ? { ...sub, title } : sub
              ),
              updated_at: now,
            }
            return updatedTask
          }),
        }))
        if (updatedTask) {
          syncEngine.enqueueTaskUpsert(updatedTask)
        }
      },

      deleteSubtask: (taskId, subtaskId) => {
        const now = new Date().toISOString()
        let updatedTask: Task | null = null
        set((state) => ({
          tasks: state.tasks.map((task) => {
            if (task.id !== taskId) return task
            updatedTask = {
              ...task,
              subtasks: task.subtasks.filter((sub) => sub.id !== subtaskId),
              updated_at: now,
            }
            return updatedTask
          }),
        }))
        if (updatedTask) {
          syncEngine.enqueueTaskUpsert(updatedTask)
        }
      },

      addTagToTask: (taskId, rawTag) => {
        const tag = rawTag.trim().replace(/^#/, '').toLowerCase()
        if (!tag) return
        const now = new Date().toISOString()
        let updatedTask: Task | null = null
        set((state) => ({
          tasks: state.tasks.map((task) => {
            if (task.id !== taskId) return task
            if (task.tags.includes(tag)) return task
            updatedTask = { ...task, tags: [...task.tags, tag], updated_at: now }
            return updatedTask
          }),
        }))
        if (updatedTask) {
          syncEngine.enqueueTaskUpsert(updatedTask)
        }
      },

      removeTagFromTask: (taskId, tag) => {
        const now = new Date().toISOString()
        let updatedTask: Task | null = null
        set((state) => ({
          tasks: state.tasks.map((task) => {
            if (task.id !== taskId) return task
            updatedTask = {
              ...task,
              tags: task.tags.filter((item) => item !== tag),
              updated_at: now,
            }
            return updatedTask
          }),
        }))
        if (updatedTask) {
          syncEngine.enqueueTaskUpsert(updatedTask)
        }
      },

      addProject: (input) => {
        const now = new Date().toISOString()
        const existing = get().projects
        const maxOrder =
          existing.length > 0 ? Math.max(...existing.map((p) => p.order)) : -1

        const project: Project = {
          id: createId(),
          name: input.name.trim(),
          color: input.color,
          icon: input.icon,
          order: maxOrder + 1,
          created_at: now,
          updated_at: now,
        }

        set((state) => ({
          projects: [...state.projects, project],
        }))

        syncEngine.enqueueProjectUpsert(project)
        return project
      },

      updateProject: (id, patch) => {
        const now = new Date().toISOString()
        let updatedProject: Project | null = null
        set((state) => ({
          projects: state.projects.map((project) => {
            if (project.id !== id) return project
            updatedProject = { ...project, ...patch, updated_at: now }
            return updatedProject
          }),
        }))
        if (updatedProject) {
          syncEngine.enqueueProjectUpsert(updatedProject)
        }
      },

      deleteProject: (id) => {
        const now = new Date().toISOString()
        const targetProject = get().projects.find((p) => p.id === id)
        const updatedTasks: Task[] = []
        set((state) => ({
          projects: state.projects.filter((project) => project.id !== id),
          tasks: state.tasks.map((task) => {
            if (task.project_id !== id) return task
            const nextTask: Task = { ...task, project_id: null, updated_at: now }
            updatedTasks.push(nextTask)
            return nextTask
          }),
          activeView:
            state.activeView.type === 'project' && state.activeView.id === id
              ? { type: 'smart', id: 'inbox' }
              : state.activeView,
        }))
        clearMissingDefaultProject(get().projects)
        if (targetProject) {
          syncEngine.enqueueProjectDelete(targetProject, now)
        }
        for (const task of updatedTasks) {
          syncEngine.enqueueTaskUpsert(task)
        }
      },

      importProjectsAndTasks: (incomingProjects, incomingTasks, mode) => {
        const normalizedIncomingTasks = incomingTasks.map(normalizeHydratedTask)
        if (mode === 'replace') {
          const now = new Date().toISOString()
          const oldProjects = get().projects
          const oldTasks = get().tasks
          const nextProjIds = new Set(incomingProjects.map((p) => p.id))
          const nextTaskIds = new Set(normalizedIncomingTasks.map((t) => t.id))

          set({
            projects: incomingProjects,
            tasks: normalizedIncomingTasks,
            selectedTaskId: normalizedIncomingTasks[0]?.id ?? null,
          })

          clearMissingDefaultProject(incomingProjects)
          for (const p of oldProjects) {
            if (!nextProjIds.has(p.id)) syncEngine.enqueueProjectDelete(p, now)
          }
          for (const t of oldTasks) {
            if (!nextTaskIds.has(t.id)) syncEngine.enqueueTaskDelete(t, now)
          }
          for (const p of incomingProjects) syncEngine.enqueueProjectUpsert(p)
          for (const t of normalizedIncomingTasks) syncEngine.enqueueTaskUpsert(t)
          return
        }

        // Merge mode
        const projMap = new Map(get().projects.map((p) => [p.id, p]))
        for (const p of incomingProjects) {
          projMap.set(p.id, p)
          syncEngine.enqueueProjectUpsert(p)
        }

        const taskMap = new Map(get().tasks.map((t) => [t.id, t]))
        for (const t of normalizedIncomingTasks) {
          taskMap.set(t.id, t)
          syncEngine.enqueueTaskUpsert(t)
        }

        set({
          projects: Array.from(projMap.values()).sort((a, b) => a.order - b.order),
          tasks: Array.from(taskMap.values()).sort((a, b) => a.order - b.order),
        })
      },

      loadSampleTasks: () => {
        const sample = createInitialData({
          lang: useSettingsStore.getState().cloud.language,
          timestampIso: new Date().toISOString(),
        })
        get().importProjectsAndTasks(sample.projects, sample.tasks, 'merge')
      },

      resetToFreshSeed: () => {
        const fresh = createInitialData({
          lang: useSettingsStore.getState().cloud.language,
        })
        set({
          projects: fresh.projects,
          tasks: fresh.tasks,
          activeView: { type: 'smart', id: 'today' },
          taskLayoutMode: 'list',
          selectedTaskId: null,
          selectedTaskIds: [],
          lastSelectedAnchorId: null,
        })
      },

      // Remote Sync actions (never enqueue back)
      applyRemoteProjects: (projects) =>
        set((state) => ({
          projects,
          activeView:
            state.activeView.type === 'project' &&
            !projects.some((p) => p.id === state.activeView.id)
              ? { type: 'smart', id: 'inbox' }
              : state.activeView,
        })),

      applyRemoteTasks: (tasks) =>
        set((state) => ({
          tasks: tasks.map(normalizeHydratedTask),
          selectedTaskId:
            state.selectedTaskId && tasks.some((t) => t.id === state.selectedTaskId)
              ? state.selectedTaskId
              : null,
        })),

      upsertRemoteProject: (project) =>
        set((state) => {
          const exists = state.projects.some((p) => p.id === project.id)
          if (!exists) {
            return { projects: [...state.projects, project] }
          }
          return {
            projects: state.projects.map((p) => {
              if (p.id !== project.id) return p
              if (p.updated_at && project.updated_at && Date.parse(p.updated_at) > Date.parse(project.updated_at)) {
                return p
              }
              return project
            }),
          }
        }),

      removeRemoteProject: (id) => {
        set((state) => ({
          projects: state.projects.filter((p) => p.id !== id),
          tasks: state.tasks.map((t) =>
            t.project_id === id ? { ...t, project_id: null } : t
          ),
          activeView:
            state.activeView.type === 'project' && state.activeView.id === id
              ? { type: 'smart', id: 'inbox' }
              : state.activeView,
        }))
        clearMissingDefaultProject(get().projects)
      },

      upsertRemoteTask: (rawTask) => {
        const task = normalizeHydratedTask(rawTask)
        set((state) => {
          const exists = state.tasks.some((t) => t.id === task.id)
          if (!exists) {
            return { tasks: [task, ...state.tasks] }
          }
          return {
            tasks: state.tasks.map((t) => {
              if (t.id !== task.id) return t
              if (Date.parse(t.updated_at) > Date.parse(task.updated_at)) return t
              return task
            }),
          }
        })
      },

      removeRemoteTask: (id) =>
        set((state) => ({
          tasks: state.tasks.filter((t) => t.id !== id),
          selectedTaskId: state.selectedTaskId === id ? null : state.selectedTaskId,
        })),

      setActiveView: (view) =>
        set({
          activeView: view,
          activeSection: 'tasks',
          isSidebarOpen: false,
          isMobileMoreOpen: false,
          selectedTaskIds: [],
          lastSelectedAnchorId: null,
        }),
      setTaskLayoutMode: (taskLayoutMode) => set({ taskLayoutMode }),
      selectTask: (id) => set({ selectedTaskId: id }),
      setActiveSection: (section) =>
        set({
          activeSection: section,
          isSidebarOpen: false,
          isMobileMoreOpen: false,
          selectedTaskIds: [],
          lastSelectedAnchorId: null,
        }),
      setSearchOpen: (open) => set({ isSearchOpen: open }),
      setSidebarOpen: (open) => set({ isSidebarOpen: open }),
      setZenMode: (isZenMode) => set({ isZenMode }),
      toggleZenMode: () => set((state) => ({ isZenMode: !state.isZenMode })),
      setMobileQuickAddOpen: (isMobileQuickAddOpen) => set({ isMobileQuickAddOpen }),
      setMobileMoreOpen: (isMobileMoreOpen) => set({ isMobileMoreOpen }),
      setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),
    }),
    {
      name: 'tmsg-tasks-v1',
      storage: createJSONStorage(() => idbStorage),
      partialize: (state) => ({
        projects: state.projects,
        tasks: state.tasks,
        activeView: state.activeView,
        taskLayoutMode: state.taskLayoutMode,
      }),
      merge: (persisted, current) => {
        const p = (persisted as Partial<TaskStoreState> | undefined) ?? {}
        return {
          ...current,
          ...p,
          tasks: Array.isArray(p.tasks) ? p.tasks.map(normalizeHydratedTask) : current.tasks,
        }
      },
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true)
      },
    }
  )
)
