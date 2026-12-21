import { useSettingsStore } from '@/stores/useSettingsStore'
import { mobile, taskOptions } from '@/stores/mobile'
import { requestTaskDeletion } from '@/lib/task-deletion'
import { swipeAction, swipeThreshold } from '@/lib/swipe'
import { memo, useEffect, useRef, useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { motion } from 'framer-motion'
import {
  Pin,
  StickyNote,
  Calendar,
  Check,
  Clock,
  GripVertical,
  ListChecks,
  Repeat,
  Timer,
} from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { PRIORITY_META } from '@/lib/constants'
import {
  addDaysISO,
  formatDuration,
  formatHumanDate,
  formatTimeDisplay,
  isOverdue,
  isToday,
} from '@/lib/date-utils'
import { triggerHaptic } from '@/lib/haptics'
import { useShouldReduceMotion } from '@/lib/use-reduced-motion'
import { cn } from '@/lib/utils'
import { useContextMenuStore } from '@/stores/useContextMenuStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type { Project, Task } from '@/types'

interface TaskItemProps {
  task: Task
  project: Project | null
  showProjectBadge: boolean
  isSelected: boolean
  isMultiSelected?: boolean
  selectionModeActive?: boolean
  draggable?: boolean
  onSelect: (id: string) => void
  onSwipePick: (choice: { id: string; type: 'move' | 'date' }) => void
  onToggleMultiSelect?: (id: string, shiftKey: boolean) => void
  onToggleComplete: (id: string) => void
}

const LONG_PRESS_MS = 420

export const TaskItem = memo(function TaskItem(props: TaskItemProps) {
  return props.draggable ? <SortableTask {...props} /> : <TaskRow {...props} />
})
function SortableTask(props: TaskItemProps) {
  const sortable = useSortable({ id: props.task.id, disabled: props.selectionModeActive })
  return <TaskRow {...props} sortable={sortable} />
}
function TaskRow({
  sortable,
  onSwipePick,
  task,
  project,
  showProjectBadge,
  isSelected,
  isMultiSelected = false,
  selectionModeActive = false,
  draggable = false,
  onSelect,
  onToggleMultiSelect,
  onToggleComplete,
}: TaskItemProps & { sortable?: ReturnType<typeof useSortable> }) {
  const { t, language, m } = useTranslation()
  const note = useSettingsStore((s) => s.cloud.mobile.tasks[task.id]?.note)
  const pinned = useSettingsStore((s) => s.cloud.mobile.tasks[task.id]?.pin)
  const strike = useSettingsStore((s) => s.cloud.mobile.strike)
  const colors = useSettingsStore((s) => s.cloud.mobile.colors)
  const actionLabel = {
    move: m('move'),
    date: t.tasks.dueDate,
    done: task.is_completed ? t.tasks.markIncomplete : t.tasks.markComplete,
    details: m('details'),
    skip: m('skip'),
    pin: m('pin'),
    delete: t.common.delete,
    tomorrow: t.common.tomorrow,
    none: '',
  }
  const reduceMotion = useShouldReduceMotion()
  const updateTask = useTaskStore((s) => s.updateTask)
  const openTaskMenu = useContextMenuStore((s) => s.openTaskMenu)

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = sortable ?? {}
  const distance = useRef(0)
  const [swipe, setSwipe] = useState<{
    right: boolean
    action: ReturnType<typeof swipeAction>
  } | null>(null)
  const action = swipe?.action ?? 'none'
  const resetSwipe = (node: HTMLElement) => {
    distance.current = 0
    node.style.transition = ''
    node.style.transform = ''
    setSwipe(null)
  }
  const touchStateRef = useRef<{
    startX: number
    startY: number
    mode: 'idle' | 'swipe' | 'scroll'
    hapticStage: string
    longPressFired: boolean
    longPressTimer: number | null
  }>({
    startX: 0,
    startY: 0,
    mode: 'idle',
    hapticStage: 'none',
    longPressFired: false,
    longPressTimer: null,
  })

  const clearLongPress = () => {
    if (touchStateRef.current.longPressTimer !== null) {
      window.clearTimeout(touchStateRef.current.longPressTimer)
      touchStateRef.current.longPressTimer = null
    }
  }

  useEffect(() => {
    const state = touchStateRef.current
    return () => {
      if (state.longPressTimer !== null) window.clearTimeout(state.longPressTimer)
    }
  }, [])
  const handleTouchStart = (e: React.TouchEvent) => {
    if (isDragging || e.touches.length !== 1 || (e.target as Element).closest('button')) {
      clearLongPress()
      touchStateRef.current.mode = 'scroll'
      return
    }
    const touch = e.touches[0]
    clearLongPress()
    touchStateRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      mode: 'idle',
      hapticStage: 'none',
      longPressFired: false,
      longPressTimer: onToggleMultiSelect
        ? window.setTimeout(() => {
            touchStateRef.current.longPressFired = true
            touchStateRef.current.longPressTimer = null
            triggerHaptic(16)
            onToggleMultiSelect(task.id, false)
          }, LONG_PRESS_MS)
        : null,
    }
  }

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const st = touchStateRef.current
    if (st.longPressFired || e.touches.length !== 1) return
    const touch = e.touches[0]
    if (st.startX < 26) {
      clearLongPress()
      st.mode = 'scroll'
      return
    }
    const dx = touch.clientX - st.startX
    const dy = touch.clientY - st.startY

    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
      clearLongPress()
    }

    if (st.mode === 'idle') {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
        st.mode = 'scroll'
        return
      }
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        st.mode = 'swipe'
        e.currentTarget.style.transition = 'none'
      }
    }

    if (st.mode === 'swipe') {
      const clamped = Math.max(-196, Math.min(148, dx))
      distance.current = clamped
      e.currentTarget.style.transform = 'translate3d(' + clamped + 'px,0,0)'
      const next = swipeAction(clamped, mobile(), note)
      if (swipe?.right !== clamped > 0 || action !== next)
        setSwipe({ right: clamped > 0, action: next })
      const stage = Math.abs(clamped) >= swipeThreshold ? next : 'none'
      if (stage !== st.hapticStage) {
        st.hapticStage = stage
        if (stage !== 'none') triggerHaptic(stage === 'delete' ? 14 : 10)
      }
    }
  }

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    clearLongPress()
    const st = touchStateRef.current
    if (st.mode === 'swipe') {
      const finalX = event.changedTouches[0]
        ? event.changedTouches[0].clientX - st.startX
        : distance.current
      resetSwipe(event.currentTarget)
      st.mode = 'idle'

      st.longPressFired = true
      if (Math.abs(finalX) < swipeThreshold || event.changedTouches.length !== 1) return
      const action = swipeAction(finalX, mobile(), note)
      if (action === 'done') onToggleComplete(task.id)
      if (action === 'delete') requestTaskDeletion(task.id)
      if (action === 'tomorrow') updateTask(task.id, { due_date: addDaysISO(1) })
      if (action === 'pin') taskOptions(task.id, { pin: !pinned })
      if (action === 'skip') taskOptions(task.id, { skip: !mobile().tasks[task.id]?.skip })
      if (action === 'details') onSelect(task.id)
      if (action === 'move' || action === 'date') onSwipePick({ type: action, id: task.id })
    }
  }

  const handleRowClick = (e: React.MouseEvent) => {
    if (touchStateRef.current.longPressFired) {
      touchStateRef.current.longPressFired = false
      e.preventDefault()
      return
    }
    if (onToggleMultiSelect && (e.ctrlKey || e.metaKey || e.shiftKey || selectionModeActive)) {
      e.preventDefault()
      onToggleMultiSelect(task.id, e.shiftKey)
      return
    }
    onSelect(task.id)
  }

  const style = {
    transform: CSS.Transform.toString(transform ?? null),
    transition,
  }

  const prio = PRIORITY_META[task.priority]
  const overdue = !task.is_completed && isOverdue(task.due_date, task.due_time)
  const dueToday = !task.is_completed && isToday(task.due_date)
  const completedSubtasks = task.subtasks.filter((s) => s.is_completed).length
  const totalSubtasks = task.subtasks.length

  const hasMeta =
    Boolean(task.due_date) ||
    Boolean(task.duration_min) ||
    Boolean(task.recurrence) ||
    task.focused_minutes > 0 ||
    task.status === 'in_progress' ||
    totalSubtasks > 0 ||
    task.tags.length > 0 ||
    (showProjectBadge && project !== null)

  const isSwipingRight = swipe?.right
  const isSwipingLeft = swipe && !swipe.right
  const isSwipeDeleteStage = action === 'delete'

  return (
    <motion.div
      ref={setNodeRef}
      style={style}
      layout={!sortable || reduceMotion || isDragging ? false : 'position'}
      initial={reduceMotion ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.985 }}
      transition={{ duration: reduceMotion ? 0 : 0.19, ease: [0.22, 1, 0.36, 1] }}
      className="relative overflow-hidden rounded-xl"
    >
      {/* Touch Swipe Background Action Indicator */}
      {(isSwipingRight || isSwipingLeft) && (
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-0 flex items-center rounded-xl px-4 text-xs font-semibold transition-colors',
            isSwipingRight &&
              'justify-start bg-emerald-500/20 text-emerald-600 dark:text-emerald-400',
            isSwipingLeft &&
              !isSwipeDeleteStage &&
              'justify-end bg-indigo-500/20 text-indigo-600 dark:text-indigo-300',
            isSwipingLeft && isSwipeDeleteStage && 'justify-end bg-destructive/22 text-destructive'
          )}
        >
          {actionLabel[action]}
        </div>
      )}

      {/* Interactive Row Surface */}
      <div
        onClick={handleRowClick}
        onContextMenu={(e) => {
          e.preventDefault()
          if (touchStateRef.current.longPressFired) return
          clearLongPress()
          openTaskMenu(task, e.clientX, e.clientY)
        }}
        onPointerDown={() => {
          touchStateRef.current.longPressFired = false
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={(event) => {
          clearLongPress()
          touchStateRef.current.mode = 'idle'
          resetSwipe(event.currentTarget)
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault()
            onSelect(task.id)
          }
        }}
        className={cn(
          'density-task-item group relative flex items-start gap-2.5 rounded-xl border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
          isMultiSelected
            ? 'border-primary/65 bg-primary/12'
            : isSelected
              ? 'border-primary/40 bg-accent/75'
              : 'border-border/55 bg-card/80 hover:border-border hover:bg-card',
          isDragging && 'z-20 border-primary/50 bg-card shadow-lg opacity-95'
        )}
      >
        {task.priority > 0 && !task.is_completed && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full"
            style={{ backgroundColor: prio.dotColor }}
          />
        )}

        {draggable && !selectionModeActive && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            onClick={(e) => e.stopPropagation()}
            aria-label={t.common.dragTask}
            className="mt-0.5 -ml-1 hidden shrink-0 cursor-grab rounded p-0.5 text-muted-foreground/40 opacity-0 transition-opacity hover:text-muted-foreground active:cursor-grabbing group-hover:opacity-100 sm:inline-flex"
          >
            <GripVertical className="h-4 w-4" />
          </button>
        )}

        {selectionModeActive ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onToggleMultiSelect?.(task.id, e.shiftKey)
            }}
            aria-label={t.tasks.selectTask}
            className={cn(
              "relative mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.75px] transition-all before:absolute before:-inset-[14px] before:content-['']",
              isMultiSelected
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-muted-foreground/50 bg-background/60'
            )}
          >
            {isMultiSelected && <Check className="h-3 w-3 stroke-[3]" />}
          </button>
        ) : note ? (
          <StickyNote
            size={18}
            aria-label={m('notes')}
            className="mt-0.5 shrink-0 text-amber-500"
          />
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              triggerHaptic(10)
              onToggleComplete(task.id)
            }}
            aria-label={task.title}
            aria-pressed={task.is_completed}
            className={cn(
              "relative mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.75px] transition-transform active:scale-90 before:absolute before:-inset-[14px] before:content-['']",
              task.is_completed
                ? 'border-primary bg-primary text-primary-foreground'
                : prio.borderClass
            )}
          >
            {task.is_completed && (
              <motion.span
                initial={reduceMotion ? false : { scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: reduceMotion ? 0 : 0.14 }}
                className="flex items-center justify-center"
              >
                <Check className="h-3 w-3 stroke-[3]" />
              </motion.span>
            )}
          </button>
        )}

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <p
              className={cn(
                'text-sm leading-snug break-words transition-colors',
                task.is_completed
                  ? strike
                    ? 'text-muted-foreground line-through'
                    : 'text-muted-foreground'
                  : 'font-medium text-foreground'
              )}
            >
              {pinned && <Pin className="mr-1 inline text-primary" size={14} />}
              {task.title}
            </p>

            {task.priority > 0 && !task.is_completed && (
              <span
                className={cn(
                  'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold',
                  prio.bgClass
                )}
              >
                {prio.shortLabel}
              </span>
            )}
          </div>

          {hasMeta && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
              {task.status === 'in_progress' && !task.is_completed && (
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.2 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  {t.tasks.statusInProgress}
                </span>
              )}

              {task.due_date && (
                <span
                  className={cn(
                    'inline-flex items-center gap-1',
                    overdue && 'font-medium text-rose-600 dark:text-rose-400',
                    !overdue && dueToday && 'font-medium text-primary'
                  )}
                >
                  <Calendar className="h-3 w-3" />
                  <span>{formatHumanDate(task.due_date, language)}</span>
                  {task.due_time && <span>{formatTimeDisplay(task.due_time)}</span>}
                </span>
              )}

              {task.recurrence && (
                <span className="inline-flex items-center" title={t.tasks.recurrence}>
                  <Repeat className="h-3 w-3" />
                </span>
              )}

              {task.duration_min && task.duration_min > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {formatDuration(task.duration_min, language)}
                </span>
              )}

              {task.focused_minutes > 0 && (
                <span className="inline-flex items-center gap-0.5 rounded bg-primary/12 px-1.5 py-0.2 text-xs font-medium text-primary">
                  <Timer className="h-3 w-3" />
                  {formatDuration(task.focused_minutes, language)}
                </span>
              )}

              {totalSubtasks > 0 && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <ListChecks className="h-3 w-3" />
                  {completedSubtasks}/{totalSubtasks}
                </span>
              )}

              {showProjectBadge && project && (
                <span className="inline-flex items-center gap-1">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: colors ? project.color : 'currentColor' }}
                  />
                  <span className="max-w-[110px] truncate">{project.name}</span>
                </span>
              )}

              {task.tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="rounded bg-secondary/90 px-1.5 py-0.2 text-xs text-secondary-foreground/85"
                >
                  #{tag}
                </span>
              ))}
              {task.tags.length > 3 && (
                <span className="text-xs text-muted-foreground">+{task.tags.length - 3}</span>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  )
}
