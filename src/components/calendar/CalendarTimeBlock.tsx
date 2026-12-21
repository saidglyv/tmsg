import { useEffect, useRef, useState } from 'react'
import { useDraggable } from '@dnd-kit/core'
import { Check, X } from 'lucide-react'
import {
  END_MINUTES,
  SLOT_HEIGHT_PX,
  SLOT_MINUTES,
  type PositionedCalendarTask,
} from '@/components/calendar/calendar-layout'
import { useTranslation } from '@/i18n/useTranslation'
import { PRIORITY_META } from '@/lib/constants'
import {
  formatDuration,
  formatTimeDisplay,
  minutesToTimeString,
  timeStringToMinutes,
} from '@/lib/date-utils'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { Project } from '@/types'

interface CalendarTimeBlockProps {
  positioned: PositionedCalendarTask
  project: Project | null
  slotHeight?: number
  compact?: boolean
  onSelect: (taskId: string) => void
  onToggleComplete: (taskId: string) => void
  onUnschedule: (taskId: string) => void
  onResizeDuration: (taskId: string, durationMin: number) => void
}

export function CalendarTimeBlock({
  positioned,
  project,
  slotHeight = SLOT_HEIGHT_PX,
  compact = false,
  onSelect,
  onToggleComplete,
  onUnschedule,
  onResizeDuration,
}: CalendarTimeBlockProps) {
  const { t, language } = useTranslation()
  const timeFormat = useSettingsStore((s) => s.cloud.timeFormat)
  const { task, startMinutes, durationMinutes, topPx, lane, laneCount } = positioned
  const [resizingMinutes, setResizingMinutes] = useState<number | null>(null)
  const resizeMinutesRef = useRef<number>(durationMinutes)

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `cal-task:${task.id}`,
    data: { taskId: task.id, source: 'calendar' as const },
    disabled: resizingMinutes !== null,
  })

  useEffect(() => {
    resizeMinutesRef.current = durationMinutes
  }, [durationMinutes])

  const effectiveDuration = resizingMinutes ?? durationMinutes
  const effectiveHeightPx = Math.max(22, (effectiveDuration / SLOT_MINUTES) * slotHeight)

  const accentColor =
    project?.color ?? (task.priority > 0 ? PRIORITY_META[task.priority].dotColor : '#5e7bff')

  const actualStartMin = timeStringToMinutes(task.due_time) ?? startMinutes
  const startLabel = formatTimeDisplay(minutesToTimeString(actualStartMin), timeFormat)
  const endLabel = formatTimeDisplay(
    minutesToTimeString(Math.min(END_MINUTES - 1, actualStartMin + effectiveDuration)),
    timeFormat
  )

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation()
    e.preventDefault()

    const startY = e.clientY
    const initialDuration = durationMinutes
    const maxDuration = END_MINUTES - startMinutes
    const pxPer15Min = slotHeight / 2

    setResizingMinutes(initialDuration)
    resizeMinutesRef.current = initialDuration

    const onPointerMove = (moveEvent: PointerEvent) => {
      const deltaY = moveEvent.clientY - startY
      const deltaSteps = Math.round(deltaY / pxPer15Min)
      const nextDuration = Math.max(15, Math.min(maxDuration, initialDuration + deltaSteps * 15))
      if (nextDuration !== resizeMinutesRef.current) {
        resizeMinutesRef.current = nextDuration
        setResizingMinutes(nextDuration)
      }
    }

    const onPointerUp = (event: PointerEvent) => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      const committed = resizeMinutesRef.current
      setResizingMinutes(null)
      if (event.type !== 'pointercancel' && committed !== initialDuration) {
        onResizeDuration(task.id, committed)
      }
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
  }

  const widthPercent = 100 / laneCount
  const leftPercent = lane * widthPercent

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={(e) => {
        e.stopPropagation()
        if (resizingMinutes === null) {
          onSelect(task.id)
        }
      }}
      style={{
        top: (topPx / SLOT_HEIGHT_PX) * slotHeight,
        height: `${effectiveHeightPx - 2}px`,
        left: `calc(${leftPercent}% + 2px)`,
        width: `calc(${widthPercent}% - 4px)`,
        borderLeftColor: accentColor,
        backgroundColor: task.is_completed
          ? undefined
          : `color-mix(in srgb, ${accentColor} 16%, var(--card))`,
      }}
      className={cn(
        'group absolute z-10 flex flex-col justify-between overflow-hidden rounded-lg border border-border/70 border-l-[3px] px-2 py-1 text-left shadow-xs select-none transition-shadow hover:z-20 hover:shadow-md',
        task.is_completed && 'bg-muted/70 opacity-65',
        isDragging && 'opacity-35',
        resizingMinutes !== null && 'z-30 ring-2 ring-primary/60 shadow-lg'
      )}
    >
      <div className="flex min-w-0 items-start gap-1.5">
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            onToggleComplete(task.id)
          }}
          aria-label={task.title}
          className={cn(
            'mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border transition-colors',
            task.is_completed
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-foreground/40 hover:border-foreground'
          )}
        >
          {task.is_completed && <Check className="h-2.5 w-2.5 stroke-[3]" />}
        </button>

        <div className="min-w-0 flex-1">
          <p
            className={cn(
              'truncate font-medium leading-tight text-foreground',
              compact ? 'text-[11px]' : 'text-xs',
              task.is_completed && 'line-through text-muted-foreground'
            )}
          >
            {task.title}
          </p>
          {effectiveHeightPx >= 36 && (
            <p className="mt-0.5 truncate text-[10px] tabular-nums text-muted-foreground">
              {startLabel}–{endLabel} · {formatDuration(effectiveDuration, language)}
            </p>
          )}
        </div>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            onUnschedule(task.id)
          }}
          title={t.calendar.unschedule}
          aria-label={t.calendar.unschedule}
          className="rounded p-0.5 text-muted-foreground opacity-70 transition-opacity hover:bg-background/60 hover:text-foreground focus:opacity-100 md:opacity-0 md:group-hover:opacity-100"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      {resizingMinutes !== null && (
        <span className="pointer-events-none absolute right-1.5 bottom-2 rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground shadow">
          {formatDuration(resizingMinutes, language)}
        </span>
      )}

      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label={t.tasks.duration}
        onPointerDown={handleResizePointerDown}
        onClick={(e) => e.stopPropagation()}
        className="absolute inset-x-0 bottom-0 flex h-2.5 cursor-ns-resize items-center justify-center"
      >
        <span className="h-0.5 w-8 rounded-full bg-foreground/25 opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
    </div>
  )
}
