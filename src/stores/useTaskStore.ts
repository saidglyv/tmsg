import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { arrayMove } from '@dnd-kit/sortable'
import { detectSystemLanguage } from '@/i18n'
import { addDaysISO, computeNextRecurrenceDateISO, getTodayISO } from '@/lib/date-utils'
import { idbStorage } from '@/lib/idb-storage'
import { syncEngine } from '@/lib/sync-engine'
import type {
  ActiveView,
  AppSection,
  Priority,
  Project,
  ProjectIconName,
  Recurrence,
  Task,
  TaskLayoutMode,
  TaskStatus,
} from '@/types'

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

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
  activeSection: AppSection
  isSearchOpen: boolean
  isSidebarOpen: boolean
  hasHydrated: boolean

  // Actions — Tasks
  addTask: (input: CreateTaskInput) => Task
  updateTask: (id: string, patch: UpdateTaskInput) => void
  deleteTask: (id: string) => void
  toggleTaskComplete: (id: string) => void
  setTaskStatus: (id: string, status: TaskStatus) => void
  addFocusMinutesToTask: (id: string, minutes: number) => void
  rolloverOverdueTasks: () => number
  reorderTasks: (activeId: string, overId: string) => void

  // Actions — Subtasks
  addSubtask: (taskId: string, title: string) => void
  toggleSubtask: (taskId: string, subtaskId: string) => void
  updateSubtask: (taskId: string, subtaskId: string, title: string) => void
  deleteSubtask: (taskId: string, subtaskId: string) => void

  // Actions — Tags
  addTagToTask: (taskId: string, tag: string) => void
  removeTagFromTask: (taskId: string, tag: string) => void

  // Actions — Projects
  addProject: (input: { name: string; color: string; icon: ProjectIconName }) => Project
  updateProject: (
    id: string,
    patch: Partial<Pick<Project, 'name' | 'color' | 'icon'>>
  ) => void
  deleteProject: (id: string) => void

  // Actions — Backup Import
  importProjectsAndTasks: (
    projects: Project[],
    tasks: Task[],
    mode: 'merge' | 'replace'
  ) => void

  // Actions — Remote Sync (bypass local sync queue)
  applyRemoteProjects: (projects: Project[]) => void
  applyRemoteTasks: (tasks: Task[]) => void
  upsertRemoteProject: (project: Project) => void
  removeRemoteProject: (id: string) => void
  upsertRemoteTask: (task: Task) => void
  removeRemoteTask: (id: string) => void

  // Actions — UI
  setActiveView: (view: ActiveView) => void
  setTaskLayoutMode: (mode: TaskLayoutMode) => void
  selectTask: (id: string | null) => void
  setActiveSection: (section: AppSection) => void
  setSearchOpen: (open: boolean) => void
  setSidebarOpen: (open: boolean) => void
  setHasHydrated: (hydrated: boolean) => void
}

