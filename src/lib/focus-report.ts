import { addDaysISO, parseISODate } from './date-utils'
import { calendarShift } from './organizer'
import type { FocusSession, Task } from '@/types'

export function focusRange(end: string, span: 'day' | 'week' | 'month' | 'year') {
  const start =
    span === 'day'
      ? end
      : span === 'week'
        ? addDaysISO(-6, parseISODate(end)!)
        : addDaysISO(1, parseISODate(calendarShift(end, span === 'year' ? -12 : -1))!)
  return { start, end }
}
export function focusReport(log: FocusSession[], tasks: Task[], start: string, end: string) {
  if (!parseISODate(start) || !parseISODate(end) || end < start) return null
  const dayCount = (Date.parse(end) - Date.parse(start)) / 86400000 + 1
  const assigned = new Map(tasks.map((x) => [x.id, x.project_id]))
  const sessions = log.filter((s) => s.mode === 'focus' && s.date >= start && s.date <= end)
  const days = new Map<string, number>(),
    projects = new Map<string | null, number>()
  const hours = Array<number>(24).fill(0)
  let total = 0
  for (const s of sessions) {
    const minutes = s.duration_min
    total += minutes
    days.set(s.date, (days.get(s.date) ?? 0) + minutes)
    const key = s.task_id ? (assigned.get(s.task_id) ?? null) : ''
    projects.set(key, (projects.get(key) ?? 0) + minutes)
    const hour = new Date(s.started_at).getHours()
    if (Number.isFinite(hour)) hours[hour] += minutes
  }
  const stride = Math.ceil(dayCount / 40)
  const base = parseISODate(start)!
  const bars = Array.from({ length: Math.ceil(dayCount / stride) }, (_, i) => ({
    from: addDaysISO(i * stride, base),
    to: addDaysISO(Math.min(dayCount, (i + 1) * stride) - 1, base),
    minutes: 0,
  }))
  for (const [date, value] of days) {
    const index = Math.floor((Date.parse(date) - Date.parse(start)) / 86400000 / stride)
    if (bars[index]) bars[index].minutes += value
  }
  return {
    sessions,
    days,
    hours,
    total,
    bars,
    average: Math.round((total / dayCount) * 10) / 10,
    ranking: [...projects].sort((a, b) => b[1] - a[1]),
  }
}
