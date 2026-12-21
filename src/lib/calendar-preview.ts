import { calendarShift, nextCustom } from './organizer'
import type { Task } from '@/types'
import type { Mobile } from './mobile-model'
import { addDaysISO, parseISODate } from './date-utils'

// Future occurrences are read-only projections. Completing the source creates the actual next task.
export function previewOccurrences(tasks: Task[], prefs: Mobile, first: string, last: string) {
  const rows = new Map<string, Task[]>()
  for (const task of tasks) {
    if (task.is_completed || !task.recurrence || !task.due_date || task.due_date >= last) continue
    const rule = prefs.tasks[task.id] ?? {}
    if (rule.fromDone) continue
    const n = rule.interval ?? 1
    let day = task.due_date
    if (
      day < first &&
      (task.recurrence === 'daily' || (task.recurrence === 'weekly' && !rule.weekdays?.length))
    ) {
      const step = n * (task.recurrence === 'weekly' ? 7 : 1)
      const skip = Math.max(0, Math.floor((Date.parse(first) - Date.parse(day)) / 86400000 / step) - 1)
      day = addDaysISO(skip * step, parseISODate(day)!)
    }
    const monthStep = task.recurrence === 'monthly' ? n : task.recurrence === 'yearly' ? 12 * n : 0
    let index = 0
    while (day < last) {
      const next: string | null = monthStep
        ? calendarShift(task.due_date, ++index * monthStep)
        : nextCustom({ ...task, due_date: day }, { ...rule, fromDone: false }, day)
      if (!next || next <= day || next > last || (rule.until && next > rule.until)) break
      day = next
      if (day < first) continue
      const items = rows.get(day) ?? []
      items.push(task)
      rows.set(day, items)
    }
  }
  return rows
}
