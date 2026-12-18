import { getTodayISO, parseISODate, timeStringToMinutes } from '@/lib/date-utils'
import { APP_VERSION } from '@/lib/update-checker'
import { useFocusStore } from '@/stores/useFocusStore'
import { useHabitsStore } from '@/stores/useHabitsStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type {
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
  TmsgBackupPayload,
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

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function buildBackupPayload(
  source?: {
    projects: Project[]
    tasks: Task[]
    habits: Habit[]
    focus_sessions: FocusSession[]
    settings: TmsgBackupPayload['settings']
  },
  exportedAt: string = new Date().toISOString()
): TmsgBackupPayload {
  const taskState = source ?? useTaskStore.getState()
  const habitsState = source ?? useHabitsStore.getState()
  const focusState = source ?? useFocusStore.getState()
  const settings = source ? source.settings : useSettingsStore.getState().cloud

  return {
    app: 'tmsg',
    version: APP_VERSION,
    exported_at: exportedAt,
    projects: taskState.projects,
    tasks: taskState.tasks,
    habits: habitsState.habits,
    focus_sessions: focusState.focus_sessions,
    settings,
  }
}

export function exportFullJsonBackup(): void {
  const payload = buildBackupPayload()
  const filename = `tmsg-backup-${getTodayISO()}.json`
  triggerFileDownload(filename, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8')
}

export function formatTasksMarkdown(
  tasks: ReadonlyArray<Task>,
  projects: ReadonlyArray<Project>,
  exportDateISO: string = getTodayISO()
): string {
  const projectMap = new Map<string, Project>(projects.map((p) => [p.id, p]))

  const groups = new Map<string, Task[]>()
  groups.set('__inbox__', [])
  for (const p of projects) {
    groups.set(p.id, [])
  }

  for (const task of tasks) {
    const key = task.project_id && groups.has(task.project_id) ? task.project_id : '__inbox__'
    groups.get(key)?.push(task)
  }

  const lines: string[] = [
    `# tmsg — Tasks Export (${exportDateISO})`,
    '',
  ]

  for (const [groupId, list] of groups.entries()) {
    if (list.length === 0) continue
    const title =
      groupId === '__inbox__' ? 'Inbox' : (projectMap.get(groupId)?.name ?? 'Project')
    lines.push(`## ${title}`, '')

    for (const task of list) {
      const check = task.is_completed ? 'x' : ' '
      const prioTag =
        task.priority === 3
          ? ' `[P1]`'
          : task.priority === 2
            ? ' `[P2]`'
            : task.priority === 1
              ? ' `[P3]`'
              : ''
      const dueTag = task.due_date
        ? ` (${task.due_date}${task.due_time ? ` ${task.due_time}` : ''})`
        : ''
      const hashTags = task.tags.length > 0 ? ` ${task.tags.map((t) => `#${t}`).join(' ')}` : ''
      const focusTag =
        task.focused_minutes > 0 ? ` [${task.focused_minutes}m]` : ''

      lines.push(`- [${check}] **${task.title}**${prioTag}${dueTag}${focusTag}${hashTags}`)

      if (task.description_md.trim()) {
        const indented = task.description_md
          .trim()
          .split('\n')
          .map((l) => `  > ${l}`)
          .join('\n')
        lines.push(indented)
      }

      for (const sub of task.subtasks) {
        lines.push(`  - [${sub.is_completed ? 'x' : ' '}] ${sub.title}`)
      }
    }
    lines.push('')
  }

  return lines.join('\n')
}

export function exportTasksMarkdown(): void {
  const { projects, tasks } = useTaskStore.getState()
  const exportDateISO = getTodayISO()
  triggerFileDownload(
    `tmsg-tasks-${exportDateISO}.md`,
    formatTasksMarkdown(tasks, projects, exportDateISO),
    'text/markdown;charset=utf-8'
  )
}

/**
 * Escapes CSV cells per RFC-4180 and neutralizes spreadsheet formula prefixes
 * (`=`, `+`, `-`, `@`, `\t`, `\r`) to prevent CSV Formula / DDE injection in Excel & Calc.
 */
export function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

export function formatTasksCsv(
  tasks: ReadonlyArray<Task>,
  projects: ReadonlyArray<Project>
): string {
  const projectMap = new Map<string, string>(projects.map((p) => [p.id, p.name]))

  const header = [
    'id',
    'title',
    'status',
    'is_completed',
    'priority',
    'project',
    'due_date',
    'due_time',
    'duration_min',
    'focused_minutes',
    'recurrence',
    'tags',
    'subtasks_completed',
    'subtasks_total',
    'created_at',
    'updated_at',
  ]

  const rows: string[] = [header.join(',')]

  for (const t of tasks) {
    const prioLabel =
      t.priority === 3 ? 'P1' : t.priority === 2 ? 'P2' : t.priority === 1 ? 'P3' : 'P4'
    const doneSubs = t.subtasks.filter((s) => s.is_completed).length
    const cells = [
      t.id,
      t.title,
      t.status,
      String(t.is_completed),
      prioLabel,
      t.project_id ? (projectMap.get(t.project_id) ?? '') : 'Inbox',
      t.due_date ?? '',
      t.due_time ?? '',
      t.duration_min ? String(t.duration_min) : '',
      String(t.focused_minutes ?? 0),
      t.recurrence ?? '',
      t.tags.join(';'),
      String(doneSubs),
      String(t.subtasks.length),
      t.created_at,
      t.updated_at,
    ].map(escapeCsvCell)

    rows.push(cells.join(','))
  }

  // Prepend UTF-8 BOM so Excel / Numbers opens Unicode characters properly
  return `\uFEFF${rows.join('\r\n')}`
}

export function exportTasksCsv(): void {
  const { projects, tasks } = useTaskStore.getState()
  const csvWithBom = formatTasksCsv(tasks, projects)
  triggerFileDownload(`tmsg-tasks-${getTodayISO()}.csv`, csvWithBom, 'text/csv;charset=utf-8')
}

function validateAndNormalizeProject(raw: unknown, index: number, nowIso: string): Project | null {
  if (!isPlainRecord(raw)) return null
  if (!isNonEmptyString(raw.id) || !isNonEmptyString(raw.name)) return null

  const icon: ProjectIconName =
    typeof raw.icon === 'string' && VALID_PROJECT_ICONS.has(raw.icon)
      ? (raw.icon as ProjectIconName)
      : 'folder'

  const color =
    typeof raw.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.color)
      ? raw.color
      : '#5e7bff'

  const order = typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : index
  const created_at = isNonEmptyString(raw.created_at) ? raw.created_at : nowIso
  const updated_at = isNonEmptyString(raw.updated_at) ? raw.updated_at : created_at

  return {
    id: raw.id.trim(),
    name: raw.name.trim(),
    color,
    icon,
    order,
    created_at,
    updated_at,
  }
}

