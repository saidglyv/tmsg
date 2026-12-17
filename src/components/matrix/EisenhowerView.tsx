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
  Check,
  GripVertical,
  LayoutGrid,
  Menu,
  MoreHorizontal,
  Plus,
  Timer,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useIsMobileViewport } from '@/components/ui/responsive-modal'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { TaskDetailPanel } from '@/components/tasks/TaskDetailPanel'
import { useTranslation } from '@/i18n/useTranslation'
import { formatDuration, formatHumanDate, getTodayISO, isOverdue } from '@/lib/date-utils'
import { useShouldReduceMotion } from '@/lib/use-reduced-motion'
import { cn } from '@/lib/utils'
import { useContextMenuStore } from '@/stores/useContextMenuStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type { Priority, Project, Task } from '@/types'

interface MatrixCardProps {
  task: Task
  project: Project | null
  quadrants: ReadonlyArray<{ priority: Priority; label: string; dotColor: string }>
  onSelect: () => void
  onToggleComplete: () => void
  onMovePriority: (priority: Priority) => void
}

function MatrixCard({
  task,
  project,
  quadrants,
  onSelect,
  onToggleComplete,
  onMovePriority,
}: MatrixCardProps) {
  const { t, language } = useTranslation()
  const openTaskMenu = useContextMenuStore((s) => s.openTaskMenu)
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `matrix-task:${task.id}`,
    data: { taskId: task.id, priority: task.priority },
  })

  const overdue = isOverdue(task.due_date, task.due_time)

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
        'group flex cursor-grab items-start gap-2 rounded-xl border border-border/80 bg-card px-2.5 py-2 text-left shadow-2xs transition-all hover:border-border active:cursor-grabbing',
        isDragging && 'opacity-35'
      )}
    >
      <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/40 group-hover:text-muted-foreground" />

      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          onToggleComplete()
        }}
        className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-muted-foreground/50 transition-colors hover:border-primary hover:bg-primary/15"
      >
        {task.is_completed && <Check className="h-2.5 w-2.5 text-primary" />}
      </button>

      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium leading-snug break-words text-foreground">
          {task.title}
        </p>

        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-muted-foreground">
          {task.due_date && (
            <span className={cn('inline-flex items-center gap-1', overdue && 'text-rose-500')}>
              <Calendar className="h-2.5 w-2.5" />
              {formatHumanDate(task.due_date, language)}
            </span>
          )}
          {task.focused_minutes > 0 && (
            <span className="inline-flex items-center gap-0.5 text-primary">
              <Timer className="h-2.5 w-2.5" />
              {formatDuration(task.focused_minutes, language)}
            </span>
          )}
          {project && (
            <span className="inline-flex items-center gap-1">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: project.color }}
              />
              <span className="max-w-[90px] truncate">{project.name}</span>
            </span>
          )}
        </div>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            aria-label={t.matrix.moveTo}
            className="shrink-0 rounded p-0.5 text-muted-foreground opacity-75 transition-opacity hover:bg-accent hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100"
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {quadrants
            .filter((q) => q.priority !== task.priority)
            .map((q) => (
              <DropdownMenuItem
                key={q.priority}
                onClick={(e) => {
                  e.stopPropagation()
                  onMovePriority(q.priority)
                }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: q.dotColor }}
                />
                <span>{q.label}</span>
              </DropdownMenuItem>
            ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

interface QuadrantBoxProps {
  priority: Priority
  title: string
  subtitle: string
  accentColor: string
  badgeLabel: string
  tasks: Task[]
  projectMap: Map<string, Project>
  quadrantsMeta: ReadonlyArray<{ priority: Priority; label: string; dotColor: string }>
  onSelectTask: (id: string) => void
  onToggleComplete: (id: string) => void
  onMovePriority: (taskId: string, priority: Priority) => void
  onQuickAdd: (priority: Priority, title: string) => void
}

function QuadrantBox({
  priority,
  title,
  subtitle,
  accentColor,
  badgeLabel,
  tasks,
  projectMap,
  quadrantsMeta,
  onSelectTask,
  onToggleComplete,
  onMovePriority,
  onQuickAdd,
}: QuadrantBoxProps) {
  const { t } = useTranslation()
  const { isOver, setNodeRef } = useDroppable({
    id: `quadrant:${priority}`,
    data: { priority },
  })
  const [draft, setDraft] = useState('')

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault()
    if (!draft.trim()) return
    onQuickAdd(priority, draft.trim())
    setDraft('')
  }

  return (
    <div
      ref={setNodeRef}
      style={{
        borderTopColor: accentColor,
      }}
      className={cn(
        'flex min-h-[260px] flex-col rounded-2xl border border-t-[3px] bg-card/55 p-3.5 shadow-xs transition-colors',
        isOver ? 'border-primary bg-primary/8' : 'border-border'
      )}
    >
      {/* Quadrant Header */}
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
              style={{ backgroundColor: accentColor }}
            >
              {badgeLabel}
            </span>
            <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{subtitle}</p>
        </div>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
          {tasks.length}
        </span>
      </div>

      {/* Inline Quick Add */}
      <form onSubmit={handleAdd} className="mb-2.5 flex items-center gap-1.5">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t.matrix.addPlaceholder}
          className="h-8 flex-1 rounded-lg border border-border/80 bg-background/60 px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:outline-none"
        />
        <Button
          type="submit"
          size="icon-sm"
          variant="secondary"
          disabled={!draft.trim()}
          aria-label={t.common.add}
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </form>

      {/* Task Cards */}
      <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {tasks.length === 0 ? (
          <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-border/70 text-xs text-muted-foreground">
            {t.matrix.emptyQuadrant}
          </div>
        ) : (
          tasks.map((task) => (
            <MatrixCard
              key={task.id}
              task={task}
              project={task.project_id ? (projectMap.get(task.project_id) ?? null) : null}
              quadrants={quadrantsMeta}
              onSelect={() => onSelectTask(task.id)}
              onToggleComplete={() => onToggleComplete(task.id)}
              onMovePriority={(p) => onMovePriority(task.id, p)}
            />
          ))
        )}
      </div>
    </div>
  )
}

