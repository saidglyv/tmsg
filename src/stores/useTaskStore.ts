import { playTone } from '@/lib/signals'
import { mobile, configure, taskOptions } from './mobile'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { arrayMove } from '@dnd-kit/sortable'
import { getTodayISO } from '@/lib/date-utils'
import { useSyncStore } from './useSyncStore'
import { idbStorage, saveFiles } from '@/lib/idb-storage'
import { syncEngine } from '@/lib/sync-engine'
import { createId } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useUndoStore } from '@/stores/useUndoStore'
import { useUiStore } from '@/stores/useUiStore'
import { createInitialData } from '@/stores/seed-tasks'
import { changeTasks, normalizeHydratedTask, type UpdateTaskInput } from '@/lib/task-domain'
import type { Priority, Project, ProjectIconName, Recurrence, Task, TaskStatus } from '@/types'

export interface CreateTaskInput {
  kind?: 'notes' | 'assigned'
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

export type { UpdateTaskInput } from '@/lib/task-domain'

interface TaskStoreState {
  projects: Project[]
  tasks: Task[]
  trash: Task[]
  recover: (id: string) => void
  purge: (id: string) => void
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

  bulkCompleteTasks: (ids: string[]) => void
  bulkUpdateTasks: (ids: string[], patch: UpdateTaskInput) => void
  bulkDeleteTasks: (ids: string[]) => void

  addSubtask: (taskId: string, title: string) => void
  toggleSubtask: (taskId: string, subtaskId: string) => void
  updateSubtask: (taskId: string, subtaskId: string, title: string) => void
  deleteSubtask: (taskId: string, subtaskId: string) => void

  replaceTag: (before: string, after: string | null) => void
  addTagToTask: (taskId: string, tag: string) => void
  removeTagFromTask: (taskId: string, tag: string) => void

  addProject: (input: { name: string; color: string; icon: ProjectIconName }) => Project
  updateProject: (id: string, patch: Partial<Pick<Project, 'name' | 'color' | 'icon'>>) => void
  deleteProject: (id: string) => void

  importProjectsAndTasks: (projects: Project[], tasks: Task[], mode: 'merge' | 'replace') => void
  loadSampleTasks: () => void
  resetToFreshSeed: () => void

  // Actions — Remote Sync (bypass local sync queue)
  applyRemoteProjects: (projects: Project[]) => void
  applyRemoteTasks: (tasks: Task[]) => void
  upsertRemoteProject: (project: Project) => void
  removeRemoteProject: (id: string) => void
  upsertRemoteTask: (task: Task) => void
  removeRemoteTask: (id: string) => void