function validateAndNormalizeTask(raw: unknown, index: number, nowIso: string): Task | null {
  if (!isPlainRecord(raw)) return null
  if (!isNonEmptyString(raw.id) || !isNonEmptyString(raw.title)) return null

  const is_completed = Boolean(raw.is_completed)
  const status: TaskStatus = is_completed
    ? 'done'
    : raw.status === 'in_progress'
      ? 'in_progress'
      : 'todo'

  const priority: Priority =
    raw.priority === 1 || raw.priority === 2 || raw.priority === 3 ? raw.priority : 0

  const due_date =
    typeof raw.due_date === 'string' && parseISODate(raw.due_date) ? raw.due_date : null
  const due_time =
    typeof raw.due_time === 'string' && timeStringToMinutes(raw.due_time) !== null
      ? raw.due_time
      : null

  const duration_min =
    typeof raw.duration_min === 'number' && Number.isFinite(raw.duration_min) && raw.duration_min > 0
      ? Math.round(raw.duration_min)
      : null

  const recurrence: Recurrence =
    typeof raw.recurrence === 'string' && VALID_RECURRENCES.has(raw.recurrence)
      ? (raw.recurrence as Recurrence)
      : null

  const tags: string[] = Array.isArray(raw.tags)
    ? raw.tags.filter((item): item is string => isNonEmptyString(item)).map((t) => t.trim())
    : []

  const subtasks: Subtask[] = []
  if (Array.isArray(raw.subtasks)) {
    for (const item of raw.subtasks) {
      if (!isPlainRecord(item) || !isNonEmptyString(item.id) || !isNonEmptyString(item.title)) {
        return null
      }
      subtasks.push({
        id: item.id.trim(),
        title: item.title.trim(),
        is_completed: Boolean(item.is_completed),
      })
    }
  }

  const created_at = isNonEmptyString(raw.created_at) ? raw.created_at : nowIso
  const updated_at = isNonEmptyString(raw.updated_at) ? raw.updated_at : created_at

  return {
    id: raw.id.trim(),
    project_id: isNonEmptyString(raw.project_id) ? raw.project_id.trim() : null,
    title: raw.title.trim(),
    description_md: typeof raw.description_md === 'string' ? raw.description_md : '',
    due_date,
    due_time,
    duration_min,
    priority,
    status,
    tags,
    is_completed,
    completed_at: is_completed
      ? isNonEmptyString(raw.completed_at)
        ? raw.completed_at
        : updated_at
      : null,
    recurrence,
    subtasks,
    focused_minutes:
      typeof raw.focused_minutes === 'number' && Number.isFinite(raw.focused_minutes)
        ? Math.max(0, Math.round(raw.focused_minutes))
        : 0,
    pomodoro_sessions:
      typeof raw.pomodoro_sessions === 'number' && Number.isFinite(raw.pomodoro_sessions)
        ? Math.max(0, Math.round(raw.pomodoro_sessions))
        : 0,
    order: typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : index,
    created_at,
    updated_at,
  }
}

