import { useState } from 'react'
import { useDraggable } from '@dnd-kit/core'
import { CalendarPlus, Clock, GripVertical, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslation } from '@/i18n/useTranslation'
import { PRIORITY_META } from '@/lib/constants'
import { formatDuration, getTodayISO, minutesToTimeString } from '@/lib/date-utils'
import { cn } from '@/lib/utils'
import { useTaskStore } from '@/stores/useTaskStore'
import type { Project, Task } from '@/types'

interface DraggableUnscheduledCardProps {
  task: Task
  project: Project | null
  onSelect: (taskId: string) => void
  onQuickSchedule: (task: Task) => void
}

function DraggableUnscheduledCard({
  task,
  project,
  onSelect,
  onQuickSchedule,
}: DraggableUnscheduledCardProps) {
  const { t, language } = useTranslation()
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `unsched-task:${task.id}`,
    data: { taskId: task.id, source: 'unscheduled' as const },
  })

  const prio = PRIORITY_META[task.priority]

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={() => onSelect(task.id)}
      className={cn(
        'group flex cursor-grab items-start gap-2 rounded-lg border border-border/80 bg-card px-2.5 py-2 text-left transition-colors hover:border-primary/45 hover:bg-accent/50 active:cursor-grabbing',
        isDragging && 'opacity-35'
      )}
    >
      <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/50 group-hover:text-muted-foreground" />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start justify-between gap-1.5">
          <div className="flex min-w-0 items-start gap-1.5">
            {task.priority > 0 && (
              <span
                className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: prio.dotColor }}
              />
            )}
            <p className="line-clamp-2 text-xs font-medium leading-snug text-foreground">
              {task.title}
            </p>
          </div>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              onQuickSchedule(task)
            }}
            title={t.calendar.scheduleTaskTitle}
            aria-label={t.calendar.scheduleTaskTitle}
            className="shrink-0 rounded p-1 text-muted-foreground opacity-70 transition-colors hover:bg-primary/15 hover:text-primary sm:opacity-0 sm:group-hover:opacity-100"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {formatDuration(task.duration_min ?? 30, language)}
          </span>
          {project && (
            <span className="inline-flex items-center gap-1 truncate">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: project.color }}
              />
              <span className="truncate">{project.name}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

interface UnscheduledSidebarProps {
  todayUnscheduled: Task[]
  backlogUnscheduled: Task[]
  projectMap: Map<string, Project>
  selectedDateISO: string
  onSelectTask: (taskId: string) => void
  className?: string
}

export function UnscheduledSidebar({
  todayUnscheduled,
  backlogUnscheduled,
  projectMap,
  selectedDateISO,
  onSelectTask,
  className,
}: UnscheduledSidebarProps) {
  const { t } = useTranslation()
  const addTask = useTaskStore((s) => s.addTask)
  const updateTask = useTaskStore((s) => s.updateTask)
  const [quickTitle, setQuickTitle] = useState('')
  const [showBacklog, setShowBacklog] = useState(true)

  const handleQuickSchedule = (task: Task) => {
    const now = new Date()
    const currentMin = now.getHours() * 60 + now.getMinutes()
    const nextSlot = Math.max(9 * 60, Math.min(22 * 60, Math.ceil(currentMin / 30) * 30))
    updateTask(task.id, {
      due_date: selectedDateISO || getTodayISO(),
      due_time: minutesToTimeString(nextSlot),
      duration_min: task.duration_min && task.duration_min >= 15 ? task.duration_min : 30,
    })
  }

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = quickTitle.trim()
    if (!trimmed) return
    addTask({
      title: trimmed,
      due_date: selectedDateISO || getTodayISO(),
      due_time: null,
      duration_min: 30,
    })
    setQuickTitle('')
  }

  return (
    <div className={cn('flex h-full flex-col bg-card/40', className)}>
      <div className="border-b border-border/70 px-3.5 py-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t.calendar.unscheduled}
          </h2>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
            {todayUnscheduled.length}
          </span>
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground">
          {t.calendar.unscheduledHint}
        </p>

        <form onSubmit={handleQuickAdd} className="mt-2.5 flex items-center gap-1.5">
          <Input
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder={t.calendar.newDayTaskPlaceholder}
            className="h-8 bg-background/60 text-xs"
          />
          <Button
            type="submit"
            size="icon-sm"
            variant="secondary"
            disabled={!quickTitle.trim()}
            aria-label={t.common.add}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </form>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3">
        <div className="space-y-1.5">
          <p className="px-0.5 text-[11px] font-medium text-muted-foreground">
            {t.calendar.todayNoTime} ({todayUnscheduled.length})
          </p>
          {todayUnscheduled.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border/80 px-3 py-4 text-center text-[11px] text-muted-foreground">
              {t.calendar.allScheduled}
            </div>
          ) : (
            todayUnscheduled.map((task) => (
              <DraggableUnscheduledCard
                key={task.id}
                task={task}
                project={task.project_id ? (projectMap.get(task.project_id) ?? null) : null}
                onSelect={onSelectTask}
                onQuickSchedule={handleQuickSchedule}
              />
            ))
          )}
        </div>

        {backlogUnscheduled.length > 0 && (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setShowBacklog((prev) => !prev)}
              className="flex w-full items-center justify-between px-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
            >
              <span>
                {t.calendar.otherNoTime} ({backlogUnscheduled.length})
              </span>
              <span>{showBacklog ? t.common.hide : t.common.show}</span>
            </button>
            {showBacklog &&
              backlogUnscheduled.map((task) => (
                <DraggableUnscheduledCard
                  key={task.id}
                  task={task}
                  project={task.project_id ? (projectMap.get(task.project_id) ?? null) : null}
                  onSelect={onSelectTask}
                  onQuickSchedule={handleQuickSchedule}
                />
              ))}
          </div>
        )}
      </div>
    </div>
  )
}
