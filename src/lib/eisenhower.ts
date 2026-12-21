import { addDaysISO, parseISODate } from '@/lib/date-utils'
import type { Task } from '@/types'

export type Quadrant = 'q1' | 'q2' | 'q3' | 'q4'
type Axes = Pick<Task, 'priority' | 'due_date'>

const defaults = { urgency: 2, importance: 2 }
export function quadrantFor(task: Axes, today: string, rules = defaults): Quadrant {
  const urgent =
    task.due_date !== null && task.due_date <= addDaysISO(rules.urgency, parseISODate(today)!)
  return task.priority >= rules.importance ? (urgent ? 'q1' : 'q2') : urgent ? 'q3' : 'q4'
}

// Only change the axes that crossed a boundary. Keep precise deadlines and
// priority levels intact on moves within the same row or column.
export function moveToQuadrant(task: Axes, target: Quadrant, today: string, rules = defaults): Axes {
  const important = target === 'q1' || target === 'q2'
  const urgent = target === 'q1' || target === 'q3'
  const current = quadrantFor(task, today, rules)
  const wasUrgent = current === 'q1' || current === 'q3'
  return {
    priority:
      important === task.priority >= rules.importance
        ? task.priority
        : ((important ? rules.importance : rules.importance - 1) as Task['priority']),
    due_date:
      urgent === wasUrgent
        ? task.due_date
        : urgent
          ? today
          : addDaysISO(rules.urgency + 1, parseISODate(today)!),
  }
}
