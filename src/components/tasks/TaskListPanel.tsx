import { useConfirmation } from '@/lib/confirmation'
import { DateField } from '@/components/ui/DateField'
import { ResponsiveModal, useIsMobileViewport } from '@/components/ui/responsive-modal'
import { EllipsisVertical } from 'lucide-react'
import { MenuRoot } from '@/components/ui/layer-root'
import * as MenuPopup from '@radix-ui/react-dropdown-menu'
import { ListOptions } from './ListOptions'
import { eventDistance } from '@/lib/organizer'
import { selectTaskView } from '@/lib/task-domain'
import { useTodayISO } from '@/hooks/useTodayISO'
import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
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
import { useBackLayer } from '@/lib/layers'
import { AnimatePresence, motion } from 'framer-motion'
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Inbox,
  Kanban,
  List,
  Maximize2,
  Menu,
  Minimize2,
  Plus,
  RefreshCw,
  Search,
  Sun,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { KanbanSkeleton, TaskListSkeleton } from '@/components/ui/skeleton'
import { BulkActionBar } from '@/components/tasks/BulkActionBar'
import { KanbanBoard } from '@/components/tasks/KanbanBoard'
import { QuickAddTask } from '@/components/tasks/QuickAddTask'
import { TaskItem } from '@/components/tasks/TaskItem'
import { useTranslation } from '@/i18n/useTranslation'
import { PROJECT_ICONS } from '@/lib/constants'
import { triggerHaptic } from '@/lib/haptics'
import { syncEngine } from '@/lib/sync-engine'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useSyncStore } from '@/stores/useSyncStore'
import type { Project, Task } from '@/types'

interface TaskListPanelProps {
  quickAddRef: RefObject<HTMLInputElement | null>
}

const PTR_TRIGGER_PX = 54