function createInitialData(): { projects: Project[]; tasks: Task[] } {
  const nowIso = new Date().toISOString()
  const today = getTodayISO()
  const tomorrow = addDaysISO(1)
  const in3Days = addDaysISO(3)
  const isRu = detectSystemLanguage() === 'ru'

  const workProjectId = 'proj-work'
  const personalProjectId = 'proj-personal'

  const projects: Project[] = [
    {
      id: workProjectId,
      name: isRu ? 'Работа' : 'Work',
      color: '#5e7bff',
      icon: 'briefcase',
      order: 0,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: personalProjectId,
      name: isRu ? 'Личное' : 'Personal',
      color: '#10b981',
      icon: 'home',
      order: 1,
      created_at: nowIso,
      updated_at: nowIso,
    },
  ]

  const tasks: Task[] = [
    {
      id: 'task-welcome-1',
      project_id: null,
      title: isRu
        ? 'Попробовать умный быстрый ввод задач в tmsg'
        : 'Try smart natural-language Quick Add in tmsg',
      description_md: isRu
        ? 'Нажмите **N** и напишите, например:\n\n- `Сдать отчёт завтра в 18:00 #работа !1`\n- `Submit report tomorrow at 18:00 #work !1`\n\nВсе изменения мгновенно сохраняются в **IndexedDB** и синхронизируются через **Supabase**.'
        : 'Press **N** and type naturally:\n\n- `Submit report tomorrow at 18:00 #work !1`\n- `Design review mon 10:30 #product !2`\n\nChanges persist locally in **IndexedDB** and sync seamlessly via **Supabase**.',
      due_date: today,
      due_time: '18:00',
      duration_min: 25,
      priority: 3,
      status: 'in_progress',
      tags: isRu ? ['старт', 'tmsg'] : ['onboarding', 'tmsg'],
      is_completed: false,
      completed_at: null,
      recurrence: null,
      subtasks: [
        {
          id: 'sub-1',
          title: isRu
            ? 'Создать задачу с датой, тегом и приоритетом !1'
            : 'Capture a task with date, #project, and !1 priority',
          is_completed: true,
        },
        {
          id: 'sub-2',
          title: isRu
            ? 'Переключить вид Список / Канбан и открыть Матрицу Эйзенхауэра'
            : 'Switch between List / Kanban and explore the Eisenhower Matrix',
          is_completed: false,
        },
        {
          id: 'sub-3',
          title: isRu
            ? 'Открыть Центр настроек (Ctrl+,) и выбрать тему или язык'
            : 'Open Settings Center (Ctrl+,) to customize theme & language',
          is_completed: false,
        },
      ],
      focused_minutes: 25,
      pomodoro_sessions: 1,
      order: 0,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'task-welcome-2',
      project_id: workProjectId,
      title: isRu ? 'Подготовить план релиза v1.0' : 'Prepare v1.0 release roadmap',
      description_md: isRu
        ? '### Ключевые пункты\n- Проверить приоритеты спринта\n- Оценить задачи по длительности\n- Согласовать финальную сборку'
        : '### Key milestones\n- Review backlog priorities\n- Estimate deep work blocks\n- Finalize release checklist',
      due_date: today,
      due_time: '14:00',
      duration_min: 45,
      priority: 2,
      status: 'todo',
      tags: isRu ? ['релиз'] : ['roadmap'],
      is_completed: false,
      completed_at: null,
      recurrence: 'weekly',
      subtasks: [
        {
          id: 'sub-4',
          title: isRu ? 'Собрать статусы по задачам' : 'Review active deliverables',
          is_completed: true,
        },
        {
          id: 'sub-5',
          title: isRu ? 'Обновить документацию' : 'Update architecture docs',
          is_completed: false,
        },
      ],
      focused_minutes: 0,
      pomodoro_sessions: 0,
      order: 1,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'task-welcome-3',
      project_id: personalProjectId,
      title: isRu ? 'Вечерняя тренировка' : 'Evening workout session',
      description_md: isRu ? 'Силовая + 15 минут кардио.' : 'Strength training + 15m cardio.',
      due_date: tomorrow,
      due_time: '19:30',
      duration_min: 60,
      priority: 1,
      status: 'todo',
      tags: isRu ? ['спорт'] : ['fitness'],
      is_completed: false,
      completed_at: null,
      recurrence: null,
      subtasks: [],
      focused_minutes: 0,
      pomodoro_sessions: 0,
      order: 2,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'task-welcome-4',
      project_id: personalProjectId,
      title: isRu ? 'Заказать кофе в зёрнах' : 'Restock specialty coffee beans',
      description_md: '',
      due_date: in3Days,
      due_time: null,
      duration_min: 15,
      priority: 0,
      status: 'todo',
      tags: isRu ? ['дом'] : ['home'],
      is_completed: false,
      completed_at: null,
      recurrence: null,
      subtasks: [],
      focused_minutes: 0,
      pomodoro_sessions: 0,
      order: 3,
      created_at: nowIso,
      updated_at: nowIso,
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

  const duplicateExists = existingTasks.some(
    (t) =>
      !t.is_completed &&
      t.id !== completedTask.id &&
      t.title === completedTask.title &&
      t.project_id === completedTask.project_id &&
      t.recurrence === completedTask.recurrence &&
      t.due_date === nextDueDate
  )
  if (duplicateExists) return null

  const minOrder =
    existingTasks.length > 0 ? Math.min(...existingTasks.map((t) => t.order)) - 1 : 0

  return {
    id: createId(),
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
    subtasks: completedTask.subtasks.map((sub) => ({
      id: createId(),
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

const seed = createInitialData()

export const useTaskStore = create<TaskStoreState>()(
  persist(
    (set, get) => ({
      projects: seed.projects,
      tasks: seed.tasks,
      activeView: { type: 'smart', id: 'today' },
      taskLayoutMode: 'list',
      selectedTaskId: seed.tasks[0]?.id ?? null,
      activeSection: 'tasks',
      isSearchOpen: false,
      isSidebarOpen: false,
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

      updateTask: (id, patch) => {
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
        }
      },

      deleteTask: (id) => {
        const target = get().tasks.find((task) => task.id === id)
        const now = new Date().toISOString()
        set((state) => ({
          tasks: state.tasks.filter((task) => task.id !== id),
          selectedTaskId: state.selectedTaskId === id ? null : state.selectedTaskId,
        }))
        if (target) {
          syncEngine.enqueueTaskDelete(target, now)
        }
      },

      toggleTaskComplete: (id) => {
        const target = get().tasks.find((t) => t.id === id)
        if (!target) return
        const nextStatus: TaskStatus = target.is_completed ? 'todo' : 'done'
        get().setTaskStatus(id, nextStatus)
      },

      setTaskStatus: (id, status) => {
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
          }
        })

        if (updatedTask) {
          syncEngine.enqueueTaskUpsert(updatedTask)
        }
        if (spawnedTask) {
          syncEngine.enqueueTaskUpsert(spawnedTask)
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
              if (p.updated_at && project.updated_at && p.updated_at > project.updated_at) {
                return p
              }
              return project
            }),
          }
        }),

      removeRemoteProject: (id) =>
        set((state) => ({
          projects: state.projects.filter((p) => p.id !== id),
          tasks: state.tasks.map((t) =>
            t.project_id === id ? { ...t, project_id: null } : t
          ),
          activeView:
            state.activeView.type === 'project' && state.activeView.id === id
              ? { type: 'smart', id: 'inbox' }
              : state.activeView,
        })),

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
              if (t.updated_at > task.updated_at) return t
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
        set({ activeView: view, activeSection: 'tasks', isSidebarOpen: false }),
      setTaskLayoutMode: (taskLayoutMode) => set({ taskLayoutMode }),
      selectTask: (id) => set({ selectedTaskId: id }),
      setActiveSection: (section) =>
        set({ activeSection: section, isSidebarOpen: false }),
      setSearchOpen: (open) => set({ isSearchOpen: open }),
      setSidebarOpen: (open) => set({ isSidebarOpen: open }),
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
