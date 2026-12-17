import type {
  DbFocusSessionRow,
  DbHabitLogRow,
  DbHabitRow,
  DbProjectRow,
  DbTaskRow,
  FocusSession,
  Habit,
  HabitIconName,
  PomodoroMode,
  Priority,
  Project,
  ProjectIconName,
  Recurrence,
  Subtask,
  Task,
  TaskStatus,
} from '@/types'

const VALID_PROJECT_ICONS: ReadonlySet<string> = new Set<ProjectIconName>([
  'folder',
  'briefcase',
  'home',
  'star',
  'heart',
  'book',
  'code',
  'dumbbell',
  'shopping-cart',
  'plane',
  'music',
  'sparkles',
])

const VALID_HABIT_ICONS: ReadonlySet<string> = new Set<HabitIconName>([
  'flame',
  'droplets',
  'book-open',
  'dumbbell',
  'brain',
  'moon',
  'coffee',
  'footprints',
  'apple',
  'code',
  'music',
  'heart',
])

const VALID_RECURRENCES: ReadonlySet<string> = new Set([
  'daily',
  'weekdays',
  'weekly',
  'monthly',
  'yearly',
])

const VALID_POMODORO_MODES: ReadonlySet<string> = new Set<PomodoroMode>([
  'focus',
  'short_break',
  'long_break',
])

function normalizeProjectIcon(value: string): ProjectIconName {
  return VALID_PROJECT_ICONS.has(value) ? (value as ProjectIconName) : 'folder'
}

function normalizeHabitIcon(value: string): HabitIconName {
  return VALID_HABIT_ICONS.has(value) ? (value as HabitIconName) : 'flame'
}

function normalizePriority(value: number): Priority {
  if (value === 1 || value === 2 || value === 3) return value
  return 0
}

function normalizeStatus(value: string | undefined, isCompleted: boolean): TaskStatus {
  if (isCompleted) return 'done'
  if (value === 'in_progress') return 'in_progress'
  return 'todo'
}

function normalizeRecurrence(value: string | null): Recurrence {
  if (value && VALID_RECURRENCES.has(value)) {
    return value as Recurrence
  }
  return null
}

function normalizePomodoroMode(value: string): PomodoroMode {
  return VALID_POMODORO_MODES.has(value) ? (value as PomodoroMode) : 'focus'
}

function normalizeSubtasks(raw: unknown): Subtask[] {
  if (!Array.isArray(raw)) return []
  const result: Subtask[] = []
  for (const item of raw) {
    if (
      typeof item === 'object' &&
      item !== null &&
      typeof (item as Record<string, unknown>).id === 'string' &&
      typeof (item as Record<string, unknown>).title === 'string'
    ) {
      const rec = item as Record<string, unknown>
      result.push({
        id: rec.id as string,
        title: rec.title as string,
        is_completed: Boolean(rec.is_completed),
      })
    }
  }
  return result
}

export function makeHabitLogId(habitId: string, logDate: string): string {
  return `${habitId}::${logDate}`
}

// ============================================================================
// Client Model -> DB Row (without user_id; user_id is attached at push time)
// ============================================================================

export function projectToDbRow(
  project: Project,
  deletedAt: string | null = null
): Omit<DbProjectRow, 'user_id'> {
  const now = new Date().toISOString()
  return {
    id: project.id,
    name: project.name,
    color: project.color,
    icon: project.icon,
    sort_order: project.order,
    created_at: project.created_at ?? now,
    updated_at: deletedAt ?? project.updated_at ?? now,
    deleted_at: deletedAt,
  }
}

export function taskToDbRow(
  task: Task,
  deletedAt: string | null = null
): Omit<DbTaskRow, 'user_id'> {
  return {
    id: task.id,
    project_id: task.project_id,
    title: task.title,
    description_md: task.description_md,
    due_date: task.due_date,
    due_time: task.due_time,
    duration_min: task.duration_min,
    priority: task.priority,
    status: task.is_completed ? 'done' : task.status,
    tags: task.tags,
    is_completed: task.is_completed,
    completed_at: task.completed_at,
    recurrence: task.recurrence,
    subtasks: task.subtasks,
    focused_minutes: Math.max(0, task.focused_minutes ?? 0),
    pomodoro_sessions: Math.max(0, task.pomodoro_sessions ?? 0),
    sort_order: task.order,
    created_at: task.created_at,
    updated_at: deletedAt ?? task.updated_at,
    deleted_at: deletedAt,
  }
}

