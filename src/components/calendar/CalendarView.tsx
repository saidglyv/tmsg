import { useTodayISO } from '@/hooks/useTodayISO'
import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  ListTodo,
  Menu,
  Plus,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ResponsiveModal, useIsMobileViewport } from '@/components/ui/responsive-modal'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { CalendarTimeBlock } from '@/components/calendar/CalendarTimeBlock'
import {
  END_MINUTES,
  SLOT_HEIGHT_PX,
  SLOT_MINUTES,
  START_MINUTES,
  TIME_SLOTS,
  TOTAL_GRID_HEIGHT_PX,
  layoutDayTasks,
} from '@/components/calendar/calendar-layout'
import { UnscheduledSidebar } from '@/components/calendar/UnscheduledSidebar'
import { TaskDetailPanel } from '@/components/tasks/TaskDetailPanel'
import { useTranslation } from '@/i18n/useTranslation'
import {
  addDaysISO,
  formatDuration,
  formatHumanDate,
  formatShortWeekdayAndDay,
  formatTimeDisplay,
  getTodayISO,
  getWeekDatesISO,
  parseISODate,
} from '@/lib/date-utils'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { CalendarViewMode, Project, Task } from '@/types'

interface DroppableTimeSlotProps {
  dateISO: string
  time: string
  displayTime: string
  isHourStart: boolean
  onSlotClick: (dateISO: string, time: string) => void
}

function DroppableTimeSlot({
  dateISO,
  time,
  displayTime,
  isHourStart,
  onSlotClick,
}: DroppableTimeSlotProps) {
  const { isOver, setNodeRef } = useDroppable({
    id: `slot|${dateISO}|${time}`,
    data: { dateISO, time },
  })

  return (
    <div
      ref={setNodeRef}
      onClick={() => onSlotClick(dateISO, time)}
      style={{ height: `${SLOT_HEIGHT_PX}px` }}
      className={cn(
        'group/slot relative border-b transition-colors',
        isHourStart ? 'border-border/35' : 'border-border/75',
        isOver
          ? 'bg-primary/20 ring-1 ring-inset ring-primary/60'
          : 'hover:bg-accent/35'
      )}
    >
      <span className="pointer-events-none absolute right-1.5 top-1 hidden items-center gap-0.5 text-[10px] text-muted-foreground/70 group-hover/slot:inline-flex">
        <Plus className="h-2.5 w-2.5" />
        {displayTime}
      </span>
    </div>
  )
}

