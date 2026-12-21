import { minutesToTimeString, timeStringToMinutes } from '@/lib/date-utils'
import type { Task } from '@/types'

export const START_HOUR = 6
export const END_HOUR = 24
export const START_MINUTES = START_HOUR * 60 // 360
export const END_MINUTES = END_HOUR * 60 // 1440
export const SLOT_MINUTES = 30
export const SLOT_HEIGHT_PX = 32 // 64px per hour, 16px per 15 min
export const TOTAL_SLOTS = ((END_HOUR - START_HOUR) * 60) / SLOT_MINUTES // 36
export const TOTAL_GRID_HEIGHT_PX = TOTAL_SLOTS * SLOT_HEIGHT_PX // 1152

export interface TimeSlot {
  index: number
  minutes: number
  time: string
  isHourStart: boolean
}

export const TIME_SLOTS: ReadonlyArray<TimeSlot> = Array.from(
  { length: TOTAL_SLOTS },
  (_, index) => {
    const minutes = START_MINUTES + index * SLOT_MINUTES
    return {
      index,
      minutes,
      time: minutesToTimeString(minutes),
      isHourStart: minutes % 60 === 0,
    }
  }
)

export const MOBILE_SLOT_HEIGHT = 44

export function droppedTime(top: number, columnTop: number) {
  const index = Math.round((top - columnTop) / MOBILE_SLOT_HEIGHT)
  return TIME_SLOTS[Math.max(0, Math.min(TOTAL_SLOTS - 1, index))].time
}

export interface PositionedCalendarTask {
  task: Task
  startMinutes: number
  durationMinutes: number
  topPx: number
  heightPx: number
  lane: number
  laneCount: number
}

export function layoutDayTasks(tasks: Task[]): PositionedCalendarTask[] {
  const items = tasks
    .map((task) => {
      const start = timeStringToMinutes(task.due_time)
      if (start === null) return null
      const clampedStart = Math.max(START_MINUTES, Math.min(END_MINUTES - 15, start))
      const rawDuration = task.duration_min && task.duration_min > 0 ? task.duration_min : 30
      const maxDuration = END_MINUTES - clampedStart
      const duration = Math.max(15, Math.min(maxDuration, rawDuration))
      return {
        task,
        startMinutes: clampedStart,
        endMinutes: clampedStart + duration,
        durationMinutes: duration,
      }
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => {
      if (a.startMinutes !== b.startMinutes) return a.startMinutes - b.startMinutes
      return b.durationMinutes - a.durationMinutes
    })

  // Group into connected overlap clusters
  const result: PositionedCalendarTask[] = []
  let cluster: typeof items = []
  let clusterEnd = -1

  const flushCluster = () => {
    if (cluster.length === 0) return
    const laneEnds: number[] = []
    const assigned: Array<{ item: (typeof items)[number]; lane: number }> = []

    for (const item of cluster) {
      let laneIndex = laneEnds.findIndex((end) => end <= item.startMinutes)
      if (laneIndex === -1) {
        laneIndex = laneEnds.length
        laneEnds.push(item.endMinutes)
      } else {
        laneEnds[laneIndex] = item.endMinutes
      }
      assigned.push({ item, lane: laneIndex })
    }

    const laneCount = Math.max(1, laneEnds.length)
    for (const { item, lane } of assigned) {
      const topPx = ((item.startMinutes - START_MINUTES) / SLOT_MINUTES) * SLOT_HEIGHT_PX
      const heightPx = Math.max(22, (item.durationMinutes / SLOT_MINUTES) * SLOT_HEIGHT_PX)
      result.push({
        task: item.task,
        startMinutes: item.startMinutes,
        durationMinutes: item.durationMinutes,
        topPx,
        heightPx,
        lane,
        laneCount,
      })
    }

    cluster = []
    clusterEnd = -1
  }

  for (const item of items) {
    if (cluster.length === 0 || item.startMinutes < clusterEnd) {
      cluster.push(item)
      clusterEnd = Math.max(clusterEnd, item.endMinutes)
    } else {
      flushCluster()
      cluster.push(item)
      clusterEnd = item.endMinutes
    }
  }
  flushCluster()

  return result
}