export function EisenhowerView() {
  const { t } = useTranslation()
  const isMobile = useIsMobileViewport()
  const reduceMotion = useShouldReduceMotion()
  const tasks = useTaskStore((s) => s.tasks)
  const projects = useTaskStore((s) => s.projects)
  const updateTask = useTaskStore((s) => s.updateTask)
  const addTask = useTaskStore((s) => s.addTask)
  const toggleTaskComplete = useTaskStore((s) => s.toggleTaskComplete)
  const setSidebarOpen = useTaskStore((s) => s.setSidebarOpen)

  const [projectFilter, setProjectFilter] = useState<string>('__all__')
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [inspectingTaskId, setInspectingTaskId] = useState<string | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  )

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>()
    for (const p of projects) map.set(p.id, p)
    return map
  }, [projects])

  const filteredTasks = useMemo(() => {
    return tasks
      .filter((task) => {
        if (task.is_completed) return false
        if (projectFilter === '__all__') return true
        if (projectFilter === '__inbox__') return task.project_id === null
        return task.project_id === projectFilter
      })
      .sort((a, b) => a.order - b.order)
  }, [tasks, projectFilter])

  const byQuadrant = useMemo(() => {
    return {
      q1: filteredTasks.filter((item) => item.priority === 3),
      q2: filteredTasks.filter((item) => item.priority === 2),
      q3: filteredTasks.filter((item) => item.priority === 1),
      q4: filteredTasks.filter((item) => item.priority === 0),
    }
  }, [filteredTasks])

  const quadrantsMeta = useMemo(
    () =>
      [
        { priority: 3 as Priority, label: `I • ${t.matrix.q1Title}`, dotColor: '#f43f5e' },
        { priority: 2 as Priority, label: `II • ${t.matrix.q2Title}`, dotColor: '#f59e0b' },
        { priority: 1 as Priority, label: `III • ${t.matrix.q3Title}`, dotColor: '#3b82f6' },
        { priority: 0 as Priority, label: `IV • ${t.matrix.q4Title}`, dotColor: '#64748b' },
      ] as const,
    [t]
  )

  const draggingTask = useMemo(
    () => (draggingId ? (tasks.find((item) => item.id === draggingId) ?? null) : null),
    [tasks, draggingId]
  )

  const inspectingTask = useMemo(
    () =>
      inspectingTaskId ? (tasks.find((item) => item.id === inspectingTaskId) ?? null) : null,
    [tasks, inspectingTaskId]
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
    const overData = over.data.current as { priority?: Priority } | undefined
    if (!activeData?.taskId || overData?.priority === undefined) return

    updateTask(activeData.taskId, { priority: overData.priority })
  }

  const handleQuickAdd = (priority: Priority, title: string) => {
    const project_id =
      projectFilter === '__all__' || projectFilter === '__inbox__' ? null : projectFilter
    addTask({
      title,
      project_id,
      priority,
      due_date: priority === 3 ? getTodayISO() : null,
    })
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDraggingId(null)}
    >
      <section className="flex h-full min-w-0 flex-1 flex-col bg-background">
        <header className="flex min-h-[52px] shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/80 px-4 py-2 sm:px-5">
          <div className="flex items-center gap-2.5">
            <Button
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="Menu"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <LayoutGrid className="h-4.5 w-4.5 text-primary" />
            <div>
              <h1 className="text-[15px] font-semibold tracking-tight text-foreground sm:text-base">
                {t.matrix.title}
              </h1>
              <p className="hidden text-[11px] text-muted-foreground sm:block">
                {t.matrix.subtitle}
              </p>
            </div>
          </div>

          <div className="w-44">
            <Select value={projectFilter} onValueChange={setProjectFilter}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">{t.matrix.allProjects}</SelectItem>
                <SelectItem value="__inbox__">{t.nav.inbox}</SelectItem>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </header>

        {/* 2x2 Quadrants Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="mx-auto grid h-full min-h-[560px] max-w-6xl gap-4 md:grid-cols-2">
            <QuadrantBox
              priority={3}
              badgeLabel="I"
              title={t.matrix.q1Title}
              subtitle={t.matrix.q1Sub}
              accentColor="#f43f5e"
              tasks={byQuadrant.q1}
              projectMap={projectMap}
              quadrantsMeta={quadrantsMeta}
              onSelectTask={setInspectingTaskId}
              onToggleComplete={toggleTaskComplete}
              onMovePriority={(id, p) => updateTask(id, { priority: p })}
              onQuickAdd={handleQuickAdd}
            />

            <QuadrantBox
              priority={2}
              badgeLabel="II"
              title={t.matrix.q2Title}
              subtitle={t.matrix.q2Sub}
              accentColor="#f59e0b"
              tasks={byQuadrant.q2}
              projectMap={projectMap}
              quadrantsMeta={quadrantsMeta}
              onSelectTask={setInspectingTaskId}
              onToggleComplete={toggleTaskComplete}
              onMovePriority={(id, p) => updateTask(id, { priority: p })}
              onQuickAdd={handleQuickAdd}
            />

            <QuadrantBox
              priority={1}
              badgeLabel="III"
              title={t.matrix.q3Title}
              subtitle={t.matrix.q3Sub}
              accentColor="#3b82f6"
              tasks={byQuadrant.q3}
              projectMap={projectMap}
              quadrantsMeta={quadrantsMeta}
              onSelectTask={setInspectingTaskId}
              onToggleComplete={toggleTaskComplete}
              onMovePriority={(id, p) => updateTask(id, { priority: p })}
              onQuickAdd={handleQuickAdd}
            />

            <QuadrantBox
              priority={0}
              badgeLabel="IV"
              title={t.matrix.q4Title}
              subtitle={t.matrix.q4Sub}
              accentColor="#64748b"
              tasks={byQuadrant.q4}
              projectMap={projectMap}
              quadrantsMeta={quadrantsMeta}
              onSelectTask={setInspectingTaskId}
              onToggleComplete={toggleTaskComplete}
              onMovePriority={(id, p) => updateTask(id, { priority: p })}
              onQuickAdd={handleQuickAdd}
            />
          </div>
        </div>

        <DragOverlay dropAnimation={null}>
          {draggingTask && (
            <div
              className={cn(
                'w-60 rounded-xl border border-primary/60 bg-popover px-3 py-2 shadow-2xl ring-1 ring-primary/25',
                !reduceMotion && 'scale-[1.03] -rotate-[0.75deg] transition-transform'
              )}
            >
              <p className="truncate text-xs font-semibold text-foreground">
                {draggingTask.title}
              </p>
            </div>
          )}
        </DragOverlay>

        <Sheet
          open={inspectingTask !== null}
          onOpenChange={(open) => {
            if (!open) setInspectingTaskId(null)
          }}
        >
          <SheetContent
            side={isMobile ? 'bottom' : 'right'}
            showHandle={isMobile}
            onSwipeClose={() => setInspectingTaskId(null)}
            className={cn(
              'p-0',
              isMobile ? 'h-[88dvh] overflow-hidden' : 'w-full max-w-md'
            )}
          >
            <SheetTitle className="sr-only">{t.nav.tasks}</SheetTitle>
            <SheetDescription className="sr-only">{t.matrix.title}</SheetDescription>
            <div className="min-h-0 flex-1 overflow-hidden">
              <TaskDetailPanel
                task={inspectingTask}
                onClose={() => setInspectingTaskId(null)}
              />
            </div>
          </SheetContent>
        </Sheet>
      </section>
    </DndContext>
  )
}
