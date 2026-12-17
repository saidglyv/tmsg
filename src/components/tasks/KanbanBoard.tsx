import { useMemo, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import {
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  GripVertical,
  ListChecks,
  MoreHorizontal,
  Plus,
  Repeat,
  Timer,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useTranslation } from '@/i18n/useTranslation'
import { PRIORITY_META } from '@/lib/constants'
import {
  formatDuration,
  formatHumanDate,
  formatTimeDisplay,
  getTodayISO,
  isOverdue,
  isToday,
} from '@/lib/date-utils'
import { useShouldReduceMotion } from '@/lib/use-reduced-motion'
import { cn } from '@/lib/utils'
import { useContextMenuStore } from '@/stores/useContextMenuStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type { Project, Task, TaskStatus } from '@/types'

interface KanbanCardProps {
  task: Task
  project: Project | null
  showProjectBadge: boolean
  isSelected: boolean
  onSelect: () => void
  onMoveStatus: (status: TaskStatus) => void
}

function KanbanCard({
  task,
  project,
  showProjectBadge,
  isSelected,
  onSelect,
  onMoveStatus,
}: KanbanCardProps) {
  const { t, language } = useTranslation()
  const openTaskMenu = useContextMenuStore((s) => s.openTaskMenu)
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `kanban-card:${task.id}`,
    data: { taskId: task.id, currentStatus: task.status },
  })

  const prio = PRIORITY_META[task.priority]
  const overdue = !task.is_completed && isOverdue(task.due_date, task.due_time)
  const dueToday = !task.is_completed && isToday(task.due_date)
  const doneSubs = task.subtasks.filter((s) => s.is_completed).length
  const totalSubs = task.subtasks.length

  const statusOptions: ReadonlyArray<{ id: TaskStatus; label: string }> = [
    { id: 'todo', label: t.kanban.todo },
    { id: 'in_progress', label: t.kanban.inProgress },
    { id: 'done', label: t.kanban.done },
  ]

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={onSelect}
      onContextMenu={(e) => {
        e.preventDefault()
        openTaskMenu(task, e.clientX, e.clientY)
      }}
      className={cn(
        'group relative cursor-grab rounded-xl border bg-card p-3 text-left shadow-xs transition-all active:cursor-grabbing',
        isSelected
          ? 'border-primary/60 ring-1 ring-primary/30'
          : 'border-border/80 hover:border-border hover:shadow-sm',
        isDragging && 'opacity-30'
      )}
    >
      {task.priority > 0 && !task.is_completed && (
        <span
          aria-hidden="true"
          className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full"
          style={{ backgroundColor: prio.dotColor }}
        />
      )}

      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-1.5">
          <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/40 group-hover:text-muted-foreground" />
          <p
            className={cn(
              'text-xs font-medium leading-snug break-words text-foreground',
              task.is_completed && 'text-muted-foreground line-through'
            )}
          >
            {task.title}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {task.priority > 0 && !task.is_completed && (
            <span
              className={cn(
                'rounded px-1.5 py-0.5 text-[10px] font-semibold',
                prio.bgClass
              )}
            >
              {prio.shortLabel}
            </span>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                aria-label={t.kanban.moveTo}
                className="rounded p-0.5 text-muted-foreground opacity-70 transition-opacity hover:bg-accent hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100"
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {statusOptions
                .filter((opt) => opt.id !== task.status)
                .map((opt) => (
                  <DropdownMenuItem
                    key={opt.id}
                    onClick={(e) => {
                      e.stopPropagation()
                      onMoveStatus(opt.id)
                    }}
                  >
                    {t.kanban.moveTo}: {opt.label}
                  </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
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

        {task.recurrence && <Repeat className="h-3 w-3" />}

        {task.focused_minutes > 0 && (
          <span className="inline-flex items-center gap-0.5 rounded bg-primary/12 px-1.5 py-0.2 text-[10px] font-medium text-primary">
            <Timer className="h-2.5 w-2.5" />
            {formatDuration(task.focused_minutes, language)}
          </span>
        )}

        {totalSubs > 0 && (
          <span className="inline-flex items-center gap-1 tabular-nums">
            <ListChecks className="h-3 w-3" />
            {doneSubs}/{totalSubs}
          </span>
        )}

        {showProjectBadge && project && (
          <span className="inline-flex items-center gap-1">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: project.color }}
            />
            <span className="max-w-[90px] truncate">{project.name}</span>
          </span>
        )}

        {task.tags.slice(0, 2).map((tag) => (
          <span
            key={tag}
            className="rounded bg-secondary px-1.5 py-0.2 text-[10px] text-secondary-foreground"
          >
            #{tag}
          </span>
        ))}
      </div>
    </div>
  )
}

interface KanbanColumnProps {
  status: TaskStatus
  title: string
  accentColor: string
  Icon: typeof Circle
  tasks: Task[]
  projectMap: Map<string, Project>
  showProjectBadges: boolean
  selectedTaskId: string | null
  onSelectTask: (id: string) => void
  onMoveStatus: (taskId: string, nextStatus: TaskStatus) => void
  onQuickCreate: (status: TaskStatus, title: string) => void
}

function KanbanColumn({
  status,
  title,
  accentColor,
  Icon,
  tasks,
  projectMap,
  showProjectBadges,
  selectedTaskId,
  onSelectTask,
  onMoveStatus,
  onQuickCreate,
}: KanbanColumnProps) {
  const { t } = useTranslation()
  const { isOver, setNodeRef } = useDroppable({
    id: `kanban-col:${status}`,
    data: { status },
  })
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    if (!draft.trim()) return
    onQuickCreate(status, draft.trim())
    setDraft('')
    setAdding(false)
  }

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex min-h-[260px] min-w-[260px] flex-1 flex-col rounded-2xl border bg-muted/35 p-2.5 transition-colors',
        isOver ? 'border-primary/60 bg-primary/8' : 'border-border/70'
      )}
    >
      {/* Column Header */}
      <div className="mb-2.5 flex items-center justify-between px-1.5 py-1">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 shrink-0" style={{ color: accentColor }} />
          <h3 className="text-xs font-semibold tracking-tight text-foreground">{title}</h3>
          <span className="rounded-full bg-background/80 px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
            {tasks.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setAdding((prev) => !prev)}
          title={t.common.add}
          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-background/80 hover:text-foreground"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Inline Card Creator */}
      {adding && (
        <form onSubmit={handleCreate} className="mb-2 px-0.5">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setAdding(false)
                setDraft('')
              }
            }}
            placeholder={t.kanban.addCardPlaceholder}
            autoFocus
            className="w-full rounded-xl border border-primary/50 bg-card px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </form>
      )}

      {/* Cards */}
      <div className="flex-1 space-y-2 overflow-y-auto px-0.5 pb-1">
        {tasks.length === 0 ? (
          <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-border/70 text-[11px] text-muted-foreground">
            {t.kanban.emptyColumn}
          </div>
        ) : (
          tasks.map((task) => (
            <KanbanCard
              key={task.id}
              task={task}
              project={task.project_id ? (projectMap.get(task.project_id) ?? null) : null}
              showProjectBadge={showProjectBadges}
              isSelected={selectedTaskId === task.id}
              onSelect={() => onSelectTask(task.id)}
              onMoveStatus={(nextStatus) => onMoveStatus(task.id, nextStatus)}
            />
          ))
        )}
      </div>
    </div>
  )
}

