import { scheduled } from './organizer'
import { addDaysISO, getTodayISO } from '@/lib/date-utils'
import type { Habit } from '@/types'

export function isHabitCompletedOnDate(habit: Habit, dateISO: string): boolean {
  const count = habit.logs[dateISO] ?? 0
  return count >= habit.daily_goal
}

export function getCurrentStreak(habit: Habit, todayISO: string = getTodayISO()): number {
  let streak = 0
  let offset = 0

  // If today isn't completed yet, start counting from yesterday so active streak stays visible
  if (!isHabitCompletedOnDate(habit, todayISO)) {
    offset = -1
  }

  const base = new Date(`${todayISO}T12:00:00`)
  while (true) {
    const checkDate = addDaysISO(offset, base)
    if (isHabitCompletedOnDate(habit, checkDate)) {
      streak += 1
      offset -= 1
    } else {
      break
    }
    if (streak > 3650) break
  }

  return streak
}

export function getBestStreak(habit: Habit, days?: number[]): number {
  const completedDates = Object.entries(habit.logs)
    .filter(([day, count]) => count >= habit.daily_goal && scheduled(days, day))
    .map(([date]) => date)
    .sort()

  if (completedDates.length === 0) return 0

  let best = 1
  let current = 1

  for (let i = 1; i < completedDates.length; i += 1) {
    const prev = new Date(`${completedDates[i - 1]}T12:00:00`)
    let gap = 1
    while (gap < 7 && !scheduled(days, addDaysISO(gap, prev))) gap++
    const expectedNext = addDaysISO(gap, prev)
    if (completedDates[i] === expectedNext) {
      current += 1
      if (current > best) best = current
    } else if (completedDates[i] !== completedDates[i - 1]) {
      current = 1
    }
  }

  return best
}

export function getLastNDaysISO(days: number, endISO: string = getTodayISO()): string[] {
  const base = new Date(`${endISO}T12:00:00`)
  const result: string[] = []
  for (let i = days - 1; i >= 0; i -= 1) {
    result.push(addDaysISO(-i, base))
  }
  return result
}

export function getCompletionRatio(habit: Habit, dateISO: string): number {
  const count = habit.logs[dateISO] ?? 0
  if (habit.daily_goal <= 0) return 0
  return Math.min(1, count / habit.daily_goal)
}
