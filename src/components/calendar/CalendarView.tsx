import { PhonePage } from '../layout/PhonePage'
import { DateGrid, WeekStrip } from '../ui/DateField'
import {
  ListFilter,
  EllipsisVertical,
  CalendarRange,
  Columns3,
  Rows3,
  Grid3x3,
  Check,
} from 'lucide-react'
import { MenuRoot } from '@/components/ui/layer-root'
import * as Popup from '@radix-ui/react-dropdown-menu'
import { useFocusStore } from '@/stores/useFocusStore'
import { CalendarOptions } from './CalendarOptions'
import { previewOccurrences } from '@/lib/calendar-preview'
import { PRIORITY_META } from '@/lib/constants'
import { useDeviceAppearance } from '@/lib/android'
import { useDeviceAgenda } from '@/lib/device-agenda'
import { useFeeds } from '@/lib/calendar-feeds'
import { isTwelveHourClock } from '@/lib/date-utils'
import { configure, useMobile } from '@/stores/mobile'
import { useHabitsStore } from '@/stores/useHabitsStore'
import { calendarShift, scheduled, eventDistance } from '@/lib/organizer'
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
import { CalendarDays, ChevronLeft, ChevronRight, Clock, ListTodo, Menu, Plus } from 'lucide-react'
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
  MOBILE_SLOT_HEIGHT,
  droppedTime,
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
        isOver ? 'bg-primary/20 ring-1 ring-inset ring-primary/60' : 'hover:bg-accent/35'
      )}
    >
      <span className="pointer-events-none absolute right-1.5 top-1 hidden items-center gap-0.5 text-[10px] text-muted-foreground/70 group-hover/slot:inline-flex">
        <Plus className="h-2.5 w-2.5" />
        {displayTime}
      </span>
    </div>
  )
}

// Register one drop target per day on touch screens. The individual slots remain
// accessible buttons but no longer subscribe to 252 independent drag measurements.
function MobileDaySlots({
  dateISO,
  labels,
  onSlotClick,
}: Pick<DroppableTimeSlotProps, 'dateISO' | 'onSlotClick'> & { labels: string[] }) {
  const { isOver, setNodeRef } = useDroppable({ id: 'day|' + dateISO, data: { dateISO } })
  return (
    <div ref={setNodeRef} className={isOver ? 'bg-primary/10' : undefined}>
      {TIME_SLOTS.map((slot, i) => (
        <button
          type="button"
          key={slot.time}
          aria-label={dateISO + ' ' + labels[i]}
          className="calendar-slot"
          style={{ height: MOBILE_SLOT_HEIGHT }}
          onClick={() => onSlotClick(dateISO, slot.time)}
        />
      ))}
    </div>
  )
}

