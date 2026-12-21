import { addDaysISO, formatDateISO, parseISODate } from './date-utils'
import type { Countdown, TaskOptions, Template } from './mobile-model'
import type { Task, Habit, FocusSession } from '@/types'

export function calendarShift(date: string, months: number) {
  const base = parseISODate(date)!
  const last = new Date(base.getFullYear(), base.getMonth() + months + 1, 0)
  last.setDate(Math.min(base.getDate(), last.getDate()))
  return formatDateISO(last)
}
export function eventDistance(event: Countdown, today: string) {
  const { date, repeat } = event
  const a = parseISODate(date)!,
    b = parseISODate(today)!
  let occurrence = date
  if (date < today && repeat !== 'none') {
    if (repeat === 'weekly')
      occurrence = addDaysISO(7 * Math.ceil((Date.parse(today) - Date.parse(date)) / 604800000), a)
    else {
      const step = repeat === 'yearly' ? 12 : 1
      const span = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth()
      const delta = Math.floor(span / step) * step
      occurrence = calendarShift(date, delta)
      if (occurrence < today) occurrence = calendarShift(date, delta + step)
    }
  }
  return { occurrence, days: (Date.parse(occurrence) - Date.parse(today)) / 86400000 }
}
export function nextCustom(task: Task, options: TaskOptions, baseDate: string) {
  const start = options.fromDone
    ? baseDate
    : options.fromDone === false
      ? (task.due_date ?? baseDate)
      : task.due_date && task.due_date > baseDate
        ? task.due_date
        : baseDate
  const d = parseISODate(start)!
  const n = options.interval ?? 1
  let result: string
  if (task.recurrence === 'weekly' && options.weekdays?.length) {
    let offset = 1
    while (offset <= 7 * n + 7) {
      const delta = (d.getDay() + offset) % 7
      if (Math.floor((d.getDay() + offset) / 7) % n === 0 && options.weekdays.includes(delta)) break
      offset++
    }
    result = addDaysISO(offset, d)
  } else if (task.recurrence === 'weekdays') {
    let count = 0,
      offset = 0
    while (count < n) {
      offset++
      if (![0, 6].includes((d.getDay() + offset) % 7)) count++
    }
    result = addDaysISO(offset, d)
  } else if (task.recurrence === 'monthly' || task.recurrence === 'yearly') {
    result = calendarShift(start, n * (task.recurrence === 'monthly' ? 1 : 12))
  } else result = addDaysISO(n * (task.recurrence === 'weekly' ? 7 : 1), d)
  return options.until && result > options.until ? null : result
}
export function templateFrom(task: Task, options: TaskOptions): Template {
  const { id, title, description_md, tags, priority, project_id, recurrence, due_time, duration_min } =
    task
  return {
    id,
    title,
    description_md,
    tags,
    priority,
    project_id,
    recurrence,
    due_time,
    duration_min,
    subtasks: task.subtasks.map((s) => s.title),
    options: { ...options, parent: undefined, history: undefined, skip: false },
  }
}
export function scheduled(days: number[] | undefined, date: string) {
  return !days?.length || days.includes(parseISODate(date)!.getDay())
}
export function streak(h: Habit, days: number[] | undefined, today: string) {
  const d = parseISODate(today)!
  let current = 0
  for (let i = 0; i <= (Object.keys(h.logs).length + 1) * 7; i++) {
    const date = addDaysISO(-i, d)
    if (!scheduled(days, date)) continue
    if ((h.logs[date] ?? 0) >= h.daily_goal) current++
    else if (i > 0) break
  }
  return current
}
export function report(tasks: Task[], sessions: FocusSession[], habits: Habit[], today: string) {
  const dates = Array.from({ length: 7 }, (_, i) => addDaysISO(i - 6, parseISODate(today)!))
  const done = tasks.filter((t) => t.is_completed && t.completed_at)
  const focus = sessions.filter((s) => s.mode === 'focus')
  const checked = habits.reduce(
    (n, h) => n + Object.values(h.logs).filter((x) => x >= h.daily_goal).length,
    0
  )
  const minutes = focus.reduce((n, s) => n + s.duration_min, 0)
  const score = done.length * 10 + Math.floor(minutes / 5) + checked * 5
  return {
    score,
    level: 1 + Math.floor(Math.sqrt(score / 50)),
    badges: [done.length >= 1, done.length >= 10, minutes >= 25, checked >= 7],
    week: dates.map((date) => ({
      date,
      done: done.filter((t) => formatDateISO(new Date(t.completed_at!)) === date).length,
      minutes: focus.filter((s) => s.date === date).reduce((a, s) => a + s.duration_min, 0),
    })),
  }
}