import { useMobile, taskOptions, configure, mobile } from '@/stores/mobile'
import { GanttChart, SlidersHorizontal } from 'lucide-react'
export function TaskListPanel({ quickAddRef }: TaskListPanelProps) {
  const ask = useConfirmation()
  const { t, m } = useTranslation()
  const prefs = useMobile()
  const trash = useTaskStore((s) => s.trash)
  const [choice, choose] = useState<{ id: string; type: 'move' | 'date' } | null>(null)
  const phone = useIsMobileViewport()
  const [options, setOptions] = useState(false)
  useBackLayer(options, () => setOptions(false))
  const tasks = useTaskStore((s) => s.tasks)
  const projects = useTaskStore((s) => s.projects)
  const activeView = useUiStore((s) => s.activeView)
  const scope = activeView.type + ':' + activeView.id
  const view = prefs.views[scope] ?? {}
  const sort = view.sort ?? 'order'
  const desc = !!view.desc
  const setSort = (sort: string) => updateView({ sort: sort as typeof view.sort })
  const setDesc = (desc: boolean) => updateView({ desc })
  const group = view.group ?? 'none'
  const updateView = (patch: Partial<typeof view>) => {
    const { views } = mobile()
    configure({ views: { ...views, [scope]: { ...views[scope], ...patch } } })
  }
  const setGroup = (group: string) => updateView({ group })
  const sections = useMemo(() => view.sections ?? [], [view.sections])
  const sectionById = useMemo(
    () =>
      new Map(
        sections.flatMap((section, index) => section.items.map((id) => [id, index] as const))
      ),
    [sections]
  )
  const taskLayoutMode = useUiStore((s) => s.taskLayoutMode)
  const setTaskLayoutMode = useUiStore((s) => s.setTaskLayoutMode)
  const selectedTaskId = useUiStore((s) => s.selectedTaskId)
  const selectedTaskIds = useUiStore((s) => s.selectedTaskIds)
  const selectTask = useUiStore((s) => s.selectTask)
  const toggleTaskSelection = useUiStore((s) => s.toggleTaskSelection)
  const toggleTaskComplete = useTaskStore((s) => s.toggleTaskComplete)
  const reorderTasks = useTaskStore((s) => s.reorderTasks)
  const loadSampleTasks = useTaskStore((s) => s.loadSampleTasks)
  const hasHydrated = useTaskStore((s) => s.hasHydrated)
  const isZenMode = useUiStore((s) => s.isZenMode)
  const toggleZenMode = useUiStore((s) => s.toggleZenMode)
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen)
  const setSearchOpen = useUiStore((s) => s.setSearchOpen)
  const setMobileQuickAddOpen = useUiStore((s) => s.setMobileQuickAddOpen)

  const syncStatus = useSyncStore((s) => s.status)
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt)
  const completedTasksDisplay = useSettingsStore((s) => s.cloud.completedTasksDisplay)
  const shortcuts = useSettingsStore((s) => s.cloud.shortcuts)

  const showCompletedInList = !!view.done
  const indicator = useRef<HTMLDivElement>(null)
  const [armed, setArmed] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  useLayoutEffect(() => {
    const list = scrollRef.current
    if (!phone || !list) return
    const saved = useUiStore.getState().taskScroll
    list.scrollTop = saved?.scope === scope ? saved.offset : 0
    return () => useUiStore.setState({ taskScroll: { scope, offset: list.scrollTop } })
  }, [phone, scope])
  const ptrTouchRef = useRef<{
    startY: number
    startX: number
    active: boolean
    crossed: boolean
  }>({ startY: 0, startX: 0, active: false, crossed: false })

  const isInitialLoading =
    !hasHydrated || (syncStatus === 'syncing' && lastSyncedAt === null && tasks.length === 0)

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

    if (activeView.type === 'tag' || activeView.type === 'filter')
      return {
        title:
          activeView.type === 'tag'
            ? '#' + activeView.id
            : (prefs.filters.find((f) => f.id === activeView.id)?.title ?? m('filters')),
        Icon: SlidersHorizontal,
        color: '#14b8a6',
        showProjectBadges: true,
      }
    const smartId = activeView.type === 'smart' ? activeView.id : 'inbox'
    switch (smartId) {
      case 'assigned':
      case 'all':
      case 'tomorrow':
      case 'notes':
      case 'skip':
      case 'trash':
        return {
          title: smartId === 'all' || smartId === 'tomorrow' ? t.common[smartId] : m(smartId),
          Icon: List,
          color: '#14b8a6',
          showProjectBadges: true,
        }
      case 'today':
        return {
          title: t.nav.today,
          color: '#e09a2b',
          Icon: Sun,
          showProjectBadges: true,
        }
      case 'next7':
        return {
          title: t.nav.next7,
          color: '#7c63e6',
          Icon: CalendarDays,
          showProjectBadges: true,
        }
      case 'completed':
        return {
          title: t.nav.completed,
          color: '#1f9d73',
          Icon: CheckCircle2,
          showProjectBadges: true,
        }
      case 'inbox':
      default:
        return {
          title: t.nav.inbox,
          color: '#3898ec',
          Icon: Inbox,
          showProjectBadges: false,
        }
    }
  }, [activeView, projectMap, t, m, prefs.filters])

  const todayISO = useTodayISO()
  const {
    activeTasks: unsorted,
    completedTasks,
    scopedTasks,
  } = useMemo(
    () => selectTaskView(tasks, activeView, todayISO, prefs),
    [tasks, activeView, todayISO, prefs]
  )

  const listKeys: Record<string, string> = {
    due_date: t.tasks.dueDate,
    created_at: m('added'),
    updated_at: m('changed'),
    title: m('label'),
    priority: t.tasks.changePriority,
    tags: m('tag'),
    project_id: t.tasks.project,
  }
  const by = taskLayoutMode === 'timeline' ? 'due_date' : group
  const keyFor = useCallback(
    (x: Task, k: string) =>
      k === 'project_id'
        ? (projectMap.get(x.project_id ?? '')?.name ?? t.nav.inbox)
        : k === 'tags'
          ? (x.tags[0] ?? t.common.none)
          : k === 'priority'
            ? 'P' + (4 - x.priority)
            : String(x[k as keyof Task] ?? t.common.none),
    [projectMap, t]
  )
  const labelFor = useCallback(
    (x: Task) =>
      by === 'section'
        ? (sections[sectionById.get(x.id) ?? -1]?.title ?? t.common.none)
        : keyFor(x, by).slice(0, by.endsWith('_at') ? 10 : undefined),
    [by, sections, sectionById, t, keyFor]
  )
  const activeTasks = useMemo(
    () =>
      [...unsorted].sort((a, b) => {
        if (activeView.type === 'smart' && activeView.id === 'today') {
          const overdue =
            Number(!!a.due_date && a.due_date < todayISO) -
            Number(!!b.due_date && b.due_date < todayISO)
          if (overdue) return prefs.overdueBottom ? overdue : -overdue
        }
        const grouping =
          by === 'none'
            ? 0
            : by === 'section'
              ? (sectionById.get(a.id) ?? sections.length) -
                (sectionById.get(b.id) ?? sections.length)
              : labelFor(a).localeCompare(labelFor(b))
        const sorting =
          taskLayoutMode === 'timeline'
            ? (a.due_time ?? '').localeCompare(b.due_time ?? '')
            : sort === 'order'
              ? 0
              : keyFor(a, sort).localeCompare(keyFor(b, sort))
        return (grouping || sorting) * (desc ? -1 : 1)
      }),
    [
      unsorted,
      activeView,
      todayISO,
      prefs.overdueBottom,
      by,
      sectionById,
      sections,
      labelFor,
      taskLayoutMode,
      sort,
      keyFor,
      desc,
    ]
  )
  const special =
    activeView.type === 'smart' && (activeView.id === 'trash' || activeView.id === 'skip')
  const isCompletedView = activeView.type === 'smart' && activeView.id === 'completed'
  const orderedVisibleIds = useMemo(
    () =>
      (isCompletedView
        ? completedTasks
        : showCompletedInList
          ? [...activeTasks, ...completedTasks]
          : activeTasks
      ).map((t) => t.id),
    [isCompletedView, completedTasks, activeTasks, showCompletedInList]
  )
  const handleSelection = useCallback(
    (id: string, shift: boolean) => toggleTaskSelection(id, orderedVisibleIds, shift),
    [toggleTaskSelection, orderedVisibleIds]
  )
  const selectedSet = useMemo(() => new Set(selectedTaskIds), [selectedTaskIds])
  const selectionModeActive = selectedTaskIds.length > 0

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    reorderTasks(String(active.id), String(over.id))
  }

  const handlePtrTouchStart = (e: React.TouchEvent) => {
    if (isRefreshing || taskLayoutMode === 'kanban' || e.touches.length !== 1) return
    const el = scrollRef.current
    if (!el || el.scrollTop > 0) return
    ptrTouchRef.current = {
      startY: e.touches[0].clientY,
      startX: e.touches[0].clientX,
      active: true,
      crossed: false,
    }
  }

  const handlePtrTouchMove = (e: React.TouchEvent) => {
    const ptr = ptrTouchRef.current
    if (!ptr.active || e.touches.length !== 1) return
    const dy = e.touches[0].clientY - ptr.startY
    const dx = e.touches[0].clientX - ptr.startX
    if (dy < -6 || Math.abs(dx) > Math.max(8, dy)) {
      ptr.active = false
      ptr.crossed = false
    }
    const damped = ptr.active ? Math.min(82, Math.max(0, dy) * 0.44) : 0
    if (indicator.current) {
      indicator.current.style.transition = 'none'
      indicator.current.style.opacity = damped > 6 ? '1' : '0'
      indicator.current.style.transform = 'translate3d(0,' + damped + 'px,0)'
    }
    const crossed = damped >= PTR_TRIGGER_PX
    if (ptr.crossed !== crossed) {
      ptr.crossed = crossed
      setArmed(crossed)
      if (crossed) triggerHaptic(10)
    }
  }

  const handlePtrTouchEnd = (event: React.TouchEvent) => {
    const ptr = ptrTouchRef.current
    if (!ptr.active) return
    ptr.active = false
    const refresh = event.type !== 'touchcancel' && ptr.crossed && !isRefreshing
    if (indicator.current) {
      indicator.current.style.transition = ''
      indicator.current.style.transform = refresh ? 'translate3d(0,36px,0)' : ''
      indicator.current.style.opacity = refresh ? '1' : '0'
    }
    setArmed(false)
    if (refresh) {
      setIsRefreshing(true)
      void syncEngine
        .syncNow()
        .catch(() => {})
        .finally(() => {
          setIsRefreshing(false)
          if (indicator.current) indicator.current.style.opacity = '0'
        })
    }
  }

  const HeaderIcon = headerInfo.Icon
  if (special) {
    const bin = activeView.id === 'trash'
    const items = bin ? trash : scopedTasks
    return (
      <section className="prefs h-full overflow-y-auto p-4">
        <header className="pref-row">
          <button
            aria-label={t.common.menu}
            className="md:hidden"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu />
          </button>
          <h2>{headerInfo.title}</h2>
          <span>{items.length}</span>
        </header>
        {!items.length && <p>{m('empty')}</p>}
        {items.map((task) => (
          <div key={task.id} className="pref-row">
            <span className="flex-1">{task.title}</span>
            <button
              className="pill"
              onClick={() =>
                bin
                  ? useTaskStore.getState().recover(task.id)
                  : taskOptions(task.id, { skip: false })
              }
            >
              {m('restore')}
            </button>
            {bin && (
              <button
                className="text-destructive"
                onClick={async () => {
                  if (await ask(t.tasks.confirmDeleteTaskTitle, task.title))
                    useTaskStore.getState().purge(task.id)
                }}
              >
                {t.common.delete}
              </button>
            )}
          </div>
        ))}
      </section>
    )
  }

  return (
    <section
      data-scene={view.scene}
      className="workspace-scene relative flex h-full min-w-0 flex-1 flex-col bg-background"
    >
      <header className="task-head flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-border/80 px-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            variant="ghost"
            size="icon-sm"
            className="min-h-[40px] min-w-[40px] md:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label={t.common.menu}
          >
            <Menu className="h-5 w-5" />
          </Button>
          <HeaderIcon className="h-4.5 w-4.5 shrink-0" style={{ color: headerInfo.color }} />
          <h1 className="truncate text-[15px] font-semibold tracking-tight text-foreground sm:text-base">
            {headerInfo.title}
          </h1>
          <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
            {isCompletedView
              ? completedTasks.length
              : taskLayoutMode === 'kanban'
                ? activeTasks.length + completedTasks.length
                : activeTasks.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {!isCompletedView && (
            <div className="hidden md:inline-flex rounded-lg border border-border bg-card p-0.5">
              <button
                type="button"
                onClick={() => setTaskLayoutMode('list')}
                aria-label={t.tasks.listView}
                title={t.tasks.listView}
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
                aria-label={t.tasks.kanbanView}
                title={t.tasks.kanbanView}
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
              <button
                aria-label={m('timeline')}
                onClick={() => setTaskLayoutMode('timeline')}
                className={cn(
                  'rounded-md px-2',
                  taskLayoutMode === 'timeline' && 'bg-primary text-primary-foreground'
                )}
              >
                <GanttChart size={15} />
              </button>
              <button aria-label={m('sort')} onClick={() => setOptions(!options)} className="px-2">
                <SlidersHorizontal size={15} />
              </button>
            </div>
          )}

          <Button
            variant={isZenMode ? 'secondary' : 'ghost'}
            size="icon-sm"
            onClick={toggleZenMode}
            title={`${isZenMode ? t.nav.exitZen : t.nav.zenMode} (${shortcuts.toggleZen})`}
            aria-label={isZenMode ? t.nav.exitZen : t.nav.zenMode}
            className="hidden md:inline-flex"
          >
            {isZenMode ? (
              <Minimize2 className="h-3.5 w-3.5 text-primary" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5 text-muted-foreground" />
            )}
          </Button>

          <Button
            variant="ghost"
            size="icon-sm"
            className="min-h-[40px] min-w-[40px] md:hidden"
            onClick={() => setSearchOpen(true)}
            hidden
            aria-label={t.common.search}
          >
            <Search className="h-4.5 w-4.5 text-muted-foreground" />
          </Button>
          <MenuRoot>
            <MenuPopup.Trigger aria-label={t.nav.more} className="md:hidden">
              <EllipsisVertical />
            </MenuPopup.Trigger>
            <MenuPopup.Portal>
              <MenuPopup.Content align="end" className="phone-popup tmsg-pop-anim">
                {!isCompletedView && (
                  <>
                    <MenuPopup.Item onSelect={() => setTaskLayoutMode('list')}>
                      {t.tasks.listView}
                    </MenuPopup.Item>
                    <MenuPopup.Item onSelect={() => setTaskLayoutMode('kanban')}>
                      {t.tasks.kanbanView}
                    </MenuPopup.Item>
                    <MenuPopup.Item onSelect={() => setTaskLayoutMode('timeline')}>
                      {m('timeline')}
                    </MenuPopup.Item>
                    <MenuPopup.Item onSelect={() => setOptions(!options)}>
                      {m('sort')}
                    </MenuPopup.Item>
                  </>
                )}
                <MenuPopup.Item onSelect={() => setSearchOpen(true)}>
                  {t.common.search}
                </MenuPopup.Item>
              </MenuPopup.Content>
            </MenuPopup.Portal>
          </MenuRoot>
        </div>
      </header>
      {activeView.type === 'smart' &&
        ['today', 'tomorrow', 'next7', 'all'].includes(activeView.id) && (
          <div className="flex shrink-0 gap-2 overflow-x-auto px-3">
            {prefs.events
              .filter((x) => x.show)
              .map((event) => {
                const { days, occurrence } = eventDistance(event, todayISO)
                if (
                  activeView.id !== 'all' &&
                  (activeView.id === 'next7'
                    ? days < 0 || days > 6
                    : days !== (activeView.id === 'today' ? 0 : 1))
                )
                  return null
                return (
                  <button
                    key={event.id}
                    className="pill my-2 shrink-0"
                    onClick={() => useUiStore.getState().setActiveSection('countdown')}
                  >
                    <CalendarDays size={14} />
                    {event.title} · {occurrence}
                  </button>
                )
              })}
          </div>
        )}
      {options && !isCompletedView && (
        <div className="prefs max-h-[45dvh] shrink-0 overflow-auto px-3">
          <div className="pref-row">
            {taskLayoutMode === 'list' && (
              <>
                {[sort, group].map((key, i) => (
                  <label key={i} className="min-w-0 flex-1">
                    {m(i ? 'group' : 'sort')}
                    <select
                      className="block w-full"
                      value={key}
                      onChange={(e) => (i ? setGroup : setSort)(e.target.value)}
                    >
                      <option value={i ? 'none' : 'order'}>{t.common.none}</option>
                      {i === 1 && <option value="section">{m('section')}</option>}
                      {Object.entries(listKeys).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </>
            )}
            {taskLayoutMode !== 'kanban' && (
              <button
                aria-label={m('sort') + (desc ? ' ↓' : ' ↑')}
                className="pill"
                onClick={() => setDesc(!desc)}
              >
                {desc ? '↓' : '↑'}
              </button>
            )}
            <button
              className="pill"
              onClick={() => useUiStore.getState().selectAllTasks(orderedVisibleIds)}
            >
              {t.common.all}
            </button>
          </div>
          <ListOptions scope={scope} tasks={activeTasks} group={() => setGroup('section')} />
        </div>
      )}

      <div className="hidden shrink-0 px-4 pt-3 pb-2 sm:px-5 md:block">
        <QuickAddTask inputRef={quickAddRef} />
      </div>

      {/* Pull-to-Refresh Indicator */}
      <div
        ref={indicator}
        className="opacity-0 absolute top-8 inset-x-0 z-20 flex pointer-events-none justify-center text-xs text-muted-foreground transition-transform"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card px-3 py-1 text-[11px] font-medium shadow-2xs">
          <RefreshCw
            className={cn(
              'h-3 w-3 text-primary transition-transform',
              isRefreshing && 'animate-spin',
              !isRefreshing && armed && 'rotate-180'
            )}
          />
          <span>
            {isRefreshing
              ? t.tasks.refreshing
              : armed
                ? t.tasks.releaseToRefresh
                : t.tasks.pullToRefresh}
          </span>
        </span>
      </div>

      <div
        ref={scrollRef}
        onTouchStart={handlePtrTouchStart}
        onTouchMove={handlePtrTouchMove}
        onTouchEnd={handlePtrTouchEnd}
        onTouchCancel={handlePtrTouchEnd}
        className="task-scroll flex-1 overflow-y-auto px-3 pb-24 pt-1 sm:px-4 md:pb-8"
      >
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
              <AnimatePresence initial={false}>
                {completedTasks.map((task) => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    project={task.project_id ? (projectMap.get(task.project_id) ?? null) : null}
                    showProjectBadge={true}
                    isSelected={selectedTaskId === task.id}
                    isMultiSelected={selectedSet.has(task.id)}
                    selectionModeActive={selectionModeActive}
                    draggable={false}
                    onSelect={selectTask}
                    onSwipePick={choose}
                    onToggleMultiSelect={handleSelection}
                    onToggleComplete={toggleTaskComplete}
                  />
                ))}
              </AnimatePresence>
            </div>
          )
        ) : (
          <div className="space-y-4">
            {activeTasks.length === 0 ? (
              <EmptyState
                variant="tasks"
                className="max-md:min-h-[65dvh] max-md:[&_svg]:h-24 max-md:[&_svg]:w-32"
                title={window.innerWidth < 768 ? m('noTasks') : t.tasks.emptyListTitle}
                description={
                  window.innerWidth < 768
                    ? activeView.type === 'smart' && activeView.id === 'inbox'
                      ? m('inboxHint')
                      : m('tip')
                    : t.tasks.emptyListHint
                }
                actions={
                  <div className="hidden gap-2 md:flex">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        if (window.innerWidth < 768) {
                          setMobileQuickAddOpen(true)
                        } else {
                          quickAddRef.current?.focus()
                        }
                      }}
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
                  </div>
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
                    <AnimatePresence initial={false}>
                      {activeTasks.map((task, i) => (
                        <div
                          key={task.id}
                          className={
                            taskLayoutMode === 'timeline'
                              ? 'ml-3 border-l-2 border-primary/40 pl-3'
                              : ''
                          }
                        >
                          {by !== 'none' &&
                            (!i || labelFor(activeTasks[i - 1]) !== labelFor(task)) && (
                              <h3 className="py-2 text-xs font-semibold text-primary">
                                {labelFor(task)}
                              </h3>
                            )}
                          <TaskItem
                            key={task.id}
                            task={task}
                            project={
                              task.project_id ? (projectMap.get(task.project_id) ?? null) : null
                            }
                            showProjectBadge={headerInfo.showProjectBadges}
                            isSelected={selectedTaskId === task.id}
                            isMultiSelected={selectedSet.has(task.id)}
                            selectionModeActive={selectionModeActive}
                            draggable={!phone && sort === 'order' && by === 'none'}
                            onSelect={selectTask}
                            onSwipePick={choose}
                            onToggleMultiSelect={handleSelection}
                            onToggleComplete={toggleTaskComplete}
                          />
                          {view.details && task.description_md && (
                            <p className="mx-10 mb-2 line-clamp-3 whitespace-pre-line text-xs text-muted-foreground">
                              {task.description_md}
                            </p>
                          )}
                        </div>
                      ))}
                    </AnimatePresence>
                  </div>
                </SortableContext>
              </DndContext>
            )}

            {(completedTasksDisplay === 'bottom' || showCompletedInList) &&
              completedTasks.length > 0 && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => updateView({ done: !showCompletedInList })}
                    className="mb-1.5 flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {showCompletedInList ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                    <span>{t.tasks.completedSection}</span>
                    <span className="rounded-md bg-muted px-1.5 py-0.2 text-[11px] tabular-nums">
                      {completedTasks.length}
                    </span>
                  </button>

                  <AnimatePresence initial={false}>
                    {showCompletedInList && (
                      <motion.div
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 0.85, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        className="density-task-list"
                      >
                        <AnimatePresence initial={false}>
                          {completedTasks.map((task) => (
                            <TaskItem
                              key={task.id}
                              task={task}
                              project={
                                task.project_id ? (projectMap.get(task.project_id) ?? null) : null
                              }
                              showProjectBadge={headerInfo.showProjectBadges}
                              isSelected={selectedTaskId === task.id}
                              isMultiSelected={selectedSet.has(task.id)}
                              selectionModeActive={selectionModeActive}
                              draggable={false}
                              onSelect={selectTask}
                              onSwipePick={choose}
                              onToggleMultiSelect={handleSelection}
                              onToggleComplete={toggleTaskComplete}
                            />
                          ))}
                        </AnimatePresence>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
          </div>
        )}
      </div>

      <SwipePicker choice={choice} close={() => choose(null)} />
      <BulkActionBar visibleTaskIds={orderedVisibleIds} />
    </section>
  )
}

function SwipePicker({
  choice,
  close,
}: {
  choice: { id: string; type: 'move' | 'date' } | null
  close: () => void
}) {
  const { t, m } = useTranslation()
  const task = useTaskStore((s) => choice && s.tasks.find((item) => item.id === choice.id))
  const projects = useTaskStore((s) => s.projects)
  const updateTask = useTaskStore((s) => s.updateTask)
  const picker = choice?.type
  return (
    <ResponsiveModal
      open={!!picker && !!task}
      onOpenChange={(v) => {
        if (!v) close()
      }}
      title={picker === 'move' ? m('move') : t.tasks.dueDate}
      description={task?.title}
    >
      {task &&
        (picker === 'move' ? (
          [{ id: '', name: t.nav.inbox }, ...projects].map((x) => (
            <button
              type="button"
              className="pref-row"
              key={x.id}
              onClick={() => {
                updateTask(task.id, { project_id: x.id || null })
                close()
              }}
            >
              {x.name}
              {(task.project_id ?? '') === x.id ? ' ✓' : ''}
            </button>
          ))
        ) : (
          <form
            key={task.id}
            className="prefs flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              const date = String(new FormData(e.currentTarget).get('due') ?? '')
              updateTask(task.id, date ? { due_date: date } : { due_date: null, due_time: null })
              close()
            }}
          >
            <DateField
              name="due"
              type="date"
              aria-label={t.tasks.dueDate}
              defaultValue={task.due_date ?? ''}
            />
            <button className="pill">{t.common.save}</button>
          </form>
        ))}
    </ResponsiveModal>
  )
}
