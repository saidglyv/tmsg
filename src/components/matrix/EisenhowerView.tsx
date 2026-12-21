import { useBackLayer } from '@/lib/layers'
import { PhonePage } from '../layout/PhonePage'
import { EllipsisVertical } from 'lucide-react'
import { Dictate, ShareText } from '@/components/ui/DeviceActions'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { Fragment, useMemo, useState } from 'react'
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
import { useMobile, configure } from '@/stores/mobile'
import { useTranslation } from '@/i18n/useTranslation'
import { formatDuration, formatHumanDate, isOverdue } from '@/lib/date-utils'
import { useShouldReduceMotion } from '@/lib/use-reduced-motion'
import { cn } from '@/lib/utils'
import { useContextMenuStore } from '@/stores/useContextMenuStore'
import { useTodayISO } from '@/hooks/useTodayISO'
import { moveToQuadrant, quadrantFor, type Quadrant } from '@/lib/eisenhower'
import type { Project, Task } from '@/types'

interface MatrixCardProps {
  task: Task
  current: Quadrant
  project: Project | null
  quadrants: ReadonlyArray<{ quadrant: Quadrant; label: string; dotColor: string }>
  onSelect: () => void
  onToggleComplete: () => void
  onMove: (quadrant: Quadrant) => void
}