  setHasHydrated: (hydrated: boolean) => void
}

function clearMissingDefaultProject(projects: Project[]) {
  const settings = useSettingsStore.getState()
  const id = settings.cloud.defaultProjectId
  if (id && !projects.some((p) => p.id === id)) {
    settings.updateCloudSettings({ defaultProjectId: null })
  }
}

function editTasks(ids: string[], patch: UpdateTaskInput, bulk = false) {
  if (patch.status) {
    const metadata = mobile().tasks
    ids = ids.filter((id) => !metadata[id]?.note)
    if (ids.length === 0) return
  }
  if (!ids.length) return
  const now = new Date().toISOString()
  const result = changeTasks(useTaskStore.getState().tasks, ids, patch, now, mobile())
  const { changed, spawned, inverse } = result
  const ui = useUiStore.getState()
  if (bulk) ui.clearTaskSelection()
  if (!changed.length) return
  useTaskStore.setState({ tasks: result.tasks })
  if (patch.status === 'done') playTone(mobile().tone)
  const metadata = { ...mobile().tasks }
  if (
    patch.status ||
    patch.due_date !== undefined ||
    patch.priority !== undefined ||
    patch.project_id !== undefined
  ) {
    for (const task of changed) {
      const current = metadata[task.id] ?? {}
      metadata[task.id] = {
        ...current,
        history: [{ at: now, fields: Object.keys(patch) }, ...(current.history ?? [])].slice(0, 50),
      }
      const next = spawned.find(
        (t) =>
          t.id === 'repeat:' + task.id + ':1' ||
          t.id.replace(/:\d+$/, '') === task.id.replace(/:\d+$/, '')
      )
      if (next) metadata[next.id] = { ...current, history: [] }
    }
    configure({ tasks: metadata })
  }
  if (!bulk && patch.status === 'done' && ui.selectedTaskIds.includes(ids[0])) {
    ui.toggleTaskSelection(ids[0])
  }
  for (const task of [...changed, ...spawned]) syncEngine.enqueueTaskUpsert(task)

  const fields = inverse.get(changed[0].id)!
  if (
    !bulk &&
    fields.due_date === undefined &&
    fields.priority === undefined &&
    fields.status === undefined
  )
    return
  const messageKey = bulk
    ? patch.status === 'done'
      ? 'bulkCompleted'
      : 'bulkUpdated'
    : fields.is_completed !== undefined
      ? patch.status === 'done'
        ? 'taskCompleted'
        : 'taskReopened'
      : fields.due_date !== undefined
        ? 'taskRescheduled'
        : 'taskUpdated'
  useUndoStore.getState().pushUndo({
    messageKey,
    count: changed.length,
    onUndo: () => {
      const updated_at = new Date().toISOString()
      const spawnedIds = new Set(spawned.map((task) => task.id))
      const restored: Task[] = []
      const tasks = useTaskStore
        .getState()
        .tasks.filter((task) => !spawnedIds.has(task.id))
        .map((task) => {
          const previous = inverse.get(task.id)
          if (!previous) return task
          const next = { ...task, ...previous, updated_at }
          restored.push(next)
          return next
        })
      useTaskStore.setState({ tasks })
      for (const task of restored) syncEngine.enqueueTaskUpsert(task)
      for (const task of spawned) syncEngine.enqueueTaskDelete(task, updated_at)
    },
  })
}

export const useTaskStore = create<TaskStoreState>()(
  persist(
    (set, get) => ({
      // A fresh workspace gets only the lists chosen during setup. Examples
      // are still available via loadSampleTasks; persisted data wins on merge.
      projects: [],
      tasks: [],
      trash: [],
      purge: (id) => {
        if (!get().trash.some((t) => t.id === id)) return
        if (useUndoStore.getState().current?.messageKey === 'taskDeleted')
          useUndoStore.getState().dismissUndo()
        void saveFiles(useSyncStore.getState().user?.id ?? 'local', id, []).catch(() => {})
        const tasks = { ...mobile().tasks }
        delete tasks[id]
        configure({ tasks })
        set((s) => ({ trash: s.trash.filter((t) => t.id !== id) }))
      },
      recover: (id) => {
        const task = get().trash.find((t) => t.id === id)
        if (!task) return
        if (useUndoStore.getState().current?.messageKey === 'taskDeleted')
          useUndoStore.getState().dismissUndo()
        if (!get().tasks.some((t) => t.id === id)) {
          const restored = {
            ...task,
            project_id: get().projects.some((p) => p.id === task.project_id) ? task.project_id : null,
            updated_at: new Date().toISOString(),
          }
          set((s) => ({ tasks: [restored, ...s.tasks] }))
          syncEngine.enqueueTaskUpsert(restored)
        }
        set((s) => ({ trash: s.trash.filter((t) => t.id !== id) }))
      },
      hasHydrated: false,

      addTask: (input) => {
        const now = new Date().toISOString()
        if (!input.title.trim()) throw new Error('Task title is required')
        const existingTasks = get().tasks
        const minOrder =
          existingTasks.length > 0 ? Math.min(...existingTasks.map((t) => t.order)) - 1 : 0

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
          order: mobile().bottom ? Math.max(0, ...existingTasks.map((t) => t.order)) + 1 : minOrder,
          created_at: now,
          updated_at: now,
        }

        set((state) => ({
          tasks: [task, ...state.tasks],
        }))

        syncEngine.enqueueTaskUpsert(task)
        if (input.kind === 'notes') taskOptions(task.id, { note: true })
        if (input.kind === 'assigned') taskOptions(task.id, { assigned: true })
        return task
      },

      duplicateTask: (id) => {
        const source = get().tasks.find((t) => t.id === id)
        if (!source) return null
        const now = new Date().toISOString()
        const existingTasks = get().tasks
        const minOrder =
          existingTasks.length > 0 ? Math.min(...existingTasks.map((t) => t.order)) - 1 : 0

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
        }))
        useUiStore.getState().selectTask(copy.id)
        syncEngine.enqueueTaskUpsert(copy)
        return copy
      },

