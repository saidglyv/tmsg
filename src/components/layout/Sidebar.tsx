import { useMemo, useState } from 'react'
import {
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
import { BrandLogo } from '@/components/ui/brand-logo'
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
import { ProjectDialog } from '@/components/projects/ProjectDialog'
import { SyncStatusIndicator } from '@/components/sync/SyncStatusIndicator'
import { useTranslation } from '@/i18n/useTranslation'
import { PROJECT_ICONS } from '@/lib/constants'
import { addDaysISO, getTodayISO } from '@/lib/date-utils'
import { isDesktopTauri } from '@/lib/tauri-runtime'
import { resolveEffectiveDark } from '@/lib/theme-engine'
import { cn } from '@/lib/utils'
import { useContextMenuStore } from '@/stores/useContextMenuStore'
import { useFocusStore } from '@/stores/useFocusStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type { AppSection, Project, SmartListId } from '@/types'

interface SidebarProps {
  className?: string
  onNavigate?: () => void
}

export function Sidebar({ className, onNavigate }: SidebarProps) {
  const { t } = useTranslation()
  const tasks = useTaskStore((s) => s.tasks)
  const projects = useTaskStore((s) => s.projects)
  const activeView = useTaskStore((s) => s.activeView)
  const activeSection = useTaskStore((s) => s.activeSection)
  const setActiveView = useTaskStore((s) => s.setActiveView)
  const setActiveSection = useTaskStore((s) => s.setActiveSection)
  const setSearchOpen = useTaskStore((s) => s.setSearchOpen)
  const deleteProject = useTaskStore((s) => s.deleteProject)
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

  const counts = useMemo(() => {
    const today = getTodayISO()
    const in7 = addDaysISO(6)

    let inbox = 0
    let todayCount = 0
    let next7 = 0
    let completed = 0
    const byProject: Record<string, number> = {}

    for (const task of tasks) {
      if (task.is_completed) {
        completed += 1
        continue
      }
      if (task.project_id === null) {
        inbox += 1
      } else {
        byProject[task.project_id] = (byProject[task.project_id] ?? 0) + 1
      }
      if (task.due_date && task.due_date <= today) {
        todayCount += 1
      }
      if (task.due_date && task.due_date <= in7) {
        next7 += 1
      }
    }

    return { inbox, today: todayCount, next7, completed, byProject }
  }, [tasks])

  const sortedProjects = useMemo(
    () => [...projects].sort((a, b) => a.order - b.order),
    [projects]
  )

  const smartItems: ReadonlyArray<{
    id: SmartListId
    label: string
    icon: typeof Inbox
    colorClass: string
    count: number
  }> = [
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
          onClick={() => handleSelectSection('tasks')}
          className="flex items-center gap-2.5 text-left"
        >
          <BrandLogo size="sm" />
          <span className="text-sm font-semibold tracking-tight text-foreground">
            tmsg
          </span>
        </button>

        <div className="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon-sm"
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
      <div className="px-3 py-1.5">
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
      {sectionItems.length > 1 && (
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
                    'relative flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[9.5px] leading-tight font-medium tracking-tight transition-colors',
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

      {/* Navigation Lists */}
      <div className="flex-1 space-y-5 overflow-y-auto px-2.5 py-2">
        {/* Smart Lists */}
        <nav className="space-y-0.5">
          {smartItems.map((item) => {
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
        </nav>

        {/* Projects */}
        <div className="space-y-1">
          <div className="flex items-center justify-between px-2.5 py-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t.nav.projects}
            </span>
            <button
              type="button"
              onClick={openCreateProject}
              title={t.nav.newProject}
              aria-label={t.nav.newProject}
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-0.5">
            {sortedProjects.map((project) => {
              const IconComp = PROJECT_ICONS[project.icon]
              const isActive =
                activeSection === 'tasks' &&
                activeView.type === 'project' &&
                activeView.id === project.id
              const taskCount = counts.byProject[project.id] ?? 0
              const showBadge = showSidebarCounts && taskCount > 0

              return (
                <div
                  key={project.id}
                  onContextMenu={(e) => {
                    e.preventDefault()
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
                    onClick={() => handleSelectProject(project.id)}
                    className="density-sidebar-item flex min-w-0 flex-1 items-center gap-2.5 px-2.5 text-left text-[13px] font-medium"
                  >
                    <IconComp
                      className="h-4 w-4 shrink-0"
                      style={{ color: project.color }}
                    />
                    <span className="truncate">{project.name}</span>
                  </button>

                  <div className="flex items-center pr-1.5">
                    {showBadge && (
                      <span className="px-1.5 text-xs tabular-nums text-muted-foreground group-hover:hidden">
                        {taskCount}
                      </span>
                    )}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label={project.name}
                          className={cn(
                            'rounded-md p-1 text-muted-foreground transition-opacity hover:bg-background/60 hover:text-foreground',
                            showBadge
                              ? 'hidden group-hover:inline-flex'
                              : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                          )}
                        >
                          <MoreHorizontal className="h-3.5 w-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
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
      <SyncStatusIndicator onOpenAuth={onNavigate} />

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
            className="text-[10.5px] opacity-75 transition-opacity hover:opacity-100"
          >
            {t.nav.settings}
          </button>
        )}
      </div>

      <ProjectDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        project={editingProject}
      />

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
            <Button
              type="button"
              variant="ghost"
              onClick={() => setProjectToDelete(null)}
            >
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
