import { addDaysISO, computeNextRecurrenceDateISO, parseISODate } from '@/lib/date-utils'
import type { ActiveView, Task, TaskStatus } from '@/types'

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

export function selectTaskView(tasks: Task[], view: ActiveView | null, todayISO: string) {
  const end = addDaysISO(6, parseISODate(todayISO)!)
  const counts = { inbox: 0, today: 0, next7: 0, completed: 0, byProject: Object.create(null) as Record<string, number> }
  const scopedTasks: Task[] = []
  const completedView = view?.type === 'smart' && view.id === 'completed'
  for (const task of tasks) {
    const inbox = task.project_id === null
    const today = task.due_date !== null && task.due_date <= todayISO
    const next7 = task.due_date !== null && task.due_date <= end
    if (task.is_completed) counts.completed++
    else {
      if (task.project_id === null) counts.inbox++
      else counts.byProject[task.project_id] = (counts.byProject[task.project_id] ?? 0) + 1
      if (today) counts.today++
      if (next7) counts.next7++
    }
    if (!view) continue // Sidebar only needs counts.
    const matches = view.type === 'project'
      ? task.project_id === view.id
      : { inbox, today, next7, completed: task.is_completed }[view.id]
    if (matches) scopedTasks.push(task)
  }
  scopedTasks.sort((a, b) => {
    if (completedView) {
      const diff = Date.parse(b.completed_at ?? b.updated_at) - Date.parse(a.completed_at ?? a.updated_at)
      if (diff) return diff
    }
    return a.order - b.order
  })
  const activeTasks = scopedTasks.filter((task) => !task.is_completed)
  const completedTasks = scopedTasks.filter((task) => task.is_completed)
  return { counts, activeTasks, completedTasks, scopedTasks, visibleTasks: completedView ? completedTasks : activeTasks }
}

export function normalizeHydratedTask(raw: Task): Task {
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

// Single and bulk edits use the same transition and keep a field-level inverse.
// Reapplying the inverse to the latest task preserves later edits to other fields.
export function changeTasks(tasks: Task[], ids: string[], patch: UpdateTaskInput, now: string) {
  const targets = new Set(ids)
  const changed: Task[] = []
  const spawned: Task[] = []
  const inverse = new Map<string, Partial<Task>>()
  const mapped = tasks.map((task) => {
    if (!targets.has(task.id)) return task
    const next = { ...task, ...patch }
    if (patch.title !== undefined && !patch.title.trim()) next.title = task.title
    if (patch.status !== undefined) {
      next.is_completed = patch.status === 'done'
      next.completed_at = next.is_completed ? task.completed_at ?? now : null
    }
    const fields = (Object.keys(next) as (keyof Task)[]).filter((key) => next[key] !== task[key])
    if (!fields.length) return task
    inverse.set(task.id, Object.fromEntries(fields.map((key) => [key, task[key]])))
    next.updated_at = now
    changed.push(next)
    if (!task.is_completed && next.is_completed && next.recurrence) {
      const occurrence = buildNextRecurringTask(next, [...spawned, ...tasks], now)
      if (occurrence) spawned.push(occurrence)
    }
    return next
  })
  return { tasks: [...spawned, ...mapped], changed, spawned, inverse }
}
