import { useMemo, useState, type RefObject } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Inbox,
  Kanban,
  List,
  Menu,
  Plus,
  Search,
  Sun,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { KanbanSkeleton, TaskListSkeleton } from '@/components/ui/skeleton'
import { KanbanBoard } from '@/components/tasks/KanbanBoard'
import { QuickAddTask } from '@/components/tasks/QuickAddTask'
import { TaskItem } from '@/components/tasks/TaskItem'
import { useTranslation } from '@/i18n/useTranslation'
import { PROJECT_ICONS } from '@/lib/constants'
import { addDaysISO, getTodayISO } from '@/lib/date-utils'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useSyncStore } from '@/stores/useSyncStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type { Project, Task } from '@/types'

interface TaskListPanelProps {
  quickAddRef: RefObject<HTMLInputElement | null>
}

export function TaskListPanel({ quickAddRef }: TaskListPanelProps) {
  const { t } = useTranslation()
  const tasks = useTaskStore((s) => s.tasks)
  const projects = useTaskStore((s) => s.projects)
  const activeView = useTaskStore((s) => s.activeView)
  const taskLayoutMode = useTaskStore((s) => s.taskLayoutMode)
  const setTaskLayoutMode = useTaskStore((s) => s.setTaskLayoutMode)
  const selectedTaskId = useTaskStore((s) => s.selectedTaskId)
  const selectTask = useTaskStore((s) => s.selectTask)
  const toggleTaskComplete = useTaskStore((s) => s.toggleTaskComplete)
  const reorderTasks = useTaskStore((s) => s.reorderTasks)
  const loadSampleTasks = useTaskStore((s) => s.loadSampleTasks)
  const hasHydrated = useTaskStore((s) => s.hasHydrated)
  const setSidebarOpen = useTaskStore((s) => s.setSidebarOpen)
  const setSearchOpen = useTaskStore((s) => s.setSearchOpen)

  const syncStatus = useSyncStore((s) => s.status)
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt)
  const completedTasksDisplay = useSettingsStore((s) => s.cloud.completedTasksDisplay)

  const isInitialLoading =
    !hasHydrated || (syncStatus === 'syncing' && lastSyncedAt === null && tasks.length === 0)

  const [showCompletedInList, setShowCompletedInList] = useState(false)

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>()
    for (const p of projects) {
      map.set(p.id, p)
    }
    return map
  }, [projects])

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  const headerInfo = useMemo(() => {
    if (activeView.type === 'project') {
      const proj = projectMap.get(activeView.id)
      if (proj) {
        return {
          title: proj.name,
          color: proj.color,
          Icon: PROJECT_ICONS[proj.icon],
          showProjectBadges: false,
        }
      }
    }

    const smartId = activeView.type === 'smart' ? activeView.id : 'inbox'
    switch (smartId) {
      case 'today':
        return {
          title: t.nav.today,
          color: '#fbbf24',
          Icon: Sun,
          showProjectBadges: true,
        }
      case 'next7':
        return {
          title: t.nav.next7,
          color: '#818cf8',
          Icon: CalendarDays,
          showProjectBadges: true,
        }
      case 'completed':
        return {
          title: t.nav.completed,
          color: '#34d399',
          Icon: CheckCircle2,
          showProjectBadges: true,
        }
      case 'inbox':
      default:
        return {
          title: t.nav.inbox,
          color: '#38bdf8',
          Icon: Inbox,
          showProjectBadges: false,
        }
    }
  }, [activeView, projectMap, t])

  const { activeTasks, completedTasks, scopedTasks } = useMemo(() => {
    const today = getTodayISO()
    const in7 = addDaysISO(6)
    const sorted = [...tasks].sort((a, b) => a.order - b.order)

    if (activeView.type === 'smart' && activeView.id === 'completed') {
      const done = sorted
        .filter((item) => item.is_completed)
        .sort((a, b) =>
          (b.completed_at ?? b.updated_at).localeCompare(a.completed_at ?? a.updated_at)
        )
      return { activeTasks: [] as Task[], completedTasks: done, scopedTasks: done }
    }

    const matchesScope = (task: Task): boolean => {
      if (activeView.type === 'project') {
        return task.project_id === activeView.id
      }
      switch (activeView.id) {
        case 'inbox':
          return task.project_id === null
        case 'today':
          return task.due_date !== null && task.due_date <= today
        case 'next7':
          return task.due_date !== null && task.due_date <= in7
        default:
          return false
      }
    }

    const active: Task[] = []
    const completed: Task[] = []
    const allScoped: Task[] = []

    for (const task of sorted) {
      if (!matchesScope(task)) continue
      allScoped.push(task)
      if (task.is_completed) {
        completed.push(task)
      } else {
        active.push(task)
      }
    }

    return { activeTasks: active, completedTasks: completed, scopedTasks: allScoped }
  }, [tasks, activeView])

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    reorderTasks(String(active.id), String(over.id))
  }

  const isCompletedView = activeView.type === 'smart' && activeView.id === 'completed'
  const HeaderIcon = headerInfo.Icon

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col bg-background">
      <header className="flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-border/80 px-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            variant="ghost"
            size="icon-sm"
            className="md:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label="Menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <HeaderIcon className="h-4.5 w-4.5 shrink-0" style={{ color: headerInfo.color }} />
          <h1 className="truncate text-[15px] font-semibold tracking-tight text-foreground sm:text-base">
            {headerInfo.title}
          </h1>
          <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
            {isCompletedView ? completedTasks.length : activeTasks.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* List / Kanban Switcher */}
          {!isCompletedView && (
            <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
              <button
                type="button"
                onClick={() => setTaskLayoutMode('list')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors',
                  taskLayoutMode === 'list'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <List className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.tasks.listView}</span>
              </button>
              <button
                type="button"
                onClick={() => setTaskLayoutMode('kanban')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors',
                  taskLayoutMode === 'kanban'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Kanban className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.tasks.kanbanView}</span>
              </button>
            </div>
          )}

          <Button
            variant="ghost"
            size="icon-sm"
            className="md:hidden"
            onClick={() => setSearchOpen(true)}
            aria-label={t.common.search}
          >
            <Search className="h-4 w-4 text-muted-foreground" />
          </Button>
        </div>
      </header>

      {/* Quick Add Bar */}
      <div className="shrink-0 px-4 pt-3 pb-2 sm:px-5">
        <QuickAddTask inputRef={quickAddRef} />
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-6 pt-1 sm:px-4">
        {isInitialLoading ? (
          !isCompletedView && taskLayoutMode === 'kanban' ? (
            <KanbanSkeleton />
          ) : (
            <TaskListSkeleton />
          )
        ) : !isCompletedView && taskLayoutMode === 'kanban' ? (
          <KanbanBoard
            tasks={scopedTasks}
            projectMap={projectMap}
            showProjectBadges={headerInfo.showProjectBadges}
          />
        ) : isCompletedView ? (
          completedTasks.length === 0 ? (
            <EmptyState
              variant="completed"
              title={t.tasks.emptyCompletedTitle}
              description={t.tasks.emptyCompletedHint}
            />
          ) : (
            <div className="density-task-list">
              {completedTasks.map((task) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  project={task.project_id ? (projectMap.get(task.project_id) ?? null) : null}
                  showProjectBadge={true}
                  isSelected={selectedTaskId === task.id}
                  draggable={false}
                  onSelect={() => selectTask(task.id)}
                  onToggleComplete={() => toggleTaskComplete(task.id)}
                />
              ))}
            </div>
          )
        ) : (
          <div className="space-y-4">
            {activeTasks.length === 0 ? (
              <EmptyState
                variant="tasks"
                title={t.tasks.emptyListTitle}
                description={t.tasks.emptyListHint}
                actions={
                  <>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => quickAddRef.current?.focus()}
                      className="h-8 gap-1.5 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {t.tasks.addTaskAction}
                    </Button>
                    {tasks.length === 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={loadSampleTasks}
                        className="h-8 text-xs"
                      >
                        {t.tasks.loadSamplesAction}
                      </Button>
                    )}
                  </>
                }
              />
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={activeTasks.map((item) => item.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="density-task-list">
                    {activeTasks.map((task) => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        project={
                          task.project_id ? (projectMap.get(task.project_id) ?? null) : null
                        }
                        showProjectBadge={headerInfo.showProjectBadges}
                        isSelected={selectedTaskId === task.id}
                        draggable={true}
                        onSelect={() => selectTask(task.id)}
                        onToggleComplete={() => toggleTaskComplete(task.id)}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            )}

            {completedTasksDisplay === 'bottom' && completedTasks.length > 0 && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowCompletedInList((prev) => !prev)}
                  className="mb-1.5 flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  {showCompletedInList ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                  <span>{t.tasks.completedSection}</span>
                  <span className="rounded-full bg-muted px-1.5 py-0.2 text-[11px] tabular-nums">
                    {completedTasks.length}
                  </span>
                </button>

                {showCompletedInList && (
                  <div className="density-task-list opacity-80">
                    {completedTasks.map((task) => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        project={
                          task.project_id ? (projectMap.get(task.project_id) ?? null) : null
                        }
                        showProjectBadge={headerInfo.showProjectBadges}
                        isSelected={selectedTaskId === task.id}
                        draggable={false}
                        onSelect={() => selectTask(task.id)}
                        onToggleComplete={() => toggleTaskComplete(task.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