export function habitToDbRow(
  habit: Habit,
  deletedAt: string | null = null
): Omit<DbHabitRow, 'user_id'> {
  const now = new Date().toISOString()
  return {
    id: habit.id,
    name: habit.name,
    icon: habit.icon,
    color: habit.color,
    daily_goal: habit.daily_goal,
    unit: habit.unit,
    sort_order: habit.order,
    created_at: habit.created_at,
    updated_at: deletedAt ?? habit.updated_at ?? now,
    deleted_at: deletedAt,
  }
}

export function habitLogToDbRow(
  habitId: string,
  logDate: string,
  count: number,
  updatedAt: string,
  deletedAt: string | null = null
): Omit<DbHabitLogRow, 'user_id'> {
  return {
    id: makeHabitLogId(habitId, logDate),
    habit_id: habitId,
    log_date: logDate,
    count: Math.max(0, count),
    created_at: updatedAt,
    updated_at: deletedAt ?? updatedAt,
    deleted_at: deletedAt,
  }
}

export function focusSessionToDbRow(
  session: FocusSession,
  deletedAt: string | null = null
): Omit<DbFocusSessionRow, 'user_id'> {
  const updatedAt = deletedAt ?? session.updated_at ?? session.completed_at
  return {
    id: session.id,
    task_id: session.task_id,
    task_title: session.task_title,
    mode: session.mode,
    duration_min: session.duration_min,
    started_at: session.started_at,
    completed_at: session.completed_at,
    session_date: session.date,
    created_at: session.started_at,
    updated_at: updatedAt,
    deleted_at: deletedAt,
  }
}

// ============================================================================
// DB Row -> Client Model
// ============================================================================

export function dbRowToProject(row: DbProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    icon: normalizeProjectIcon(row.icon),
    order: row.sort_order,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export function dbRowToTask(row: DbTaskRow): Task {
  const isCompleted = Boolean(row.is_completed)
  return {
    id: row.id,
    project_id: row.project_id,
    title: row.title,
    description_md: row.description_md ?? '',
    due_date: row.due_date,
    due_time: row.due_time,
    duration_min: row.duration_min,
    priority: normalizePriority(row.priority),
    status: normalizeStatus(row.status, isCompleted),
    tags: Array.isArray(row.tags) ? row.tags : [],
    is_completed: isCompleted,
    completed_at: row.completed_at,
    recurrence: normalizeRecurrence(row.recurrence),
    subtasks: normalizeSubtasks(row.subtasks),
    focused_minutes: typeof row.focused_minutes === 'number' ? Math.max(0, row.focused_minutes) : 0,
    pomodoro_sessions:
      typeof row.pomodoro_sessions === 'number' ? Math.max(0, row.pomodoro_sessions) : 0,
    order: row.sort_order,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export function dbRowToHabit(
  row: DbHabitRow,
  existingLogs: Record<string, number> = {}
): Habit {
  return {
    id: row.id,
    name: row.name,
    icon: normalizeHabitIcon(row.icon),
    color: row.color,
    daily_goal: Math.max(1, row.daily_goal),
    unit: row.unit,
    logs: existingLogs,
    created_at: row.created_at,
    updated_at: row.updated_at,
    order: row.sort_order,
  }
}

export function dbRowToFocusSession(row: DbFocusSessionRow): FocusSession {
  return {
    id: row.id,
    task_id: row.task_id,
    task_title: row.task_title,
    mode: normalizePomodoroMode(row.mode),
    duration_min: row.duration_min,
    started_at: row.started_at,
    completed_at: row.completed_at,
    date: row.session_date,
    updated_at: row.updated_at,
  }
}