      updateTask: (id, patch) => editTasks([id], patch),

      deleteTask: (id) => {
        const target = get().tasks.find((task) => task.id === id)
        const targetIndex = get().tasks.findIndex((task) => task.id === id)
        const prevSelectedId = useUiStore.getState().selectedTaskId
        const now = new Date().toISOString()
        set((state) => ({
          trash: target ? [target, ...state.trash.filter((t) => t.id !== id)] : state.trash,
          tasks: state.tasks.filter((task) => task.id !== id),
        }))
        if (target) {
          syncEngine.enqueueTaskDelete(target, now)
          useUndoStore.getState().pushUndo({
            messageKey: 'taskDeleted',
            onUndo: () => {
              const current = get().trash.find((t) => t.id === target.id)
              if (!current || get().tasks.some((t) => t.id === target.id)) return
              const restored: Task = {
                ...current,
                updated_at: new Date().toISOString(),
              }
              set((state) => {
                if (state.tasks.some((t) => t.id === restored.id)) return state
                const copy = [...state.tasks]
                const insertAt = Math.min(Math.max(0, targetIndex), copy.length)
                copy.splice(insertAt, 0, restored)
                return {
                  trash: state.trash.filter((t) => t.id !== id),
                  tasks: copy,
                }
              })
              if (prevSelectedId === restored.id) useUiStore.getState().selectTask(restored.id)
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

      setTaskStatus: (id, status) => editTasks([id], { status }),
      bulkCompleteTasks: (ids) => editTasks(ids, { status: 'done' }, true),
      bulkUpdateTasks: (ids, patch) => editTasks(ids, patch, true),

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
            trash: [...removed, ...state.trash.filter((t) => !idSet.has(t.id))],
            tasks: state.tasks.filter((task) => !idSet.has(task.id)),
          }
        })

        for (const t of removed) syncEngine.enqueueTaskDelete(t, now)

        if (removed.length > 0) {
          useUndoStore.getState().pushUndo({
            messageKey: 'bulkDeleted',
            count: removed.length,
            onUndo: () => {
              const undoTime = new Date().toISOString()
              const restored = get()
                .trash.filter((t) => idSet.has(t.id) && !get().tasks.some((x) => x.id === t.id))
                .map((t) => ({ ...t, updated_at: undoTime }))
              set((state) => {
                const existingIds = new Set(state.tasks.map((t) => t.id))
                const toInsert = restored.filter((r) => !existingIds.has(r.id))
                return {
                  trash: state.trash.filter((t) => !idSet.has(t.id)),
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
              subtasks: [...task.subtasks, { id: createId(), title: trimmed, is_completed: false }],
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
                sub.id === subtaskId ? { ...sub, is_completed: !sub.is_completed } : sub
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
              subtasks: task.subtasks.map((sub) => (sub.id === subtaskId ? { ...sub, title } : sub)),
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

      replaceTag: (before, after) => {
        if (!before || before === after) return
        const prefs = mobile()
        const rename = (tags: string[]) => [
          ...new Set(tags.flatMap((tag) => (tag === before ? (after ? [after] : []) : [tag]))),
        ]
        const now = new Date().toISOString()
        const changed: Task[] = []
        const map = (task: Task) => {
          if (!task.tags.includes(before)) return task
          const next = { ...task, tags: rename(task.tags), updated_at: now }
          changed.push(next)
          return next
        }
        set((state) => ({
          tasks: state.tasks.map(map),
          trash: state.trash.map((task) => ({ ...task, tags: rename(task.tags) })),
        }))
        for (const task of changed) syncEngine.enqueueTaskUpsert(task)
        const visibility = { ...prefs.visibility }
        if (after && visibility['#' + before]) visibility['#' + after] = visibility['#' + before]
        delete visibility['#' + before]
        configure({
          visibility,
          tags: rename(prefs.tags),
          defaultTags: rename(prefs.defaultTags),
          templates: prefs.templates.map((t) => ({ ...t, tags: rename(t.tags) })),
          filters: prefs.filters.map((f) => (after && f.tag === before ? { ...f, tag: after } : f)),
        })
        const ui = useUiStore.getState()
        if (ui.activeView.type === 'tag' && ui.activeView.id === before)
          ui.setActiveView(after ? { type: 'tag', id: after } : { type: 'smart', id: 'all' })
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
        const maxOrder = existing.length > 0 ? Math.max(...existing.map((p) => p.order)) : -1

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
        }))
        clearMissingDefaultProject(get().projects)
        if (targetProject) {
          const p = mobile()
          const layouts = { ...p.layouts },
            projects = { ...p.projects },
            visibility = { ...p.visibility }
          delete layouts[id]
          delete projects[id]
          delete visibility[id]
          configure({
            layouts,
            projects,
            visibility,
            pins: p.pins.filter((x) => x !== id),
            filters: p.filters.map((f) => (f.project === id ? { ...f, project: 'inbox' } : f)),
          })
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
            trash: [],
          })

          useUiStore.getState().selectTask(normalizedIncomingTasks[0]?.id ?? null)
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
        set({ ...fresh, trash: [] })
        useUiStore.getState().resetWorkspaceUi()
      },

      // Remote Sync actions (never enqueue back)
      applyRemoteProjects: (projects) => set({ projects }),
      applyRemoteTasks: (tasks) => set({ tasks: tasks.map(normalizeHydratedTask) }),

      upsertRemoteProject: (project) =>
        set((state) => {
          const exists = state.projects.some((p) => p.id === project.id)
          if (!exists) {
            return { projects: [...state.projects, project] }
          }
          return {
            projects: state.projects.map((p) => {
              if (p.id !== project.id) return p
              if (
                p.updated_at &&
                project.updated_at &&
                Date.parse(p.updated_at) > Date.parse(project.updated_at)
              ) {
                return p
              }
              return project
            }),
          }
        }),

      removeRemoteProject: (id) => {
        set((state) => ({
          projects: state.projects.filter((p) => p.id !== id),
          tasks: state.tasks.map((t) => (t.project_id === id ? { ...t, project_id: null } : t)),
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
        })),

      setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),
    }),
    {
      name: 'tmsg-tasks-v1',
      storage: createJSONStorage(() => idbStorage),
      partialize: (state) => ({
        projects: state.projects,
        trash: state.trash,
        tasks: state.tasks,
      }),
      merge: (persisted, current) => {
        const p = (persisted as Partial<TaskStoreState> | undefined) ?? {}
        return {
          ...current,
          trash: Array.isArray(p.trash) ? p.trash.map(normalizeHydratedTask) : [],
          projects: Array.isArray(p.projects) ? p.projects : current.projects,
          tasks: Array.isArray(p.tasks) ? p.tasks.map(normalizeHydratedTask) : current.tasks,
        }
      },
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true)
      },
    }
  )
)

// Keep references valid after deletes, imports and remote reconciliation.
// UI changes never go through the persisted store.
useTaskStore.subscribe(({ tasks, projects }, previous) => {
  const ui = useUiStore.getState()
  const view = ui.activeView
  if (
    projects !== previous.projects &&
    view.type === 'project' &&
    !projects.some((p) => p.id === view.id)
  ) {
    ui.setActiveView({ type: 'smart', id: 'inbox' })
  }
  if (tasks === previous.tasks) return
  if (ui.selectedTaskId && !tasks.some((task) => task.id === ui.selectedTaskId)) ui.selectTask(null)
  if (ui.selectedTaskIds.length) {
    const remaining = new Set(tasks.map((t) => t.id))
    const selected = ui.selectedTaskIds.filter((id) => remaining.has(id))
    if (selected.length !== ui.selectedTaskIds.length) ui.selectAllTasks(selected)
  }
})
