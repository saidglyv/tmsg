import type { HabitIconName, PomodoroMode, Priority, ProjectIconName, Recurrence, TaskStatus } from '@/types'

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

export function isTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)) return false
  if (!Number.isFinite(Date.parse(value))) return false
  // Date.parse normalizes February 30 and other impossible dates.
  const day = value.slice(0, 10)
  return new Date(day).toISOString().slice(0, 10) === day
}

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

export function normalizeProjectIcon(value: unknown): ProjectIconName {
  return typeof value === 'string' && VALID_PROJECT_ICONS.has(value) ? (value as ProjectIconName) : 'folder'
}

export function normalizeHabitIcon(value: unknown): HabitIconName {
  return typeof value === 'string' && VALID_HABIT_ICONS.has(value) ? (value as HabitIconName) : 'flame'
}

export function normalizePriority(value: unknown): Priority {
  if (value === 1 || value === 2 || value === 3) return value
  return 0
}

export function normalizeStatus(value: unknown, isCompleted: boolean): TaskStatus {
  if (isCompleted) return 'done'
  if (value === 'in_progress') return 'in_progress'
  return 'todo'
}

export function normalizeRecurrence(value: unknown): Recurrence {
  if (typeof value === 'string' && VALID_RECURRENCES.has(value)) {
    return value as Recurrence
  }
  return null
}

export function normalizePomodoroMode(value: unknown): PomodoroMode {
  return typeof value === 'string' && VALID_POMODORO_MODES.has(value) ? (value as PomodoroMode) : 'focus'
}
