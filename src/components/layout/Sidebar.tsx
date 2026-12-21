import { selectTaskView } from '@/lib/task-domain'
import { useTodayISO } from '@/hooks/useTodayISO'
import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { Fragment, useEffect, useRef, useMemo, useState } from 'react'
import {
  Hash,
  UserCheck,
  FolderClosed,
  Pin,
  BarChart3,
  Calendar,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Flame,
  Inbox,
  LayoutGrid,
  Moon,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Settings,
  Sun,
  Timer,
  Trash2,
} from 'lucide-react'
import {
  CalendarClock,
  CalendarPlus,
  StickyNote,
  Trash2 as Bin,
  ListFilter,
  Layers,
  Ban,
  Bell,
} from 'lucide-react'
import { isShown } from '@/lib/mobile-model'
import { configure, useMobile } from '@/stores/mobile'
import { AppLogo } from '@/components/ui/AppLogo'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { MiniTimerIndicator } from '@/components/pomodoro/MiniTimerIndicator'
import { ResponsiveModal } from '@/components/ui/responsive-modal'
import { ListEntry, type EntryKind } from '@/components/projects/ListEntry'
import { ProjectDialog } from '@/components/projects/ProjectDialog'
import { SyncStatusIndicator } from '@/components/sync/SyncStatusIndicator'
import { useTranslation } from '@/i18n/useTranslation'
import { PROJECT_ICONS } from '@/lib/constants'
import { isDesktopTauri } from '@/lib/tauri-runtime'
import { resolveEffectiveDark } from '@/lib/theme-engine'
import { cn } from '@/lib/utils'
import { useContextMenuStore } from '@/stores/useContextMenuStore'
import { useFocusStore } from '@/stores/useFocusStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { AppSection, Project, SmartListId } from '@/types'

interface SidebarProps {
  className?: string
  onNavigate?: () => void
}