function validateAndNormalizeHabit(raw: unknown, index: number, nowIso: string): Habit | null {
  if (!isPlainRecord(raw)) return null
  if (!isNonEmptyString(raw.id) || !isNonEmptyString(raw.name)) return null
  if (raw.logs !== undefined && !isPlainRecord(raw.logs)) return null

  const icon: HabitIconName =
    typeof raw.icon === 'string' && VALID_HABIT_ICONS.has(raw.icon)
      ? (raw.icon as HabitIconName)
      : 'flame'

  const color =
    typeof raw.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.color)
      ? raw.color
      : '#06b6d4'

  const daily_goal =
    typeof raw.daily_goal === 'number' && Number.isFinite(raw.daily_goal) && raw.daily_goal >= 1
      ? Math.min(100, Math.round(raw.daily_goal))
      : 1

  const logs: Record<string, number> = {}
  if (isPlainRecord(raw.logs)) {
    for (const [k, v] of Object.entries(raw.logs)) {
      if (parseISODate(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        logs[k] = Math.round(v)
      }
    }
  }

  const created_at = isNonEmptyString(raw.created_at) ? raw.created_at : nowIso
  const updated_at = isNonEmptyString(raw.updated_at) ? raw.updated_at : created_at

  return {
    id: raw.id.trim(),
    name: raw.name.trim(),
    icon,
    color,
    daily_goal,
    unit: isNonEmptyString(raw.unit) ? raw.unit.trim() : 'times',
    logs,
    created_at,
    updated_at,
    order: typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : index,
  }
}

function validateAndNormalizeSession(raw: unknown): FocusSession | null {
  if (!isPlainRecord(raw)) return null
  if (
    !isNonEmptyString(raw.id) ||
    !isNonEmptyString(raw.started_at) ||
    !isNonEmptyString(raw.completed_at) ||
    typeof raw.date !== 'string' ||
    !parseISODate(raw.date) ||
    typeof raw.duration_min !== 'number' ||
    !Number.isFinite(raw.duration_min) ||
    raw.duration_min <= 0
  ) {
    return null
  }

  const mode: PomodoroMode =
    typeof raw.mode === 'string' && VALID_POMODORO_MODES.has(raw.mode)
      ? (raw.mode as PomodoroMode)
      : 'focus'

  return {
    id: raw.id.trim(),
    task_id: isNonEmptyString(raw.task_id) ? raw.task_id.trim() : null,
    task_title: isNonEmptyString(raw.task_title) ? raw.task_title.trim() : null,
    mode,
    duration_min: Math.round(raw.duration_min),
    started_at: raw.started_at,
    completed_at: raw.completed_at,
    date: raw.date,
    updated_at: isNonEmptyString(raw.updated_at) ? raw.updated_at : raw.completed_at,
  }
}

export function importFromJsonBackupText(
  jsonText: string,
  mode: 'merge' | 'replace'
): { ok: boolean } {
  try {
    const parsed: unknown = JSON.parse(jsonText)
    if (!isPlainRecord(parsed)) {
      return { ok: false }
    }

    if (!Array.isArray(parsed.tasks) || !Array.isArray(parsed.projects)) {
      return { ok: false }
    }
    if (parsed.habits !== undefined && !Array.isArray(parsed.habits)) {
      return { ok: false }
    }
    if (parsed.focus_sessions !== undefined && !Array.isArray(parsed.focus_sessions)) {
      return { ok: false }
    }

    const nowIso = new Date().toISOString()

    const projects: Project[] = []
    for (let i = 0; i < parsed.projects.length; i += 1) {
      const normalized = validateAndNormalizeProject(parsed.projects[i], i, nowIso)
      if (!normalized) return { ok: false }
      projects.push(normalized)
    }

    const tasks: Task[] = []
    for (let i = 0; i < parsed.tasks.length; i += 1) {
      const normalized = validateAndNormalizeTask(parsed.tasks[i], i, nowIso)
      if (!normalized) return { ok: false }
      tasks.push(normalized)
    }

    const habits: Habit[] = []
    if (Array.isArray(parsed.habits)) {
      for (let i = 0; i < parsed.habits.length; i += 1) {
        const normalized = validateAndNormalizeHabit(parsed.habits[i], i, nowIso)
        if (!normalized) return { ok: false }
        habits.push(normalized)
      }
    }

    const sessions: FocusSession[] = []
    if (Array.isArray(parsed.focus_sessions)) {
      for (const item of parsed.focus_sessions) {
        const normalized = validateAndNormalizeSession(item)
        if (!normalized) return { ok: false }
        sessions.push(normalized)
      }
    }

    useTaskStore.getState().importProjectsAndTasks(projects, tasks, mode)

    if (habits.length > 0 || mode === 'replace') {
      useHabitsStore.getState().importHabits(habits, mode)
    }

    if (sessions.length > 0 || mode === 'replace') {
      useFocusStore.getState().importFocusSessions(sessions, mode)
    }

    if (isPlainRecord(parsed.settings)) {
      useSettingsStore.getState().updateCloudSettings(parsed.settings)
    }

    return { ok: true }
  } catch {
    return { ok: false }
  }
}