export function CalendarView() {
  const { t, language } = useTranslation()
  const isMobile = useIsMobileViewport()
  const tasks = useTaskStore((s) => s.tasks)
  const projects = useTaskStore((s) => s.projects)
  const updateTask = useTaskStore((s) => s.updateTask)
  const addTask = useTaskStore((s) => s.addTask)
  const toggleTaskComplete = useTaskStore((s) => s.toggleTaskComplete)
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen)

  const weekStart = useSettingsStore((s) => s.cloud.weekStart)
  const timeFormat = useSettingsStore((s) => s.cloud.timeFormat)

  const [viewMode, setViewMode] = useState<CalendarViewMode>('day')
  const [anchorDateISO, setAnchorDateISO] = useState<string>(() => getTodayISO())
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null)
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [unscheduledDrawerOpen, setUnscheduledDrawerOpen] = useState(false)
  const [slotModal, setSlotModal] = useState<{ dateISO: string; time: string } | null>(null)
  const [slotTitle, setSlotTitle] = useState('')
  const [slotDuration, setSlotDuration] = useState(30)
  const [nowMinutes, setNowMinutes] = useState<number>(() => {
    const now = new Date()
    return now.getHours() * 60 + now.getMinutes()
  })

  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const todayISO = useTodayISO()

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = new Date()
      setNowMinutes(now.getHours() * 60 + now.getMinutes())
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const el = scrollContainerRef.current
    if (!el) return
    const targetMinutes =
      nowMinutes >= START_MINUTES + 60 && nowMinutes <= END_MINUTES - 120
        ? nowMinutes - 60
        : 8 * 60
    const offsetPx = ((targetMinutes - START_MINUTES) / SLOT_MINUTES) * SLOT_HEIGHT_PX
    el.scrollTop = Math.max(0, offsetPx)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    })
  )

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>()
    for (const p of projects) map.set(p.id, p)
    return map
  }, [projects])

  const visibleDates = useMemo<string[]>(() => {
    if (viewMode === 'day') return [anchorDateISO]
    return getWeekDatesISO(anchorDateISO, weekStart)
  }, [viewMode, anchorDateISO, weekStart])

  const { todayUnscheduled, backlogUnscheduled } = useMemo(() => {
    const sorted = [...tasks].sort((a, b) => a.order - b.order)
    const todayList: Task[] = []
    const backlogList: Task[] = []

    for (const task of sorted) {
      if (task.is_completed || task.due_time !== null) continue
      if (task.due_date === anchorDateISO) {
        todayList.push(task)
      } else {
        backlogList.push(task)
      }
    }

    return { todayUnscheduled: todayList, backlogUnscheduled: backlogList }
  }, [tasks, anchorDateISO])

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>()
    for (const date of visibleDates) {
      map.set(date, [])
    }
    for (const task of tasks) {
      if (!task.due_date || !task.due_time) continue
      const bucket = map.get(task.due_date)
      if (bucket) {
        bucket.push(task)
      }
    }
    return map
  }, [tasks, visibleDates])

  const draggingTask = useMemo(
    () => (draggingTaskId ? (tasks.find((item) => item.id === draggingTaskId) ?? null) : null),
    [tasks, draggingTaskId]
  )

  const editingTask = useMemo(
    () => (editingTaskId ? (tasks.find((item) => item.id === editingTaskId) ?? null) : null),
    [tasks, editingTaskId]
  )

  const stepAnchor = (direction: -1 | 1) => {
    const base = parseISODate(anchorDateISO) ?? new Date()
    const delta = viewMode === 'day' ? direction : direction * 7
    setAnchorDateISO(addDaysISO(delta, base))
  }

  const rangeLabel = useMemo(() => {
    if (viewMode === 'day') {
      const info = formatShortWeekdayAndDay(anchorDateISO, language)
      const rel =
        anchorDateISO === todayISO
          ? `${t.common.today} · `
          : anchorDateISO === addDaysISO(1)
            ? `${t.common.tomorrow} · `
            : ''
      return `${rel}${info.weekday}, ${info.day} ${info.month}`
    }
    const first = formatShortWeekdayAndDay(visibleDates[0], language)
    const last = formatShortWeekdayAndDay(visibleDates[visibleDates.length - 1], language)
    if (first.month === last.month) {
      return `${first.day}–${last.day} ${last.month}`
    }
    return `${first.day} ${first.month} – ${last.day} ${last.month}`
  }, [viewMode, anchorDateISO, todayISO, visibleDates, language, t])

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as { taskId?: string } | undefined
    if (data?.taskId) {
      setDraggingTaskId(data.taskId)
    }
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    setDraggingTaskId(null)
    if (!over) return

    const activeData = active.data.current as { taskId?: string } | undefined
    const overData = over.data.current as { dateISO?: string; time?: string } | undefined
    if (!activeData?.taskId || !overData?.dateISO || !overData?.time) return

    const task = tasks.find((item) => item.id === activeData.taskId)
    if (!task) return

    updateTask(task.id, {
      due_date: overData.dateISO,
      due_time: overData.time,
      duration_min: task.duration_min && task.duration_min >= 15 ? task.duration_min : 30,
    })
    setUnscheduledDrawerOpen(false)
  }

  const handleSlotClick = (dateISO: string, time: string) => {
    setSlotModal({ dateISO, time })
    setSlotTitle('')
    setSlotDuration(30)
  }

  const handleCreateSlotTask = (e: React.FormEvent) => {
    e.preventDefault()
    if (!slotModal || !slotTitle.trim()) return
    addTask({
      title: slotTitle.trim(),
      due_date: slotModal.dateISO,
      due_time: slotModal.time,
      duration_min: slotDuration,
    })
    setSlotModal(null)
  }

  const nowTopPx =
    nowMinutes >= START_MINUTES && nowMinutes <= END_MINUTES
      ? ((nowMinutes - START_MINUTES) / SLOT_MINUTES) * SLOT_HEIGHT_PX
      : null

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDraggingTaskId(null)}
    >
      <section className="flex h-full min-w-0 flex-1 flex-col bg-background">
        <header className="flex min-h-[52px] shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/80 px-4 py-2 sm:px-5">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label={t.common.menu}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <CalendarDays className="h-4.5 w-4.5 text-primary" />
            <h1 className="text-[15px] font-semibold tracking-tight text-foreground sm:text-base">
              {t.calendar.title}
            </h1>
            <span className="hidden text-xs font-medium text-muted-foreground sm:inline">
              · {rangeLabel}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-border bg-card p-0.5">
              <button
                type="button"
                onClick={() => stepAnchor(-1)}
                aria-label={t.common.back}
                className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setAnchorDateISO(getTodayISO())}
                className="rounded-md px-2 py-1 text-xs font-medium text-foreground hover:bg-accent"
              >
                {t.common.today}
              </button>
              <button
                type="button"
                onClick={() => stepAnchor(1)}
                aria-label={t.common.next}
                className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('day')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  viewMode === 'day'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {t.calendar.day}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  viewMode === 'week'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {t.calendar.week}
              </button>
            </div>

            <Button
              variant="outline"
              size="sm"
              className="lg:hidden"
              onClick={() => setUnscheduledDrawerOpen(true)}
            >
              <ListTodo className="h-3.5 w-3.5" />
              <span className="hidden xs:inline">{t.nav.tasks}</span>
              <span className="rounded bg-muted px-1 text-[10px] tabular-nums">
                {todayUnscheduled.length}
              </span>
            </Button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className="hidden h-full w-[264px] shrink-0 border-r border-border lg:block">
            <UnscheduledSidebar
              todayUnscheduled={todayUnscheduled}
              backlogUnscheduled={backlogUnscheduled}
              projectMap={projectMap}
              selectedDateISO={anchorDateISO}
              onSelectTask={(id) => setEditingTaskId(id)}
            />
          </div>

          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            {/* Sticky Day Column Headers */}
            <div className="flex shrink-0 border-b border-border bg-card/60">
              <div className="w-16 shrink-0 border-r border-border/60 py-2 text-center text-[10px] font-medium text-muted-foreground">
                {timeFormat === '12h' ? '6A–12A' : '06–24'}
              </div>
              <div
                className={cn(
                  'grid flex-1',
                  viewMode === 'week' ? 'grid-cols-7' : 'grid-cols-1'
                )}
              >
                {visibleDates.map((dateISO) => {
                  const info = formatShortWeekdayAndDay(dateISO, language)
                  const isCurrentDay = dateISO === todayISO
                  const count = tasksByDate.get(dateISO)?.length ?? 0
                  return (
                    <button
                      key={dateISO}
                      type="button"
                      onClick={() => {
                        setAnchorDateISO(dateISO)
                        if (viewMode === 'week') setViewMode('day')
                      }}
                      className={cn(
                        'flex items-center justify-center gap-1.5 border-r border-border/50 px-1 py-2 text-xs transition-colors last:border-r-0 hover:bg-accent/50',
                        isCurrentDay && 'bg-primary/8'
                      )}
                    >
                      <span className="text-muted-foreground">{info.weekday}</span>
                      <span
                        className={cn(
                          'inline-flex h-6 w-6 items-center justify-center rounded-full font-semibold tabular-nums',
                          isCurrentDay
                            ? 'bg-primary text-primary-foreground'
                            : 'text-foreground'
                        )}
                      >
                        {info.day}
                      </span>
                      {count > 0 && viewMode === 'day' && (
                        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          {count}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Scrollable 06:00-24:00 Grid */}
            <div
              ref={scrollContainerRef}
              className="flex-1 overflow-y-auto overflow-x-auto"
            >
              <div
                className={cn(
                  'flex',
                  viewMode === 'week' ? 'min-w-[680px]' : 'min-w-full'
                )}
                style={{ height: `${TOTAL_GRID_HEIGHT_PX}px` }}
              >
                <div className="relative w-16 shrink-0 border-r border-border/60 bg-card/20 select-none">
                  {TIME_SLOTS.map((slot) => (
                    <div
                      key={slot.time}
                      style={{ height: `${SLOT_HEIGHT_PX}px` }}
                      className="relative pr-2 text-right"
                    >
                      {slot.isHourStart && (
                        <span className="relative -top-2 font-mono text-[10px] text-muted-foreground">
                          {formatTimeDisplay(slot.time, timeFormat)}
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                <div
                  className={cn(
                    'grid flex-1',
                    viewMode === 'week' ? 'grid-cols-7' : 'grid-cols-1'
                  )}
                >
                  {visibleDates.map((dateISO) => {
                    const dayTasks = tasksByDate.get(dateISO) ?? []
                    const positioned = layoutDayTasks(dayTasks)
                    const isCurrentDay = dateISO === todayISO

                    return (
                      <div
                        key={dateISO}
                        className={cn(
                          'relative border-r border-border/60 last:border-r-0',
                          isCurrentDay && 'bg-primary/[0.025]'
                        )}
                      >
                        {TIME_SLOTS.map((slot) => (
                          <DroppableTimeSlot
                            key={`${dateISO}-${slot.time}`}
                            dateISO={dateISO}
                            time={slot.time}
                            displayTime={formatTimeDisplay(slot.time, timeFormat)}
                            isHourStart={slot.isHourStart}
                            onSlotClick={handleSlotClick}
                          />
                        ))}

                        {isCurrentDay && nowTopPx !== null && (
                          <div
                            style={{ top: `${nowTopPx}px` }}
                            className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                          >
                            <span className="-ml-1 h-2 w-2 rounded-full bg-rose-500" />
                            <span className="h-[1.5px] flex-1 bg-rose-500" />
                          </div>
                        )}

                        {positioned.map((pos) => (
                          <CalendarTimeBlock
                            key={pos.task.id}
                            positioned={pos}
                            project={
                              pos.task.project_id
                                ? (projectMap.get(pos.task.project_id) ?? null)
                                : null
                            }
                            compact={viewMode === 'week'}
                            onSelect={(id) => setEditingTaskId(id)}
                            onToggleComplete={(id) => toggleTaskComplete(id)}
                            onUnschedule={(id) => updateTask(id, { due_time: null })}
                            onResizeDuration={(id, durationMin) =>
                              updateTask(id, { duration_min: durationMin })
                            }
                          />
                        ))}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        <DragOverlay dropAnimation={null}>
          {draggingTask && (
            <div className="w-56 rounded-lg border border-primary/60 bg-popover px-3 py-2 shadow-2xl">
              <p className="truncate text-xs font-semibold text-foreground">
                {draggingTask.title}
              </p>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                <Clock className="h-3 w-3" />
                {formatDuration(draggingTask.duration_min ?? 30, language)}
              </p>
            </div>
          )}
        </DragOverlay>

        <Sheet open={unscheduledDrawerOpen} onOpenChange={setUnscheduledDrawerOpen}>
          <SheetContent side="right" className="w-[300px] p-0">
            <SheetTitle className="sr-only">{t.calendar.unscheduled}</SheetTitle>
            <SheetDescription className="sr-only">{t.calendar.unscheduledHint}</SheetDescription>
            <UnscheduledSidebar
              todayUnscheduled={todayUnscheduled}
              backlogUnscheduled={backlogUnscheduled}
              projectMap={projectMap}
              selectedDateISO={anchorDateISO}
              onSelectTask={(id) => {
                setUnscheduledDrawerOpen(false)
                setEditingTaskId(id)
              }}
            />
          </SheetContent>
        </Sheet>

        <Sheet
          open={editingTask !== null}
          onOpenChange={(open) => {
            if (!open) setEditingTaskId(null)
          }}
        >
          <SheetContent
            side={isMobile ? 'bottom' : 'right'}
            showHandle={isMobile}
            onSwipeClose={() => setEditingTaskId(null)}
            className={cn(
              'p-0',
              isMobile ? 'h-[88dvh] overflow-hidden' : 'w-full max-w-md'
            )}
          >
            <SheetTitle className="sr-only">{t.nav.tasks}</SheetTitle>
            <SheetDescription className="sr-only">{t.calendar.title}</SheetDescription>
            <div className="min-h-0 flex-1 overflow-hidden">
              <TaskDetailPanel
                key={editingTask?.id}
                task={editingTask}
                onClose={() => setEditingTaskId(null)}
              />
            </div>
          </SheetContent>
        </Sheet>

        <ResponsiveModal
          open={slotModal !== null}
          onOpenChange={(open) => {
            if (!open) setSlotModal(null)
          }}
          title={t.calendar.scheduleTaskTitle}
          description={
            slotModal
              ? `${formatHumanDate(slotModal.dateISO, language)} · ${formatTimeDisplay(slotModal.time, timeFormat)}`
              : ''
          }
          desktopClassName="sm:max-w-sm"
        >
          <form onSubmit={handleCreateSlotTask} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="slot-task-title"
                className="text-xs font-medium text-muted-foreground"
              >
                {t.calendar.taskTitleLabel}
              </label>
              <Input
                id="slot-task-title"
                value={slotTitle}
                onChange={(e) => setSlotTitle(e.target.value)}
                placeholder={t.calendar.taskTitleExample}
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                {t.tasks.duration}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[15, 30, 45, 60, 90, 120].map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => setSlotDuration(min)}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-xs transition-colors',
                      slotDuration === min
                        ? 'border-primary bg-primary/15 font-medium text-primary'
                        : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground'
                    )}
                  >
                    {formatDuration(min, language)}
                  </button>
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setSlotModal(null)}>
                {t.common.cancel}
              </Button>
              <Button type="submit" disabled={!slotTitle.trim()}>
                {t.common.add}
              </Button>
            </DialogFooter>
          </form>
        </ResponsiveModal>
      </section>
    </DndContext>
  )
}
