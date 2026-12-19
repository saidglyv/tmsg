import { addDaysISO, parseISODate } from '@/lib/date-utils'
import type { Task } from '@/types'

export type Quadrant = 'q1' | 'q2' | 'q3' | 'q4'
type Axes = Pick<Task, 'priority' | 'due_date'>

export function quadrantFor(task: Axes, today: string): Quadrant {
  const urgent = task.due_date !== null && task.due_date <= addDaysISO(2, parseISODate(today)!)
  return task.priority >= 2 ? (urgent ? 'q1' : 'q2') : (urgent ? 'q3' : 'q4')
}

// Only change the axes that crossed a boundary. Keep precise deadlines and
// priority levels intact on moves within the same row or column.
export function moveToQuadrant(task: Axes, target: Quadrant, today: string): Axes {
  const important = target === 'q1' || target === 'q2'
  const urgent = target === 'q1' || target === 'q3'
  const current = quadrantFor(task, today)
  const wasUrgent = current === 'q1' || current === 'q3'
  return {
    priority: important === (task.priority >= 2) ? task.priority : important ? 2 : 1,
    due_date: urgent === wasUrgent ? task.due_date : urgent ? today : addDaysISO(3, parseISODate(today)!),
  }
}