export function Sidebar({ className, onNavigate }: SidebarProps) {
  const { t, m } = useTranslation()
  const prefs = useMobile()
  const trash = useTaskStore((s) => s.trash)
  const displayName = useSettingsStore((s) => s.cloud.displayName)
  const tasks = useTaskStore((s) => s.tasks)
  const projects = useTaskStore((s) => s.projects)
  const activeView = useUiStore((s) => s.activeView)
  const activeSection = useUiStore((s) => s.activeSection)
  const setActiveView = useUiStore((s) => s.setActiveView)
  const setActiveSection = useUiStore((s) => s.setActiveSection)
  const setSearchOpen = useUiStore((s) => s.setSearchOpen)
  const deleteProject = useTaskStore((s) => s.deleteProject)
  const [showSmart, expandSmart] = useState(false)
  const [menuFor, showMenu] = useState<string | null>(null)
  const hold = useRef(0)
  useEffect(() => () => clearTimeout(hold.current), [])
  const openProjectMenu = useContextMenuStore((s) => s.openProjectMenu)
  const timerRunning = useFocusStore((s) => s.isRunning)

  const themeMode = useSettingsStore((s) => s.cloud.themeMode)
  const enabledModules = useSettingsStore((s) => s.cloud.enabledModules)
  const showSidebarCounts = useSettingsStore((s) => s.cloud.showSidebarCounts)
  const confirmBeforeDelete = useSettingsStore((s) => s.cloud.confirmBeforeDelete)
  const shortcuts = useSettingsStore((s) => s.cloud.shortcuts)
  const globalHotkey = useSettingsStore((s) => s.local.globalQuickAddShortcut)
  const updateCloudSettings = useSettingsStore((s) => s.updateCloudSettings)
  const openSettings = useSettingsStore((s) => s.openSettings)

  const [collapsed, fold] = useState<string[]>([])
  const [adding, showAdd] = useState(false)
  const [entry, setEntry] = useState<EntryKind | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null)

  const isDark = resolveEffectiveDark(themeMode)

  const handleToggleTheme = () => {
    updateCloudSettings({ themeMode: isDark ? 'light' : 'dark' })
  }

  const sectionItems = useMemo(() => {
    const all: Array<{
      id: AppSection
      label: string
      icon: typeof CheckSquare
    }> = [{ id: 'tasks', label: t.nav.tasks, icon: CheckSquare }]

    if (enabledModules.calendar) {
      all.push({ id: 'calendar', label: t.nav.calendar, icon: Calendar })
    }
    if (enabledModules.pomodoro) {
      all.push({ id: 'pomodoro', label: t.nav.pomodoro, icon: Timer })
    }
    if (enabledModules.habits) {
      all.push({ id: 'habits', label: t.nav.habits, icon: Flame })
    }
    if (enabledModules.matrix) {
      all.push({ id: 'matrix', label: t.nav.matrix, icon: LayoutGrid })
    }
    if (enabledModules.analytics) {
      all.push({ id: 'analytics', label: t.nav.analytics, icon: BarChart3 })
    }
    return all
  }, [enabledModules, t])

  const todayISO = useTodayISO()
  const counts = useMemo(
    () => selectTaskView(tasks, null, todayISO, prefs).counts,
    [tasks, todayISO, prefs]
  )

  const sortedProjects = useMemo(
    () =>
      [...projects].sort(
        (a, b) =>
          Number(prefs.pins.includes(b.id)) - Number(prefs.pins.includes(a.id)) ||
          (prefs.projects[a.id] ?? '').localeCompare(prefs.projects[b.id] ?? '') ||
          a.order - b.order
      ),
    [projects, prefs]
  )

  const smartItems: ReadonlyArray<{
    id: SmartListId
    label: string
    icon: typeof Inbox
    colorClass: string
    count: number
  }> = [
    { id: 'all', label: t.common.all, count: counts.all, icon: Layers, colorClass: 'text-primary' },
    {
      id: 'tomorrow',
      label: t.common.tomorrow,
      count: counts.tomorrow,
      icon: CalendarPlus,
      colorClass: 'text-teal-500',
    },
    {
      id: 'assigned',
      label: m('assigned'),
      count: counts.assigned,
      icon: UserCheck,
      colorClass: 'text-teal-500',
    },
    {
      id: 'notes',
      label: m('notes'),
      count: counts.notes,
      icon: StickyNote,
      colorClass: 'text-amber-500',
    },
    {
      id: 'skip',
      label: m('skip'),
      count: counts.skip,
      icon: Ban,
      colorClass: 'text-muted-foreground',
    },
    {
      id: 'trash',
      label: m('trash'),
      count: trash.length,
      icon: Bin,
      colorClass: 'text-muted-foreground',
    },
    {
      id: 'inbox',
      label: t.nav.inbox,
      icon: Inbox,
      colorClass: 'text-sky-600 dark:text-sky-400',
      count: counts.inbox,
    },
    {
      id: 'today',
      label: t.nav.today,
      icon: Sun,
      colorClass: 'text-amber-600 dark:text-amber-400',
      count: counts.today,
    },
    {
      id: 'next7',
      label: t.nav.next7,
      icon: CalendarDays,
      colorClass: 'text-indigo-600 dark:text-indigo-400',
      count: counts.next7,
    },
    {
      id: 'completed',
      label: t.nav.completed,
      icon: CheckCircle2,
      colorClass: 'text-emerald-600 dark:text-emerald-400',
      count: counts.completed,
    },
  ]

  const handleSelectSection = (section: AppSection) => {
    setActiveSection(section)
    onNavigate?.()
  }

  const handleSelectSmart = (id: SmartListId) => {
    setActiveView({ type: 'smart', id })
    onNavigate?.()
  }

  const handleSelectProject = (id: string) => {
    setActiveView({ type: 'project', id })
    onNavigate?.()
  }

  const openCreateProject = () => {
    setEditingProject(null)
    setDialogOpen(true)
  }

  const openEditProject = (project: Project) => {
    setEditingProject(project)
    setDialogOpen(true)
  }

  const requestDeleteProject = (project: Project) => {
    if (confirmBeforeDelete) {
      setProjectToDelete(project)
    } else {
      deleteProject(project.id)
    }
  }

  return (
    <aside
      className={cn(
        'flex h-full flex-col bg-sidebar text-sidebar-foreground select-none',
        className
      )}
    >
      <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-sidebar-border/70 px-3.5">
        <button
          type="button"
          onClick={() => {
            onNavigate?.()
            openSettings('account')
          }}
          className="flex min-w-0 items-center gap-2.5 text-left"
        >
          <AppLogo size="sm" />
          <span className="truncate text-sm font-semibold tracking-tight text-foreground">
            {displayName || 'tmsg'}
          </span>
        </button>

        <div className="flex items-center gap-0.5">
          {onNavigate && (
            <button
              aria-label={t.common.search}
              onClick={() => {
                onNavigate()
                setSearchOpen(true)
              }}
            >
              <Search />
            </button>
          )}
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t.settings.tabs.notifications}
            onClick={() => {
              onNavigate?.()
              openSettings('notifications')
            }}
          >
            <Bell size={16} />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="hidden md:flex"
            onClick={handleToggleTheme}
            title={t.nav.switchTheme}
            aria-label={t.nav.switchTheme}
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-muted-foreground" />
            ) : (
              <Moon className="h-4 w-4 text-muted-foreground" />
            )}
          </Button>

          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => {
              onNavigate?.()
              openSettings()
            }}
            title={`${t.nav.settings} (${shortcuts.openSettings})`}
            aria-label={t.nav.settings}
          >
            <Settings className="h-4 w-4 text-muted-foreground" />
          </Button>
        </div>
      </div>

      {/* Quick Search Button */}
      <div className="hidden md:block px-3 py-1.5">
        <button
          type="button"
          onClick={() => {
            onNavigate?.()
            setSearchOpen(true)
          }}
          className="flex w-full items-center justify-between rounded-lg border border-sidebar-border bg-background/60 px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t.nav.searchPlaceholder}</span>
          </span>
          <kbd className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            {shortcuts.globalSearch}
          </kbd>
        </button>
      </div>

      {/* Modular Workspace Switcher */}
      {!onNavigate && sectionItems.length > 1 && (
        <div className="px-2.5 py-1.5">
          <div
            role="tablist"
            className={cn(
              'grid gap-0.5 rounded-xl border border-sidebar-border bg-background/50 p-1',
              sectionItems.length === 2
                ? 'grid-cols-2'
                : sectionItems.length === 4
                  ? 'grid-cols-4'
                  : 'grid-cols-3'
            )}
          >
            {sectionItems.map((item) => {
              const Icon = item.icon
              const isActive = activeSection === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  title={item.label}
                  onClick={() => handleSelectSection(item.id)}
                  className={cn(
                    'relative flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-xs leading-tight font-medium tracking-tight transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground'
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="max-w-full truncate px-0.5">{item.label}</span>
                  {item.id === 'pomodoro' && timerRunning && !isActive && (
                    <span className="absolute right-1 top-1 h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Persistent Active Pomodoro Mini-Indicator */}
      {enabledModules.pomodoro && (
        <div className="px-3 empty:hidden">
          <MiniTimerIndicator className="my-1" onOpenPomodoro={onNavigate} />
        </div>
      )}

      <div className="flex-1 space-y-5 overflow-y-auto px-2.5 py-2">
        <nav className="space-y-0.5">
          <button
            className="pref-row w-full text-muted-foreground desktop-link"
            onClick={() => {
              onNavigate?.()
              openSettings('lists')
            }}
          >
            {m('lists')}
            <ListFilter size={16} />
          </button>
          {smartItems
            .filter(
              (item) =>
                !onNavigate ||
                showSmart ||
                item.id === 'inbox' ||
                item.id === 'today' ||
                (item.count > 0 && item.id !== 'trash') ||
                prefs.visibility[item.id] === 'show' ||
                (activeView.type === 'smart' && activeView.id === item.id)
            )
            .filter((item) => isShown(prefs.visibility[item.id], item.count))
            .sort(
              (a, b) =>
                [
                  'all',
                  'today',
                  'tomorrow',
                  'next7',
                  'inbox',
                  'assigned',
                  'notes',
                  'completed',
                  'skip',
                  'trash',
                ].indexOf(a.id) -
                [
                  'all',
                  'today',
                  'tomorrow',
                  'next7',
                  'inbox',
                  'assigned',
                  'notes',
                  'completed',
                  'skip',
                  'trash',
                ].indexOf(b.id)
            )
            .map((item) => {
              const Icon = item.icon
              const isActive =
                activeSection === 'tasks' &&
                activeView.type === 'smart' &&
                activeView.id === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectSmart(item.id)}
                  className={cn(
                    'density-sidebar-item group flex w-full items-center justify-between rounded-lg px-2.5 text-[13px] font-medium transition-colors',
                    isActive
                      ? 'bg-sidebar-accent text-foreground'
                      : 'text-sidebar-foreground/85 hover:bg-sidebar-accent/60 hover:text-foreground'
                  )}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className={cn('h-4 w-4 shrink-0', item.colorClass)} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {showSidebarCounts && item.count > 0 && (
                    <span
                      className={cn(
                        'ml-2 text-xs tabular-nums',
                        isActive ? 'text-foreground/80' : 'text-muted-foreground'
                      )}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              )
            })}
          {!onNavigate && (
            <>
              <button className="pref-row w-full" onClick={() => handleSelectSection('countdown')}>
                <CalendarClock size={16} />
                {m('countdown')}
              </button>
              <button
                className="pref-row w-full"
                onClick={() => {
                  openSettings('data')
                }}
              >
                <CalendarDays size={16} />
                {m('feeds')}
              </button>
            </>
          )}
          {onNavigate && (
            <button
              className="pref-row w-full"
              aria-expanded={showSmart}
              onClick={() => expandSmart(!showSmart)}
            >
              {m('lists')} {showSmart ? '−' : '+'}
            </button>
          )}
          {prefs.filters.map((f) => (
            <button
              className="pref-row w-full"
              key={f.id}
              onClick={() => setActiveView({ type: 'filter', id: f.id })}
            >
              <ListFilter size={15} />
              {f.title}
            </button>
          ))}
          <div className="flex flex-wrap gap-1">
            {Array.from(new Set([...prefs.tags, ...tasks.flatMap((t) => t.tags)]))
              .filter((tag) =>
                isShown(
                  prefs.visibility['#' + tag],
                  Number(tasks.some((t) => t.tags.includes(tag)))
                )
              )
              .map((tag) => (
                <button
                  className="pill"
                  key={tag}
                  onClick={() => setActiveView({ type: 'tag', id: tag })}
                >
                  #{tag}
                </button>
              ))}
          </div>
        </nav>

        <div className="space-y-1">
          <div className="flex items-center justify-between px-2.5 py-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t.nav.projects}
            </span>
            {onNavigate ? (
              <button
                type="button"
                aria-label={t.common.create}
                aria-haspopup="dialog"
                className="grid size-11 place-items-center rounded-full text-muted-foreground"
                onClick={() => showAdd(true)}
              >
                <Plus size={18} />
              </button>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={t.common.create}
                    className="grid size-10 place-items-center rounded-xl text-muted-foreground hover:bg-sidebar-accent"
                  >
                    <Plus size={18} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={openCreateProject}>
                    <FolderClosed size={16} />
                    {t.nav.newProject}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setEntry('filter')}>
                    <ListFilter size={16} />
                    {m('filters')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setEntry('tag')}>
                    # {m('addTag')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>

          <div className="space-y-0.5">
            {sortedProjects
              .filter((x) => isShown(prefs.visibility[x.id], counts.byProject[x.id] ?? 0))
              .map((project, index, list) => {
                const pinned = prefs.pins.includes(project.id)
                const folder = pinned ? '' : prefs.projects[project.id]
                const prev = list[index - 1]
                const heading =
                  folder &&
                  (!prev || prefs.pins.includes(prev.id) || prefs.projects[prev.id] !== folder)
                const IconComp = PROJECT_ICONS[project.icon]
                const isActive =
                  activeSection === 'tasks' &&
                  activeView.type === 'project' &&
                  activeView.id === project.id
                const taskCount = counts.byProject[project.id] ?? 0
                const showBadge = showSidebarCounts && taskCount > 0

                return (
                  <Fragment key={project.id}>
                    {heading && (
                      <button
                        className="pref-row w-full justify-start text-muted-foreground"
                        aria-expanded={!collapsed.includes(folder)}
                        onClick={() =>
                          fold(
                            collapsed.includes(folder)
                              ? collapsed.filter((x) => x !== folder)
                              : [...collapsed, folder]
                          )
                        }
                      >
                        <FolderClosed size={16} />
                        {folder}
                      </button>
                    )}
                    {(!folder || !collapsed.includes(folder)) && (
                      <div
                        onContextMenu={(e) => {
                          e.preventDefault()
                          if (onNavigate) {
                            clearTimeout(hold.current)
                            showMenu(project.id)
                            return
                          }
                          openProjectMenu(project, e.clientX, e.clientY, {
                            onEdit: openEditProject,
                            onDelete: requestDeleteProject,
                          })
                        }}
                        className={cn(
                          'group flex items-center rounded-lg transition-colors',
                          isActive
                            ? 'bg-sidebar-accent text-foreground'
                            : 'text-sidebar-foreground/85 hover:bg-sidebar-accent/60 hover:text-foreground'
                        )}
                      >
                        <button
                          type="button"
                          onPointerDown={(e) => {
                            if (onNavigate && e.pointerType === 'touch') {
                              clearTimeout(hold.current)
                              hold.current = window.setTimeout(() => showMenu(project.id), 480)
                            }
                          }}
                          onPointerCancel={() => clearTimeout(hold.current)}
                          onPointerUp={() => clearTimeout(hold.current)}
                          onPointerLeave={() => clearTimeout(hold.current)}
                          onClick={() => {
                            if (!menuFor) handleSelectProject(project.id)
                          }}
                          className="density-sidebar-item flex min-w-0 flex-1 items-center gap-2.5 px-2.5 text-left text-[13px] font-medium"
                        >
                          <IconComp className="h-4 w-4 shrink-0" style={{ color: project.color }} />
                          <span className="truncate">
                            {pinned && <Pin size={13} className="mr-1 inline text-primary" />}
                            {project.name}
                          </span>
                        </button>

                        <div className="flex items-center pr-1.5">
                          {showBadge && (
                            <span className="px-1.5 text-xs tabular-nums text-muted-foreground group-hover:hidden">
                              {taskCount}
                            </span>
                          )}
                          <DropdownMenu
                            open={menuFor === project.id}
                            onOpenChange={(open) => showMenu(open ? project.id : null)}
                          >
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label={project.name}
                                className={cn(
                                  'rounded-md p-1 text-muted-foreground transition-opacity hover:bg-background/60 hover:text-foreground',
                                  showBadge
                                    ? 'md:hidden md:group-hover:inline-flex'
                                    : 'md:opacity-0 group-hover:opacity-100 focus:opacity-100'
                                )}
                              >
                                <MoreHorizontal className="h-3.5 w-3.5" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() =>
                                  configure({
                                    pins: pinned
                                      ? prefs.pins.filter((id) => id !== project.id)
                                      : [...prefs.pins, project.id],
                                  })
                                }
                              >
                                <Pin size={15} />
                                {pinned ? '✓ ' : ''}
                                {m('pin')}
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => openEditProject(project)}>
                                <Pencil className="h-3.5 w-3.5" />
                                {t.nav.editProject}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => requestDeleteProject(project)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                {t.nav.deleteProject}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                    )}
                  </Fragment>
                )
              })}

            {sortedProjects.length === 0 && (
              <button
                type="button"
                onClick={openCreateProject}
                className="flex w-full items-center gap-2 rounded-lg border border-dashed border-sidebar-border px-2.5 py-2 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
              >
                <Plus className="h-3.5 w-3.5" />
                {t.nav.addFirstProject}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Sync Status Indicator */}
      {!onNavigate ? (
        <SyncStatusIndicator onOpenAuth={onNavigate} />
      ) : (
        <footer className="flex items-center justify-between px-4">
          <button aria-haspopup="dialog" onClick={() => showAdd(true)}>
            <Plus /> {t.common.add}
          </button>
          <button
            aria-label={m('lists')}
            onClick={() => {
              onNavigate()
              openSettings('lists')
            }}
          >
            <ListFilter />
          </button>
        </footer>
      )}

      {/* Footer shortcuts hint */}
      <div className="hidden items-center justify-between border-t border-sidebar-border px-3.5 py-2 text-[11px] text-muted-foreground md:flex">
        <span className="flex items-center gap-1.5 truncate">
          <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">
            {shortcuts.newTask}
          </kbd>
          <span className="truncate">{t.nav.newTask}</span>
        </span>
        {isDesktopTauri() ? (
          <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] opacity-80">
            {globalHotkey}
          </kbd>
        ) : (
          <button
            type="button"
            onClick={() => openSettings()}
            className="text-xs opacity-75 transition-opacity hover:opacity-100"
          >
            {t.nav.settings}
          </button>
        )}
      </div>

      <ResponsiveModal open={adding} onOpenChange={showAdd} title={t.common.add}>
        <div className="add-menu">
          {(
            [
              [FolderClosed, t.nav.newProject, openCreateProject],
              [ListFilter, m('filters'), () => setEntry('filter')],
              [Hash, m('addTag'), () => setEntry('tag')],
            ] as const
          ).map(([Icon, label, select]) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                showAdd(false)
                onNavigate?.()
                select()
              }}
            >
              <span>
                <Icon size={20} />
              </span>
              {label}
            </button>
          ))}
        </div>
      </ResponsiveModal>
      <ResponsiveModal
        open={!!entry}
        onOpenChange={(open) => {
          if (!open) setEntry(null)
        }}
        title={entry === 'tag' ? m('addTag') : m('filters')}
      >
        {entry && (
          <ListEntry
            kind={entry}
            onSave={(id) => {
              setActiveView({ type: entry, id })
              setEntry(null)
              onNavigate?.()
            }}
          />
        )}
      </ResponsiveModal>
      <ProjectDialog open={dialogOpen} onOpenChange={setDialogOpen} project={editingProject} />

      <Dialog
        open={projectToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setProjectToDelete(null)
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t.nav.confirmDeleteProjectTitle}</DialogTitle>
            <DialogDescription>{t.nav.confirmDeleteProjectDesc}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setProjectToDelete(null)}>
              {t.common.cancel}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (projectToDelete) {
                  deleteProject(projectToDelete.id)
                }
                setProjectToDelete(null)
              }}
            >
              {t.common.delete}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </aside>
  )
}