function weekNumber(day: string) {
  const d = new Date(day + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7))
  return Math.ceil(((+d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7)
}
export function CalendarView() {
  const { t, language, locale, m } = useTranslation()
  const prefs = useMobile()
  const secondary = useMemo(
    () =>
      prefs.secondary
        ? new Intl.DateTimeFormat(locale, {
            calendar: prefs.secondary,
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })
        : null,
    [prefs.secondary, locale]
  )
  const external = useFeeds((s) => s.rows)
  const deviceEvents = useDeviceAgenda((s) => s.rows)
  const feeds = useMemo(
    () => (deviceEvents.length ? [...external, { events: deviceEvents }] : external),
    [external, deviceEvents]
  )
  const subscriptions = useMemo(() => {
    const days = new Map<string, string[]>()
    for (const feed of feeds)
      for (const event of feed.events) {
        if (!days.has(event.date)) days.set(event.date, [])
        days.get(event.date)!.push((event.time ? event.time + ' ' : '') + event.title)
      }
    return days
  }, [feeds])
  const habits = useHabitsStore((s) => s.habits)
  const isMobile = useIsMobileViewport()
  const slotHeight = isMobile ? MOBILE_SLOT_HEIGHT : SLOT_HEIGHT_PX
  const [panel, setPanel] = useState('')
  const [range, setRange] = useState(14)
  const [filter, filterBy] = useState('')
  const allTasks = useTaskStore((s) => s.tasks)
  const tasks = useMemo(
    () =>
      allTasks.filter(
        (x) =>
          (!filter || x.project_id === filter) &&
          !prefs.tasks[x.id]?.skip &&
          !prefs.tasks[x.id]?.note &&
          (prefs.showDone || !x.is_completed)
      ),
    [allTasks, prefs, filter]
  )
  const projects = useTaskStore((s) => s.projects)
  const updateTask = useTaskStore((s) => s.updateTask)
  const addTask = useTaskStore((s) => s.addTask)
  const toggleTaskComplete = useTaskStore((s) => s.toggleTaskComplete)
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen)

  const weekStart = useSettingsStore((s) => s.cloud.weekStart)
  const timeFormat = useSettingsStore((s) => s.cloud.timeFormat)

  const slotLabels = useMemo(
    () => TIME_SLOTS.map((slot) => formatTimeDisplay(slot.time, timeFormat)),
    [timeFormat]
  )
  const byDate = useMemo(() => {
    const index = new Map<string, Task[]>()
    for (const task of tasks) {
      if (!task.due_date) continue
      const group = index.get(task.due_date)
      if (group) group.push(task)
      else index.set(task.due_date, [task])
    }
    for (const group of index.values())
      group.sort((a, b) => (a.due_time ?? '').localeCompare(b.due_time ?? ''))
    return index
  }, [tasks])
  const [viewMode, changeMode] = useState<CalendarViewMode>(
    () =>
      useDeviceAppearance.getState().calendarView ??
      (isMobile ? (useUiStore.getState().calendarMode ?? 'agenda') : 'day')
  )
  const [anchorDateISO, changeAnchor] = useState<string>(() =>
    isMobile && !useDeviceAppearance.getState().calendarView
      ? (useUiStore.getState().calendarDate ?? getTodayISO())
      : getTodayISO()
  )
  const setViewMode = (mode: CalendarViewMode) => {
    changeMode(mode)
    if (isMobile) useUiStore.setState({ calendarMode: mode })
  }
  const setAnchorDateISO = (date: string) => {
    changeAnchor(date)
    if (isMobile) useUiStore.setState({ calendarDate: date })
  }
  useEffect(() => {
    useDeviceAppearance.setState({ calendarView: undefined })
    return useDeviceAppearance.subscribe((state) => {
      if (!state.calendarView) return
      changeMode(state.calendarView)
      changeAnchor(getTodayISO())
      useUiStore.setState({ calendarMode: state.calendarView, calendarDate: getTodayISO() })
      useDeviceAppearance.setState({ calendarView: undefined })
    })
  }, [])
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
      nowMinutes >= START_MINUTES + 60 && nowMinutes <= END_MINUTES - 120 ? nowMinutes - 60 : 8 * 60
    const offsetPx = ((targetMinutes - START_MINUTES) / SLOT_MINUTES) * slotHeight
    el.scrollTop = Math.max(0, offsetPx)
  }, [viewMode, slotHeight]) // eslint-disable-line react-hooks/exhaustive-deps

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: isMobile ? { delay: 280, tolerance: 8 } : { distance: 5 },
    })
  )

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>()
    for (const p of projects) map.set(p.id, p)
    return map
  }, [projects])

  const visibleDates = useMemo<string[]>(() => {
    if (viewMode === 'day' || (isMobile && viewMode === 'agenda')) return [anchorDateISO]
    if (viewMode === 'three')
      return [anchorDateISO, ...[1, 2].map((n) => addDaysISO(n, parseISODate(anchorDateISO)!))]
    if (viewMode === 'month') {
      const first = parseISODate(getWeekDatesISO(anchorDateISO.slice(0, 7) + '-01', weekStart)[0])!
      return Array.from({ length: 42 }, (_, i) => addDaysISO(i, first))
    }
    if (viewMode === 'agenda' || viewMode === 'timeline')
      return Array.from({ length: range }, (_, i) => addDaysISO(i, parseISODate(anchorDateISO)!))
    return getWeekDatesISO(anchorDateISO, weekStart)
  }, [viewMode, anchorDateISO, weekStart, range, isMobile])

  const first = viewMode === 'year' ? anchorDateISO.slice(0, 4) + '-01-01' : visibleDates[0]
  const last =
    viewMode === 'year'
      ? anchorDateISO.slice(0, 4) + '-12-31'
      : visibleDates[visibleDates.length - 1]
  const repeats = useMemo(
    () =>
      prefs.calendarRepeats
        ? previewOccurrences(tasks, prefs, first, last)
        : new Map<string, Task[]>(),
    [tasks, prefs, first, last]
  )
  const focusLog = useFocusStore((s) => s.focus_sessions)
  const clock = useMemo(
    () =>
      prefs.calendarZone
        ? new Intl.DateTimeFormat(locale, {
            timeZone: prefs.calendarZone,
            hour: '2-digit',
            minute: '2-digit',
            hour12: isTwelveHourClock(timeFormat),
          })
        : null,
    [locale, prefs.calendarZone, timeFormat]
  )
  const extra = (date: string) => {
    const focus = prefs.calendarFocus
      ? focusLog.filter(
          (s) =>
            s.mode === 'focus' &&
            s.date === date &&
            (!filter || tasks.some((x) => x.id === s.task_id))
        )
      : []
    const projected = repeats.get(date) ?? []
    const source = byDate.get(date) ?? []
    const checks = prefs.calendarChecks
      ? source.flatMap((x) => x.subtasks.map((sub) => ({ x, sub })))
      : []
    if (!focus.length && !projected.length && !checks.length) return null
    return (
      <div className="space-y-1 text-xs">
        {projected.map((task) => (
          <button
            key={task.id}
            onClick={() => setEditingTaskId(task.id)}
            className="block w-full truncate rounded border border-dashed border-primary/50 px-1 text-left text-primary"
          >
            ↻ {task.due_time} {task.title}
          </button>
        ))}
        {checks.map(({ x, sub }) => (
          <label key={x.id + sub.id} className="flex gap-1">
            <input
              type="checkbox"
              checked={sub.is_completed}
              onChange={() => useTaskStore.getState().toggleSubtask(x.id, sub.id)}
            />
            <span className="truncate">{sub.title}</span>
          </label>
        ))}
        {focus.map((s) => (
          <p className="truncate text-amber-600" key={s.id}>
            {s.duration_min} {t.common.minutesShort} · {s.task_title ?? t.pomodoro.freeFocus}
          </p>
        ))}
      </div>
    )
  }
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

  const allDay = useMemo(
    () => visibleDates.flatMap((date) => byDate.get(date)?.filter((task) => !task.due_time) ?? []),
    [visibleDates, byDate]
  )
  const draggingTask = useMemo(
    () => (draggingTaskId ? (tasks.find((item) => item.id === draggingTaskId) ?? null) : null),
    [tasks, draggingTaskId]
  )

  const editingTask = useMemo(
    () => (editingTaskId ? (allTasks.find((item) => item.id === editingTaskId) ?? null) : null),
    [allTasks, editingTaskId]
  )

  const stepAnchor = (direction: -1 | 1) => {
    const base = parseISODate(anchorDateISO) ?? new Date()
    if (viewMode === 'month' || viewMode === 'year') {
      setAnchorDateISO(calendarShift(anchorDateISO, direction * (viewMode === 'month' ? 1 : 12)))
      return
    }
    const delta = direction * visibleDates.length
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
    if (!activeData?.taskId || !overData?.dateISO) return
    const rect = active.rect.current.translated
    const targetTime =
      overData.time ?? (isMobile && rect ? droppedTime(rect.top, over.rect.top) : null)
    if (!targetTime) return

    const task = tasks.find((item) => item.id === activeData.taskId)
    if (!task) return

    updateTask(task.id, {
      due_date: overData.dateISO,
      due_time: targetTime,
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
      ? ((nowMinutes - START_MINUTES) / SLOT_MINUTES) * slotHeight
      : null

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDraggingTaskId(null)}
    >
      <section className="flex h-full min-w-0 flex-1 flex-col bg-background">
        {isMobile ? (
          <>
            <header className="phone-head">
              <h1>
                <button className="capitalize" onClick={() => setPanel('date')}>
                  {viewMode === 'year'
                    ? anchorDateISO.slice(0, 4)
                    : parseISODate(anchorDateISO)!.toLocaleDateString(locale, { month: 'long' })}
                </button>
              </h1>
              <button aria-label={m('filters')} onClick={() => setPanel('filters')}>
                <ListFilter />
              </button>
              <MenuRoot>
                <Popup.Trigger aria-label={t.calendar.title}>
                  <CalendarDays />
                </Popup.Trigger>
                <Popup.Portal>
                  <Popup.Content align="end" className="phone-popup tmsg-pop-anim">
                    {(
                      [
                        ['agenda', t.tasks.listView, ListTodo],
                        ['year', m('year'), Grid3x3],
                        ['month', m('month'), CalendarDays],
                        ['week', t.calendar.week, CalendarRange],
                        ['three', '3 ' + m('days'), Columns3],
                        ['day', t.calendar.day, Rows3],
                      ] as const
                    ).map(([key, label, Icon]) => (
                      <Popup.Item
                        key={key}
                        aria-pressed={viewMode === key}
                        onSelect={() => setViewMode(key)}
                      >
                        <Icon size={17} />
                        {label}
                        {viewMode === key && <Check className="ml-auto" size={17} />}
                      </Popup.Item>
                    ))}
                  </Popup.Content>
                </Popup.Portal>
              </MenuRoot>
              <MenuRoot>
                <Popup.Trigger aria-label={t.nav.more}>
                  <EllipsisVertical />
                </Popup.Trigger>
                <Popup.Portal>
                  <Popup.Content align="end" className="phone-popup tmsg-pop-anim">
                    <Popup.Item onSelect={() => setAnchorDateISO(todayISO)}>
                      {t.common.today}
                    </Popup.Item>
                    <Popup.Item onSelect={() => stepAnchor(-1)}>← {rangeLabel}</Popup.Item>
                    <Popup.Item onSelect={() => stepAnchor(1)}>→ {rangeLabel}</Popup.Item>
                    <Popup.Item onSelect={() => setViewMode('timeline')}>
                      {m('timeline')}
                    </Popup.Item>
                    <Popup.Item onSelect={() => setUnscheduledDrawerOpen(true)}>
                      {t.nav.tasks}
                    </Popup.Item>
                  </Popup.Content>
                </Popup.Portal>
              </MenuRoot>
            </header>
            <ResponsiveModal
              open={!!panel}
              title={panel === 'date' ? m('date') : m('filters')}
              onOpenChange={(v) => {
                if (!v) setPanel('')
              }}
            >
              {panel === 'date' ? (
                <DateGrid
                  value={anchorDateISO}
                  change={(value) => {
                    setAnchorDateISO(value)
                    setPanel('')
                  }}
                />
              ) : (
                <div className="prefs flex flex-wrap items-center gap-2 border-b border-border px-3 py-1">
                  <CalendarOptions tasks={tasks} first={first} last={last} />
                  {clock && <span className="text-xs">{prefs.calendarZone}</span>}
                  <button
                    className="pill"
                    aria-pressed={prefs.showDone}
                    onClick={() => configure({ showDone: !prefs.showDone })}
                  >
                    {t.nav.completed}
                  </button>
                  <button
                    className="pill"
                    aria-pressed={prefs.showHabits}
                    onClick={() => configure({ showHabits: !prefs.showHabits })}
                  >
                    {t.nav.habits}
                  </button>
                  {viewMode === 'timeline' && (
                    <select
                      aria-label={m('days')}
                      value={range}
                      onChange={(e) => setRange(+e.target.value)}
                    >
                      {[7, 14, 30, 60, 90].map((x) => (
                        <option key={x} value={x}>
                          {x} {t.common.daysShort}
                        </option>
                      ))}
                    </select>
                  )}
                  {projects.length > 0 && (
                    <select
                      className="max-w-32"
                      value={filter}
                      aria-label={t.tasks.project}
                      onChange={(e) => filterBy(e.target.value)}
                    >
                      <option value="">{t.common.all}</option>
                      {projects.map((pr) => (
                        <option key={pr.id} value={pr.id}>
                          {pr.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {secondary && (
                    <span className="text-xs text-muted-foreground">
                      {secondary.format(parseISODate(anchorDateISO)!)}
                    </span>
                  )}
                  {prefs.weekNo && (
                    <span>
                      {m('weekNo')} {weekNumber(anchorDateISO)}
                    </span>
                  )}
                </div>
              )}
            </ResponsiveModal>
            {['day', 'agenda', 'three', 'week'].includes(viewMode) && (
              <div className={viewMode === 'week' ? 'pl-[52px] shrink-0' : 'shrink-0'}>
                <WeekStrip value={anchorDateISO} change={setAnchorDateISO} />
              </div>
            )}
            {viewMode === 'month' && (
              <div className="grid shrink-0 grid-cols-7 pb-2 text-center text-xs text-muted-foreground">
                {visibleDates.slice(0, 7).map((date) => (
                  <span key={date}>
                    {parseISODate(date)!.toLocaleDateString(locale, { weekday: 'short' })}
                  </span>
                ))}
              </div>
            )}
            <button
              className="phone-fab"
              aria-label={t.nav.newTask}
              onClick={() => useUiStore.getState().setMobileQuickAddOpen(true, anchorDateISO)}
            >
              <Plus />
            </button>
          </>
        ) : (
          <>
            {' '}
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

                <select
                  className="max-w-28 rounded-lg border border-border bg-card p-2 text-xs"
                  aria-label={t.calendar.title}
                  value={viewMode}
                  onChange={(e) => setViewMode(e.target.value as CalendarViewMode)}
                >
                  {Object.entries({
                    day: t.calendar.day,
                    three: '3 ' + m('days'),
                    week: t.calendar.week,
                    month: m('month'),
                    year: m('year'),
                    agenda: m('agenda'),
                    timeline: m('timeline'),
                  }).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>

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
            <div className="prefs flex flex-wrap items-center gap-2 border-b border-border px-3 py-1">
              <input
                className="!px-1 !py-1"
                aria-label={m('date')}
                type={viewMode === 'month' ? 'month' : 'date'}
                value={viewMode === 'month' ? anchorDateISO.slice(0, 7) : anchorDateISO}
                onChange={(e) => {
                  if (e.target.value)
                    setAnchorDateISO(e.target.value + (viewMode === 'month' ? '-01' : ''))
                }}
              />
              <CalendarOptions tasks={tasks} first={first} last={last} />
              {clock && <span className="text-xs">{prefs.calendarZone}</span>}
              <button
                className="pill"
                aria-pressed={prefs.showDone}
                onClick={() => configure({ showDone: !prefs.showDone })}
              >
                {t.nav.completed}
              </button>
              <button
                className="pill"
                aria-pressed={prefs.showHabits}
                onClick={() => configure({ showHabits: !prefs.showHabits })}
              >
                {t.nav.habits}
              </button>
              {(viewMode === 'agenda' || viewMode === 'timeline') && (
                <select
                  aria-label={m('days')}
                  value={range}
                  onChange={(e) => setRange(+e.target.value)}
                >
                  {[7, 14, 30, 60, 90].map((x) => (
                    <option key={x} value={x}>
                      {x} {t.common.daysShort}
                    </option>
                  ))}
                </select>
              )}
              {projects.length > 0 && (
                <select
                  className="max-w-32"
                  value={filter}
                  aria-label={t.tasks.project}
                  onChange={(e) => filterBy(e.target.value)}
                >
                  <option value="">{t.common.all}</option>
                  {projects.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.name}
                    </option>
                  ))}
                </select>
              )}
              {secondary && (
                <span className="text-xs text-muted-foreground">
                  {secondary.format(parseISODate(anchorDateISO)!)}
                </span>
              )}
              {prefs.weekNo && (
                <span>
                  {m('weekNo')} {weekNumber(anchorDateISO)}
                </span>
              )}
            </div>
            {viewMode === 'day' && (
              <div className="grid grid-cols-7 gap-1 border-b border-border px-2 py-1">
                {getWeekDatesISO(anchorDateISO, weekStart).map((date) => (
                  <button
                    className="pill !px-1 !py-1"
                    aria-pressed={date === anchorDateISO}
                    key={date}
                    onClick={() => setAnchorDateISO(date)}
                  >
                    <span className="flex flex-col text-center text-xs">
                      <small>
                        {parseISODate(date)!.toLocaleDateString(locale, { weekday: 'short' })}
                      </small>
                      {date.slice(-2)}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {viewMode === 'day' &&
              !subscriptions.size &&
              !tasks.some((t) => t.due_date === anchorDateISO) && (
                <button
                  className="py-1 text-xs text-primary"
                  onClick={() => useSettingsStore.getState().openSettings('data')}
                >
                  + {m('feeds')}
                </button>
              )}
          </>
        )}
        {viewMode === 'year' ? (
          <div className="grid grid-cols-3 gap-2 overflow-auto p-4 sm:grid-cols-4">
            {Array.from({ length: 12 }, (_, i) => {
              const date = anchorDateISO.slice(0, 4) + '-' + String(i + 1).padStart(2, '0') + '-01'
              return (
                <button
                  key={date}
                  className="card-stack"
                  onClick={() => {
                    setAnchorDateISO(date)
                    setViewMode('month')
                  }}
                >
                  {parseISODate(date)!.toLocaleDateString(locale, { month: 'long' })}
                  <p className="text-xl text-primary">
                    {tasks.filter((x) => x.due_date?.startsWith(date.slice(0, 7))).length}
                  </p>
                </button>
              )
            })}
          </div>
        ) : viewMode === 'month' || viewMode === 'agenda' || viewMode === 'timeline' ? (
          <div
            className={cn(
              'calendar-surface min-h-0 flex-1 overflow-auto',
              viewMode === 'month' ? 'grid grid-cols-7 auto-rows-fr' : 'p-4'
            )}
          >
            {visibleDates.map((date) => {
              const month = viewMode === 'month'
              const rows = byDate.get(date) ?? []
              const routine = prefs.showHabits
                ? habits.filter(
                    (x) =>
                      !prefs.habits[x.id]?.archived && scheduled(prefs.habits[x.id]?.days, date)
                  )
                : []
              const other = extra(date)
              if (
                isMobile &&
                viewMode === 'agenda' &&
                !other &&
                !rows.length &&
                !routine.length &&
                !subscriptions.has(date) &&
                !prefs.events.some((x) => x.show && eventDistance(x, date).days === 0)
              )
                return (
                  <div className="day-off" key={date}>
                    <div>
                      <CalendarDays />
                    </div>
                    <strong>{m('freeDay')}</strong>
                    <span>{m('dayHint')}</span>
                  </div>
                )
              if (
                !month &&
                !other &&
                !rows.length &&
                !subscriptions.has(date) &&
                !routine.length &&
                !prefs.events.some((x) => eventDistance(x, date).days === 0) &&
                date !== anchorDateISO
              )
                return null
              return (
                <div
                  key={date}
                  className={cn(
                    'min-w-0 border-border text-xs',
                    month ? 'min-h-24 overflow-y-auto border-r border-b p-1' : 'mb-3',
                    (!isMobile || month) && date === todayISO && 'bg-primary/10',
                    month && date.slice(0, 7) !== anchorDateISO.slice(0, 7) && 'opacity-50',
                    viewMode === 'timeline' && 'border-l-2 border-primary/40 pl-3'
                  )}
                >
                  <button
                    aria-label={
                      month && isMobile
                        ? parseISODate(date)!.toLocaleDateString(locale, { dateStyle: 'full' })
                        : undefined
                    }
                    className={
                      isMobile && viewMode === 'agenda'
                        ? 'hidden'
                        : month && isMobile
                          ? 'block w-full min-h-11 text-center font-medium'
                          : 'block w-full py-1 text-left font-medium'
                    }
                    onClick={() => {
                      setAnchorDateISO(date)
                      setViewMode('day')
                    }}
                  >
                    {parseISODate(date)!.toLocaleDateString(locale, {
                      weekday: isMobile && month ? undefined : 'short',
                      day: 'numeric',
                      month: month ? undefined : 'short',
                    })}
                  </button>
                  {secondary && (
                    <p className="truncate text-[10px] text-muted-foreground">
                      {secondary.format(parseISODate(date)!)}
                    </p>
                  )}
                  {rows.map((x) => {
                    const color =
                      prefs.calendarColors === 'priority'
                        ? PRIORITY_META[x.priority].dotColor
                        : prefs.calendarColors === 'project'
                          ? projectMap.get(x.project_id ?? '')?.color
                          : undefined
                    return (
                      <button
                        key={x.id}
                        style={{ borderInlineStartColor: color ?? 'var(--primary)' }}
                        className={cn(
                          'mb-1 block w-full rounded border-s-2 bg-primary/10 px-1 py-1 text-left',
                          x.is_completed && 'line-through',
                          !prefs.calendarDetails && 'truncate'
                        )}
                        onClick={() => setEditingTaskId(x.id)}
                      >
                        {x.due_time && formatTimeDisplay(x.due_time, timeFormat)}{' '}
                        {clock &&
                          x.due_time &&
                          ' / ' + clock.format(new Date(date + 'T' + x.due_time))}{' '}
                        {x.title}
                        {!month && x.duration_min
                          ? ' · ' + x.duration_min + ' ' + t.common.minutesShort
                          : ''}
                        {prefs.calendarDetails && (
                          <span className="block break-words text-muted-foreground">
                            {[
                              projectMap.get(x.project_id ?? '')?.name,
                              x.description_md,
                              ...x.tags.map((tag) => '#' + tag),
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        )}
                      </button>
                    )
                  })}
                  {other}
                  {subscriptions.get(date)?.map((title, i) => (
                    <p
                      key={i}
                      title={title}
                      className={cn(
                        'rounded bg-teal-500/15 p-1 text-teal-500',
                        !prefs.calendarDetails && 'truncate'
                      )}
                    >
                      {title}
                    </p>
                  ))}
                  {routine.map((x) => (
                    <button
                      className="block w-full truncate py-1 text-left text-teal-500"
                      key={x.id}
                      onClick={() => useHabitsStore.getState().toggleHabitDate(x.id, date)}
                    >
                      {(x.logs[date] ?? 0) >= x.daily_goal ? '✓' : '○'} {x.name}
                    </button>
                  ))}
                  {prefs.events
                    .filter((x) => eventDistance(x, date).days === 0)
                    .map((x) => (
                      <p className="truncate text-amber-500" key={x.id}>
                        {x.title}
                      </p>
                    ))}
                </div>
              )
            })}
          </div>
        ) : (
          <>
            {isMobile && allDay.length > 0 && (
              <div className="flex shrink-0 gap-2 overflow-x-auto px-3 py-1">
                {allDay.map((task) => (
                  <button
                    className="pill min-h-11 shrink-0"
                    key={task.id}
                    onClick={() => setEditingTaskId(task.id)}
                  >
                    {visibleDates.length > 1 && <strong>{Number(task.due_date!.slice(-2))}</strong>}
                    {task.title}
                  </button>
                ))}
              </div>
            )}
            <div className="max-h-28 overflow-auto px-3">
              {visibleDates.map((date) => {
                const detail = extra(date)
                return (
                  detail && (
                    <div key={date} className="pb-1 text-xs">
                      {date}
                      {detail}
                    </div>
                  )
                )
              })}
            </div>
            {visibleDates.some((date) =>
              prefs.events.some((e) => eventDistance(e, date).days === 0)
            ) && (
              <div className="flex gap-1 overflow-auto px-3">
                {visibleDates.flatMap((date) =>
                  prefs.events
                    .filter((e) => eventDistance(e, date).days === 0)
                    .map((e) => (
                      <button
                        key={e.id + date}
                        className="pill shrink-0"
                        onClick={() => useUiStore.getState().setActiveSection('countdown')}
                      >
                        {e.title} · {date}
                      </button>
                    ))
                )}
              </div>
            )}
            {feeds.length > 0 && (
              <div className="flex max-h-28 flex-col overflow-auto px-3 text-xs">
                {visibleDates.flatMap((date) =>
                  (subscriptions.get(date) ?? []).map((title, i) => (
                    <p key={date + i} className="py-1 text-teal-500">
                      {formatHumanDate(date, language)} · {title}
                    </p>
                  ))
                )}
              </div>
            )}
            {prefs.showHabits && (
              <div className="flex gap-2 overflow-x-auto px-3">
                {habits
                  .filter(
                    (h) =>
                      !prefs.habits[h.id]?.archived &&
                      scheduled(prefs.habits[h.id]?.days, anchorDateISO)
                  )
                  .map((h) => (
                    <button
                      className="pill my-1 shrink-0"
                      key={h.id}
                      onClick={() => useHabitsStore.getState().toggleHabitDate(h.id, anchorDateISO)}
                    >
                      {(h.logs[anchorDateISO] ?? 0) >= h.daily_goal ? '✓' : '○'} {h.name}
                    </button>
                  ))}
              </div>
            )}
            <div className="flex min-h-0 flex-1 overflow-hidden">
              {!isMobile && (
                <div className="hidden h-full w-[264px] shrink-0 border-r border-border lg:block">
                  <UnscheduledSidebar
                    todayUnscheduled={todayUnscheduled}
                    backlogUnscheduled={backlogUnscheduled}
                    projectMap={projectMap}
                    selectedDateISO={anchorDateISO}
                    onSelectTask={(id) => setEditingTaskId(id)}
                  />
                </div>
              )}

              <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                {/* The phone week strip already labels the time grid. */}
                {(!isMobile || viewMode === 'three') && (
                  <div className="flex shrink-0 border-b border-border bg-card/60">
                    <div className="w-16 shrink-0 border-r border-border/60 py-2 text-center text-[10px] font-medium text-muted-foreground">
                      {isTwelveHourClock(timeFormat) ? '6A–12A' : '06–24'}
                    </div>
                    <div
                      className={cn(
                        'grid flex-1',
                        viewMode === 'week'
                          ? 'grid-cols-7'
                          : viewMode === 'three'
                            ? 'grid-cols-3'
                            : 'grid-cols-1'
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
                )}

                {/* Scrollable 06:00-24:00 Grid */}
                <div ref={scrollContainerRef} className="flex-1 overflow-y-auto overflow-x-auto">
                  <div
                    className={cn(
                      'flex',
                      !isMobile && viewMode === 'week' ? 'min-w-[680px]' : 'min-w-full',
                      isMobile && 'mobile-time-grid',
                      isMobile && viewMode === 'week' && 'mobile-week-grid'
                    )}
                    style={{ height: TIME_SLOTS.length * slotHeight }}
                  >
                    <div
                      className={cn(
                        'relative shrink-0 border-r border-border/60 bg-card/20 select-none',
                        isMobile && viewMode === 'week' ? 'w-[52px]' : 'w-16'
                      )}
                    >
                      {TIME_SLOTS.map((slot) => (
                        <div
                          key={slot.time}
                          style={{ height: slotHeight }}
                          className={cn('relative text-right', isMobile ? 'pr-1' : 'pr-2')}
                        >
                          {slot.isHourStart && (
                            <span
                              className={cn(
                                'relative font-mono text-[10px] text-muted-foreground',
                                !isMobile && '-top-2'
                              )}
                            >
                              {slotLabels[slot.index]}
                              {clock && (
                                <small className="block text-primary">
                                  {clock.format(new Date(anchorDateISO + 'T' + slot.time))}
                                </small>
                              )}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>

                    <div
                      className={cn(
                        'grid flex-1',
                        viewMode === 'week'
                          ? 'grid-cols-7'
                          : viewMode === 'three'
                            ? 'grid-cols-3'
                            : 'grid-cols-1'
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
                            {isMobile ? (
                              <MobileDaySlots
                                labels={slotLabels}
                                dateISO={dateISO}
                                onSlotClick={handleSlotClick}
                              />
                            ) : (
                              TIME_SLOTS.map((slot) => (
                                <DroppableTimeSlot
                                  key={`${dateISO}-${slot.time}`}
                                  dateISO={dateISO}
                                  time={slot.time}
                                  displayTime={slotLabels[slot.index]}
                                  isHourStart={slot.isHourStart}
                                  onSlotClick={handleSlotClick}
                                />
                              ))
                            )}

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
                                slotHeight={slotHeight}
                                compact={viewMode !== 'day'}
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
          </>
        )}
        <DragOverlay dropAnimation={null}>
          {draggingTask && (
            <div className="w-56 rounded-lg border border-primary/60 bg-popover px-3 py-2 shadow-2xl">
              <p className="truncate text-xs font-semibold text-foreground">{draggingTask.title}</p>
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

        {isMobile && (
          <PhonePage sheet={!prefs.page} open={!!editingTask} close={() => setEditingTaskId(null)}>
            <TaskDetailPanel
              key={editingTask?.id}
              task={editingTask}
              onClose={() => setEditingTaskId(null)}
            />
          </PhonePage>
        )}
        <Sheet
          open={!isMobile && editingTask !== null}
          onOpenChange={(open) => {
            if (!open) setEditingTaskId(null)
          }}
        >
          <SheetContent
            side={isMobile ? 'bottom' : 'right'}
            showHandle={isMobile}
            onSwipeClose={() => setEditingTaskId(null)}
            className={cn('p-0', isMobile ? 'h-[88dvh] overflow-hidden' : 'w-full max-w-md')}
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
              <span className="text-xs font-medium text-muted-foreground">{t.tasks.duration}</span>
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