function MatrixCard({
  task,
  current,
  project,
  quadrants,
  onSelect,
  onToggleComplete,
  onMove,
}: MatrixCardProps) {
  const { t, language } = useTranslation()
  const openTaskMenu = useContextMenuStore((s) => s.openTaskMenu)
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `matrix-task:${task.id}`,
    data: { taskId: task.id },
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
      <GripVertical className="mt-0.5 h-3.5 w-3.5 touch-none shrink-0 text-muted-foreground/40 group-hover:text-muted-foreground" />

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
        <p className="text-xs font-medium leading-snug break-words text-foreground">{task.title}</p>

        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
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
            .filter((q) => q.quadrant !== current)
            .map((q) => (
              <DropdownMenuItem
                key={q.quadrant}
                onClick={(e) => {
                  e.stopPropagation()
                  onMove(q.quadrant)
                }}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: q.dotColor }} />
                <span>{q.label}</span>
              </DropdownMenuItem>
            ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

interface QuadrantBoxProps {
  quadrant: Quadrant
  title: string
  subtitle: string
  accentColor: string
  badgeLabel: string
  tasks: Task[]
  projectMap: Map<string, Project>
  quadrantsMeta: ReadonlyArray<{ quadrant: Quadrant; label: string; dotColor: string }>
  onSelectTask: (id: string) => void
  onToggleComplete: (id: string) => void
  onMove: (taskId: string, quadrant: Quadrant) => void
  expanded: boolean
  expand: () => void
  onQuickAdd: (quadrant: Quadrant, title: string) => void
}

function QuadrantBox({
  quadrant,
  title,
  subtitle,
  accentColor,
  badgeLabel,
  tasks,
  projectMap,
  quadrantsMeta,
  onSelectTask,
  onToggleComplete,
  onMove,
  expanded,
  expand,
  onQuickAdd,
}: QuadrantBoxProps) {
  const { t, m } = useTranslation()
  const [group, groupBy] = useState('none')
  const [selecting, selectMode] = useState(false)
  const [ids, pick] = useState<string[]>([])
  const [detailed, detail] = useState(false)
  const [sort, setSort] = useState('order')
  const [desc, reverse] = useState(false)
  const fields = {
    project: t.tasks.project,
    due: t.tasks.dueDate,
    tag: m('tag'),
    priority: t.tasks.changePriority,
    created: m('added'),
    updated: m('changed'),
    name: m('label'),
  }
  const value = (task: Task, k: string) =>
    ({
      project: projectMap.get(task.project_id ?? '')?.name ?? t.nav.inbox,
      due: task.due_date ?? t.calendar.unscheduled,
      tag: task.tags[0] ?? t.common.none,
      priority: 'P' + (4 - task.priority),
      created: task.created_at,
      updated: task.updated_at,
      name: task.title,
    })[k] ?? ''
  const key = (task: Task) =>
    group === 'created' || group === 'updated'
      ? value(task, group).slice(0, 10)
      : value(task, group)
  const ordered = expanded
    ? [...tasks].sort(
        (a, b) =>
          (key(a).localeCompare(key(b)) || value(a, sort).localeCompare(value(b, sort))) *
          (desc ? -1 : 1)
      )
    : tasks
  const selected = ordered.filter((x) => ids.includes(x.id))
  const toggle = (id: string) => pick(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])
  const { isOver, setNodeRef } = useDroppable({
    id: `quadrant:${quadrant}`,
    data: { quadrant },
  })
  const [draft, setDraft] = useState('')

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault()
    if (!draft.trim()) return
    onQuickAdd(quadrant, draft.trim())
    setDraft('')
  }

  return (
    <div
      ref={setNodeRef}
      style={{
        borderTopColor: accentColor,
      }}
      className={cn(
        expanded ? 'expanded-box' : 'matrix-box',
        'flex min-w-0 min-h-[260px] flex-col rounded-2xl border border-t-[3px] bg-card/55 p-2 md:p-3.5 shadow-xs transition-colors',
        isOver ? 'border-primary bg-primary/8' : 'border-border'
      )}
    >
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
              style={{ backgroundColor: accentColor }}
            >
              {badgeLabel}
            </span>
            <h2
              className="text-sm font-semibold text-foreground"
              style={{ '--quad': accentColor } as React.CSSProperties}
            >
              <button className="text-left" onClick={expand}>
                {title}
              </button>
            </h2>
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{subtitle}</p>
        </div>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
          {tasks.length}
        </span>
      </div>

      {expanded && tasks.length > 0 && (
        <div className="prefs mb-2">
          <div className="flex flex-wrap gap-1">
            <button className="pill" aria-pressed={detailed} onClick={() => detail(!detailed)}>
              {m('details')}
            </button>
            <button
              className="pill"
              aria-pressed={selecting}
              onClick={() => {
                selectMode(!selecting)
                pick([])
              }}
            >
              {t.tasks.selectTask}
              {selecting ? ' · ' + selected.length : ''}
            </button>
            {selecting && (
              <button
                className="pill"
                onClick={() => pick(selected.length === tasks.length ? [] : tasks.map((x) => x.id))}
              >
                {t.common.all}
              </button>
            )}
            {!!selected.length && selecting && (
              <button
                className="pill"
                onClick={() => {
                  useTaskStore.getState().bulkCompleteTasks(selected.map((x) => x.id))
                  pick([])
                  selectMode(false)
                }}
              >
                {t.tasks.markComplete}
              </button>
            )}
            {(!selecting || selected.length > 0) && (
              <ShareText
                text={[title, ...(selecting ? selected : ordered).map((x) => '• ' + x.title)].join(
                  '\n'
                )}
              />
            )}
          </div>
          <div className="pref-row">
            {[sort, group].map((v, i) => (
              <label className="min-w-0 flex-1" key={i}>
                {m(i ? 'group' : 'sort')}
                <select
                  className="block w-full"
                  value={v}
                  onChange={(e) => (i ? groupBy : setSort)(e.target.value)}
                >
                  <option value={i ? 'none' : 'order'}>{t.common.none}</option>
                  {Object.entries(fields).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <button
              className="pill"
              aria-label={m('sort') + (desc ? ' ↓' : ' ↑')}
              onClick={() => reverse(!desc)}
            >
              {desc ? '↓' : '↑'}
            </button>
          </div>
        </div>
      )}
      <form onSubmit={handleAdd} className="mb-2.5 flex items-center gap-1.5">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t.common.add + '…'}
          aria-label={t.matrix.addPlaceholder}
          className="h-8 min-w-0 flex-1 rounded-lg border border-border/80 bg-background/60 px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:outline-none"
        />
        <Dictate compact onText={(text) => setDraft((current) => (current + ' ' + text).trim())} />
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

      <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {tasks.length === 0 ? (
          <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-border/70 text-xs text-muted-foreground">
            {t.matrix.emptyQuadrant}
          </div>
        ) : (
          ordered.map((task, index) => (
            <Fragment key={task.id}>
              {expanded &&
                group !== 'none' &&
                (!index || key(ordered[index - 1]) !== key(task)) && (
                  <h3 className="mt-2 text-xs font-semibold text-primary">{key(task)}</h3>
                )}
              <div className="flex items-center gap-2">
                {expanded && selecting && (
                  <input
                    type="checkbox"
                    aria-label={task.title}
                    checked={ids.includes(task.id)}
                    onChange={() => toggle(task.id)}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <MatrixCard
                    key={task.id}
                    task={task}
                    current={quadrant}
                    project={task.project_id ? (projectMap.get(task.project_id) ?? null) : null}
                    quadrants={quadrantsMeta}
                    onSelect={() =>
                      expanded && selecting ? toggle(task.id) : onSelectTask(task.id)
                    }
                    onToggleComplete={() =>
                      expanded && selecting ? toggle(task.id) : onToggleComplete(task.id)
                    }
                    onMove={(p) => onMove(task.id, p)}
                  />
                  {expanded && detailed && (
                    <p className="line-clamp-3 px-2 py-1 text-xs text-muted-foreground">
                      {[task.due_time, ...task.tags.map((tag) => '#' + tag), task.description_md]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>
              </div>
            </Fragment>
          ))
        )}
      </div>
    </div>
  )
}

export function EisenhowerView() {
  const { t, m } = useTranslation()
  const [more, setMore] = useState(false)
  const [guide, showGuide] = useState(false)
  const prefs = useMobile()
  const isMobile = useIsMobileViewport()
  const reduceMotion = useShouldReduceMotion()
  const tasks = useTaskStore((s) => s.tasks)
  const projects = useTaskStore((s) => s.projects)
  const updateTask = useTaskStore((s) => s.updateTask)
  const addTask = useTaskStore((s) => s.addTask)
  const toggleTaskComplete = useTaskStore((s) => s.toggleTaskComplete)
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen)

  const [expanded, expand] = useState<Quadrant | null>(null)
  useBackLayer(isMobile && more,()=>setMore(false))
  useBackLayer(isMobile && !!expanded,()=>expand(null))
  const [includeCompleted, include] = useState(false)
  const [sort, sortBy] = useState('order')
  const [projectFilter, setProjectFilter] = useState<string>('__all__')
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [inspectingTaskId, setInspectingTaskId] = useState<string | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: isMobile ? {delay:280,tolerance:8} : {distance:6},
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
        if (
          (!includeCompleted && task.is_completed) ||
          prefs.tasks[task.id]?.skip ||
          prefs.tasks[task.id]?.note
        )
          return false
        if (projectFilter === '__all__') return true
        if (projectFilter === '__inbox__') return task.project_id === null
        return task.project_id === projectFilter
      })
      .sort((a, b) =>
        sort === 'due'
          ? (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999')
          : sort === 'priority'
            ? b.priority - a.priority
            : sort === 'name'
              ? a.title.localeCompare(b.title)
              : a.order - b.order
      )
  }, [tasks, projectFilter, prefs, includeCompleted, sort])

  const today = useTodayISO()
  const byQuadrant = useMemo(() => {
    const groups: Record<Quadrant, Task[]> = { q1: [], q2: [], q3: [], q4: [] }
    for (const task of filteredTasks) groups[quadrantFor(task, today, prefs)].push(task)
    return groups
  }, [filteredTasks, today, prefs])

  const quadrantsMeta = [
    { quadrant: 'q1', badge: 'I', dotColor: '#f43f5e' },
    { quadrant: 'q2', badge: 'II', dotColor: '#f59e0b' },
    { quadrant: 'q3', badge: 'III', dotColor: '#3b82f6' },
    { quadrant: 'q4', badge: 'IV', dotColor: isMobile ? '#00c7a0' : '#64748b' },
  ] as const
  const options = quadrantsMeta.map((q) => ({
    ...q,
    label: q.badge + ' • ' + t.matrix[`${q.quadrant}Title`],
  }))

  function move(id: string, target: Quadrant) {
    const task = tasks.find((item) => item.id === id)
    if (task && quadrantFor(task, today, prefs) !== target) {
      updateTask(id, moveToQuadrant(task, target, today, prefs))
    }
  }

  const draggingTask = useMemo(
    () => (draggingId ? (tasks.find((item) => item.id === draggingId) ?? null) : null),
    [tasks, draggingId]
  )

  const inspectingTask = useMemo(
    () => (inspectingTaskId ? (tasks.find((item) => item.id === inspectingTaskId) ?? null) : null),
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
    const overData = over.data.current as { quadrant?: Quadrant } | undefined
    if (!activeData?.taskId || overData?.quadrant === undefined) return

    move(activeData.taskId, overData.quadrant)
  }

  const handleQuickAdd = (target: Quadrant, title: string) => {
    const project_id =
      projectFilter === '__all__' || projectFilter === '__inbox__' ? null : projectFilter
    addTask({
      title,
      project_id,
      ...moveToQuadrant({ priority: 0, due_date: null }, target, today, prefs),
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
        <Dialog
          open={isMobile ? guide : prefs.matrixIntro}
          onOpenChange={(open) => (isMobile ? showGuide(open) : configure({ matrixIntro: open }))}
        >
          <DialogContent className="max-w-sm">
            <DialogTitle>{t.matrix.title}</DialogTitle>
            <DialogDescription>{t.matrix.subtitle}</DialogDescription>
            <div className="grid grid-cols-2 gap-2">
              {quadrantsMeta.map(({ quadrant, dotColor }) => (
                <div
                  className="rounded-xl border border-t-4 p-3 text-xs"
                  style={{ borderTopColor: dotColor }}
                  key={quadrant}
                >
                  <strong>{t.matrix[`${quadrant}Title`]}</strong>
                  <p className="mt-1 text-muted-foreground">{t.matrix[`${quadrant}Sub`]}</p>
                </div>
              ))}
            </div>
            <p className="text-sm">{m('matrixTip')}</p>
            <Button
              onClick={() => (isMobile ? showGuide(false) : configure({ matrixIntro: false }))}
            >
              {t.common.close}
            </Button>
          </DialogContent>
        </Dialog>
        {isMobile ? (
          <header className="phone-head">
            <h1>{m('matrixName')}</h1>
            <button aria-label={t.nav.more} onClick={() => setMore(!more)}>
              <EllipsisVertical />
            </button>
          </header>
        ) : (
          <header className="flex min-h-[52px] shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/80 px-4 py-2 sm:px-5">
            <div className="flex items-center gap-2.5">
              <Button
                variant="ghost"
                size="icon-sm"
                className="md:hidden"
                onClick={() => setSidebarOpen(true)}
                aria-label={t.common.menu}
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
        )}
        {isMobile && !expanded && (
          <button
            aria-label={t.nav.newTask}
            className="phone-fab"
            onClick={() => useUiStore.getState().setMobileQuickAddOpen(true)}
          >
            <Plus />
          </button>
        )}
        {(!isMobile || more) && (
          <details className="prefs px-4 overflow-auto" open={isMobile}>
            <summary>
              {m('filters')} · {m('sort')}
            </summary>
            {isMobile && (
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
            )}
            <button
              className="pill"
              onClick={() => (isMobile ? showGuide(true) : configure({ matrixIntro: true }))}
            >
              {m('guide')}
            </button>
            <div className="pref-row">
              <label>
                {t.nav.completed}{' '}
                <input
                  type="checkbox"
                  checked={includeCompleted}
                  onChange={(e) => include(e.target.checked)}
                />
              </label>
              <select aria-label={m('sort')} value={sort} onChange={(e) => sortBy(e.target.value)}>
                <option value="order">{t.common.none}</option>
                <option value="due">{t.tasks.dueDate}</option>
                <option value="priority">{t.tasks.changePriority}</option>
                <option value="name">{m('label')}</option>
              </select>
            </div>
            <div className="pref-row">
              <label>
                {m('urgent')} ({t.common.daysShort}){' '}
                <input
                  type="number"
                  className="w-16"
                  min={0}
                  max={30}
                  value={prefs.urgency}
                  onChange={(e) => configure({ urgency: +e.target.value })}
                />
              </label>
              <label>
                {t.tasks.changePriority}{' '}
                <select
                  value={prefs.importance}
                  onChange={(e) => configure({ importance: +e.target.value })}
                >
                  {[3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      P{4 - n}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </details>
        )}

        <div className="matrix-body flex-1 overflow-y-auto p-4 sm:p-5">
          {expanded && (
            <div className="mb-2 flex justify-between">
              <button className="pill" onClick={() => expand(null)}>
                ← {t.matrix.title}
              </button>
            </div>
          )}
          <div
            className={cn(
              'mx-auto grid h-full min-h-[560px] max-w-6xl gap-2 md:gap-4',
              expanded ? 'grid-cols-1' : 'grid-cols-2'
            )}
          >
            {quadrantsMeta
              .filter((q) => !expanded || q.quadrant === expanded)
              .map(({ quadrant, badge, dotColor }) => (
                <QuadrantBox
                  key={quadrant}
                  quadrant={quadrant}
                  badgeLabel={badge}
                  title={t.matrix[`${quadrant}Title`]}
                  expanded={expanded === quadrant}
                  expand={() => expand(expanded ? null : quadrant)}
                  subtitle={
                    prefs.importance === 2 && prefs.urgency === 2
                      ? t.matrix[`${quadrant}Sub`]
                      : (quadrant === 'q1' || quadrant === 'q2'
                          ? 'P1–P' + (4 - prefs.importance)
                          : 'P' + (5 - prefs.importance) + '–P4') +
                        ' · ' +
                        (quadrant === 'q1' || quadrant === 'q3' ? '≤ ' : '> ') +
                        prefs.urgency +
                        ' ' +
                        t.common.daysShort
                  }
                  accentColor={dotColor}
                  tasks={byQuadrant[quadrant]}
                  projectMap={projectMap}
                  quadrantsMeta={options}
                  onSelectTask={setInspectingTaskId}
                  onToggleComplete={toggleTaskComplete}
                  onMove={move}
                  onQuickAdd={handleQuickAdd}
                />
              ))}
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
              <p className="truncate text-xs font-semibold text-foreground">{draggingTask.title}</p>
            </div>
          )}
        </DragOverlay>

        {isMobile && (
          <PhonePage
            sheet={!prefs.page}
            open={!!inspectingTask}
            close={() => setInspectingTaskId(null)}
          >
            <TaskDetailPanel
              key={inspectingTask?.id}
              task={inspectingTask}
              onClose={() => setInspectingTaskId(null)}
            />
          </PhonePage>
        )}
        <Sheet
          open={!isMobile && inspectingTask !== null}
          onOpenChange={(open) => {
            if (!open) setInspectingTaskId(null)
          }}
        >
          <SheetContent
            side={isMobile ? 'bottom' : 'right'}
            showHandle={isMobile}
            onSwipeClose={() => setInspectingTaskId(null)}
            className={cn('p-0', isMobile ? 'h-[88dvh] overflow-hidden' : 'w-full max-w-md')}
          >
            <SheetTitle className="sr-only">{t.nav.tasks}</SheetTitle>
            <SheetDescription className="sr-only">{t.matrix.title}</SheetDescription>
            <div className="min-h-0 flex-1 overflow-hidden">
              <TaskDetailPanel
                key={inspectingTask?.id}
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