interface KanbanBoardProps {
  tasks: Task[]
  projectMap: Map<string, Project>
  showProjectBadges: boolean
}

export function KanbanBoard({
  tasks,
  projectMap,
  showProjectBadges,
}: KanbanBoardProps) {
  const { t } = useTranslation()
  const reduceMotion = useShouldReduceMotion()
  const activeView = useTaskStore((s) => s.activeView)
  const selectedTaskId = useTaskStore((s) => s.selectedTaskId)
  const selectTask = useTaskStore((s) => s.selectTask)
  const setTaskStatus = useTaskStore((s) => s.setTaskStatus)
  const addTask = useTaskStore((s) => s.addTask)

  const defaultProjectId = useSettingsStore((s) => s.cloud.defaultProjectId)
  const defaultPriority = useSettingsStore((s) => s.cloud.defaultPriority)
  const defaultDueDate = useSettingsStore((s) => s.cloud.defaultDueDate)

  const [draggingId, setDraggingId] = useState<string | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  )

  const grouped = useMemo(() => {
    const todo: Task[] = []
    const inProgress: Task[] = []
    const done: Task[] = []

    for (const task of tasks) {
      if (task.is_completed || task.status === 'done') {
        done.push(task)
      } else if (task.status === 'in_progress') {
        inProgress.push(task)
      } else {
        todo.push(task)
      }
    }

    return { todo, inProgress, done }
  }, [tasks])

  const draggingTask = useMemo(
    () => (draggingId ? (tasks.find((t) => t.id === draggingId) ?? null) : null),
    [tasks, draggingId]
  )

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as { taskId?: string } | undefined
    if (data?.taskId) setDraggingId(data.taskId)
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    setDraggingId(null)
    if (!over) return

    const activeData = active.data.current as { taskId?: string } | undefined
    const overData = over.data.current as { status?: TaskStatus } | undefined
    if (!activeData?.taskId || !overData?.status) return

    setTaskStatus(activeData.taskId, overData.status)
  }

  const handleQuickCreate = (status: TaskStatus, title: string) => {
    const today = getTodayISO()
    let project_id: string | null = defaultProjectId
    let due_date: string | null = defaultDueDate === 'today' ? today : null

    if (activeView.type === 'project') {
      project_id = activeView.id
    } else if (activeView.id === 'inbox') {
      project_id = null
    } else if (activeView.id === 'today' || activeView.id === 'next7') {
      due_date = today
    }

    const created = addTask({
      title,
      project_id,
      due_date,
      priority: defaultPriority,
      status,
    })
    if (window.innerWidth >= 768) {
      selectTask(created.id)
    }
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDraggingId(null)}
    >
      <div className="flex h-full gap-3 overflow-x-auto pb-2">
        <KanbanColumn
          status="todo"
          title={t.kanban.todo}
          accentColor="#64748b"
          Icon={Circle}
          tasks={grouped.todo}
          projectMap={projectMap}
          showProjectBadges={showProjectBadges}
          selectedTaskId={selectedTaskId}
          onSelectTask={selectTask}
          onMoveStatus={setTaskStatus}
          onQuickCreate={handleQuickCreate}
        />

        <KanbanColumn
          status="in_progress"
          title={t.kanban.inProgress}
          accentColor="#f59e0b"
          Icon={Clock}
          tasks={grouped.inProgress}
          projectMap={projectMap}
          showProjectBadges={showProjectBadges}
          selectedTaskId={selectedTaskId}
          onSelectTask={selectTask}
          onMoveStatus={setTaskStatus}
          onQuickCreate={handleQuickCreate}
        />

        <KanbanColumn
          status="done"
          title={t.kanban.done}
          accentColor="#10b981"
          Icon={CheckCircle2}
          tasks={grouped.done}
          projectMap={projectMap}
          showProjectBadges={showProjectBadges}
          selectedTaskId={selectedTaskId}
          onSelectTask={selectTask}
          onMoveStatus={setTaskStatus}
          onQuickCreate={handleQuickCreate}
        />
      </div>

      <DragOverlay dropAnimation={null}>
        {draggingTask && (
          <div
            className={cn(
              'w-64 rounded-xl border border-primary/60 bg-popover p-3 shadow-2xl ring-1 ring-primary/25',
              !reduceMotion && 'scale-[1.03] -rotate-[0.75deg] transition-transform'
            )}
          >
            <p className="truncate text-xs font-semibold text-foreground">
              {draggingTask.title}
            </p>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}
