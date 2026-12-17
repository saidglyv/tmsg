import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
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
  formatDuration,
  formatHumanDate,
  formatTimeDisplay,
  isOverdue,
  isToday,
} from '@/lib/date-utils'
import { cn } from '@/lib/utils'
import type { Project, Task } from '@/types'

interface TaskItemProps {
  task: Task
  project: Project | null
  showProjectBadge: boolean
  isSelected: boolean
  draggable?: boolean
  onSelect: () => void
  onToggleComplete: () => void
}

export function TaskItem({
  task,
  project,
  showProjectBadge,
  isSelected,
  draggable = true,
  onSelect,
  onToggleComplete,
}: TaskItemProps) {
  const { t, language } = useTranslation()
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    disabled: !draggable,
  })

  const style = {
    transform: CSS.Transform.toString(transform),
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

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect()
        }
      }}
      className={cn(
        'density-task-item group relative flex items-start gap-2 rounded-xl border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
        isSelected
          ? 'border-primary/45 bg-accent/80 shadow-xs'
          : 'border-transparent bg-card/60 hover:border-border/80 hover:bg-card',
        isDragging && 'z-20 border-primary/50 bg-card shadow-lg opacity-90'
      )}
    >
      {task.priority > 0 && !task.is_completed && (
        <span
          aria-hidden="true"
          className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full"
          style={{ backgroundColor: prio.dotColor }}
        />
      )}

      {draggable && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          aria-label="Drag task"
          className="mt-0.5 -ml-1 hidden shrink-0 cursor-grab rounded p-0.5 text-muted-foreground/40 opacity-0 transition-opacity hover:text-muted-foreground active:cursor-grabbing group-hover:opacity-100 sm:inline-flex"
        >
          <GripVertical className="h-4 w-4" />
        </button>
      )}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onToggleComplete()
        }}
        aria-label={task.title}
        className={cn(
          'mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.75px] transition-all',
          task.is_completed
            ? 'border-primary bg-primary text-primary-foreground'
            : prio.borderClass
        )}
      >
        {task.is_completed && <Check className="h-3 w-3 stroke-[3]" />}
      </button>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <p
            className={cn(
              'text-[13.5px] leading-snug break-words',
              task.is_completed
                ? 'text-muted-foreground line-through'
                : 'font-medium text-foreground'
            )}
          >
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
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-muted-foreground">
            {task.status === 'in_progress' && !task.is_completed && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.2 text-[10px] font-semibold text-amber-500">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                {t.tasks.statusInProgress}
              </span>
            )}

            {task.due_date && (
              <span
                className={cn(
                  'inline-flex items-center gap-1',
                  overdue && 'font-medium text-rose-500',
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
              <span className="inline-flex items-center gap-0.5 rounded bg-primary/12 px-1.5 py-0.2 text-[10.5px] font-medium text-primary">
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
                  style={{ backgroundColor: project.color }}
                />
                <span className="max-w-[110px] truncate">{project.name}</span>
              </span>
            )}

            {task.tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="rounded bg-secondary/90 px-1.5 py-0.2 text-[10.5px] text-secondary-foreground/85"
              >
                #{tag}
              </span>
            ))}
            {task.tags.length > 3 && (
              <span className="text-[10.5px] text-muted-foreground">
                +{task.tags.length - 3}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
