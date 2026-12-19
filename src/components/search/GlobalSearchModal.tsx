import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BarChart3,
  Calendar,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Circle,
  Command,
  Download,
  Flame,
  Folder,
  Globe,
  Inbox,
  Kanban,
  LayoutGrid,
  Maximize2,
  Moon,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Timer,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { useIsMobileViewport } from '@/components/ui/responsive-modal'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet'
import { SUPPORTED_LANGUAGES } from '@/i18n'
import { useTranslation } from '@/i18n/useTranslation'
import { exportFullJsonBackup } from '@/lib/backup-utils'
import { PRIORITY_META, PROJECT_ICONS } from '@/lib/constants'
import { formatHumanDate, getTodayISO } from '@/lib/date-utils'
import { parseSmartTaskInput } from '@/lib/smart-parser'
import { syncEngine } from '@/lib/sync-engine'
import { cn } from '@/lib/utils'
import { useFocusStore } from '@/stores/useFocusStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useSyncStore } from '@/stores/useSyncStore'
import type { AppLanguage, Project, Task } from '@/types'

type PaletteGroup = 'commands' | 'navigation' | 'projects' | 'tasks'

type PaletteItem =
  | {
      kind: 'action'
      id: string
      group: 'commands' | 'navigation'
      label: string
      keywords: string
      shortcut?: string
      Icon: typeof Search
      onRun: () => void
    }
  | {
      kind: 'project'
      id: string
      group: 'projects'
      project: Project
      onRun: () => void
    }
  | {
      kind: 'task'
      id: string
      group: 'tasks'
      task: Task
      project: Project | null
      onRun: () => void
    }

interface GlobalSearchModalProps {
  onRequestQuickAdd?: () => void
}

export function GlobalSearchModal({ onRequestQuickAdd }: GlobalSearchModalProps) {
  const { t, language } = useTranslation()
  const isMobile = useIsMobileViewport()

  const open = useUiStore((s) => s.isSearchOpen)
  const setOpen = useUiStore((s) => s.setSearchOpen)
  const tasks = useTaskStore((s) => s.tasks)
  const projects = useTaskStore((s) => s.projects)
  const taskLayoutMode = useUiStore((s) => s.taskLayoutMode)
  const addTask = useTaskStore((s) => s.addTask)
  const setActiveView = useUiStore((s) => s.setActiveView)
  const setTaskLayoutMode = useUiStore((s) => s.setTaskLayoutMode)
  const selectTask = useUiStore((s) => s.selectTask)
  const setActiveSection = useUiStore((s) => s.setActiveSection)
  const toggleZenMode = useUiStore((s) => s.toggleZenMode)
  const setMobileQuickAddOpen = useUiStore((s) => s.setMobileQuickAddOpen)

  const cloud = useSettingsStore((s) => s.cloud)
  const updateCloudSettings = useSettingsStore((s) => s.updateCloudSettings)
  const openSettings = useSettingsStore((s) => s.openSettings)

  const timerRunning = useFocusStore((s) => s.isRunning)
  const toggleTimer = useFocusStore((s) => s.toggleTimer)
  const user = useSyncStore((s) => s.user)

  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>()
    for (const p of projects) map.set(p.id, p)
    return map
  }, [projects])

  const closeAndRun = (fn: () => void) => {
    setOpen(false)
    fn()
  }

  const allActionItems = useMemo<PaletteItem[]>(() => {
    const sc = cloud.shortcuts
    const mods = cloud.enabledModules

    const cmds: PaletteItem[] = [
      {
        kind: 'action',
        id: 'cmd-new-task',
        group: 'commands',
        label: t.commandPalette.createTaskCmd,
        keywords: 'new task add create новая задача добавить',
        shortcut: sc.newTask,
        Icon: Plus,
        onRun: () =>
          closeAndRun(() => {
            if (isMobile) {
              setMobileQuickAddOpen(true)
            } else {
              onRequestQuickAdd?.()
            }
          }),
      },
      {
        kind: 'action',
        id: 'cmd-zen',
        group: 'commands',
        label: t.commandPalette.toggleZenCmd,
        keywords: 'zen focus distraction free фокус дзен скрыть сайдбар',
        shortcut: sc.toggleZen,
        Icon: Maximize2,
        onRun: () => closeAndRun(() => toggleZenMode()),
      },
      {
        kind: 'action',
        id: 'cmd-kanban',
        group: 'commands',
        label: `${t.tasks.listView} / ${t.tasks.kanbanView}`,
        keywords: 'kanban board list канбан доска список',
        shortcut: sc.toggleKanban,
        Icon: Kanban,
        onRun: () =>
          closeAndRun(() => {
            setActiveSection('tasks')
            setTaskLayoutMode(taskLayoutMode === 'kanban' ? 'list' : 'kanban')
          }),
      },
    ]

    if (mods.pomodoro) {
      cmds.push({
        kind: 'action',
        id: 'cmd-pomodoro-toggle',
        group: 'commands',
        label: timerRunning
          ? t.commandPalette.pauseFocusCmd
          : t.commandPalette.startFocusCmd,
        keywords: 'pomodoro focus timer start pause помодоро таймер старт пауза',
        Icon: timerRunning ? Pause : Play,
        onRun: () =>
          closeAndRun(() => {
            toggleTimer()
          }),
      })
    }

    cmds.push(
      {
        kind: 'action',
        id: 'cmd-theme-dark',
        group: 'commands',
        label: t.commandPalette.themeDarkCmd,
        keywords: 'theme dark mode тема темная тёмная',
        Icon: Moon,
        onRun: () => closeAndRun(() => updateCloudSettings({ themeMode: 'dark' })),
      },
      {
        kind: 'action',
        id: 'cmd-theme-amoled',
        group: 'commands',
        label: t.commandPalette.themeAmoledCmd,
        keywords: 'theme amoled oled black pitch тема черная чёрная',
        Icon: Moon,
        onRun: () => closeAndRun(() => updateCloudSettings({ themeMode: 'amoled' })),
      },
      {
        kind: 'action',
        id: 'cmd-theme-light',
        group: 'commands',
        label: t.commandPalette.themeLightCmd,
        keywords: 'theme light mode тема светлая',
        Icon: Sun,
        onRun: () => closeAndRun(() => updateCloudSettings({ themeMode: 'light' })),
      },
      {
        kind: 'action',
        id: 'cmd-export-json',
        group: 'commands',
        label: t.commandPalette.exportBackupCmd,
        keywords: 'export backup json download бэкап экспорт сохранить',
        Icon: Download,
        onRun: () => closeAndRun(() => exportFullJsonBackup()),
      },
      {
        kind: 'action',
        id: 'cmd-settings',
        group: 'commands',
        label: t.nav.settings,
        keywords: 'settings preferences config настройки параметры',
        shortcut: sc.openSettings,
        Icon: Settings,
        onRun: () => closeAndRun(() => openSettings()),
      }
    )

    if (user) {
      cmds.push({
        kind: 'action',
        id: 'cmd-sync',
        group: 'commands',
        label: t.commandPalette.syncNowCmd,
        keywords: 'sync cloud refresh supabase синхронизация облако',
        Icon: RefreshCw,
        onRun: () => closeAndRun(() => void syncEngine.syncNow()),
      })
    }

    for (const lang of SUPPORTED_LANGUAGES) {
      if (lang.code === language) continue
      cmds.push({
        kind: 'action',
        id: `cmd-lang-${lang.code}`,
        group: 'commands',
        label: t.commandPalette.switchLangCmd.replace('{lang}', lang.nativeName),
        keywords: `language locale язык ${lang.code} ${lang.nativeName.toLowerCase()}`,
        Icon: Globe,
        onRun: () =>
          closeAndRun(() => updateCloudSettings({ language: lang.code as AppLanguage })),
      })
    }

    const navs: PaletteItem[] = [
      {
        kind: 'action',
        id: 'nav-today',
        group: 'navigation',
        label: `${t.nav.tasks}: ${t.nav.today}`,
        keywords: 'today tasks сегодня задачи',
        shortcut: sc.goToTasks,
        Icon: Sun,
        onRun: () => closeAndRun(() => setActiveView({ type: 'smart', id: 'today' })),
      },
      {
        kind: 'action',
        id: 'nav-inbox',
        group: 'navigation',
        label: `${t.nav.tasks}: ${t.nav.inbox}`,
        keywords: 'inbox tasks входящие',
        Icon: Inbox,
        onRun: () => closeAndRun(() => setActiveView({ type: 'smart', id: 'inbox' })),
      },
      {
        kind: 'action',
        id: 'nav-next7',
        group: 'navigation',
        label: `${t.nav.tasks}: ${t.nav.next7}`,
        keywords: 'next 7 days week неделя 7 дней',
        Icon: CalendarDays,
        onRun: () => closeAndRun(() => setActiveView({ type: 'smart', id: 'next7' })),
      },
      {
        kind: 'action',
        id: 'nav-completed',
        group: 'navigation',
        label: `${t.nav.tasks}: ${t.nav.completed}`,
        keywords: 'completed done архив выполненные',
        Icon: CheckSquare,
        onRun: () => closeAndRun(() => setActiveView({ type: 'smart', id: 'completed' })),
      },
    ]

    if (mods.calendar) {
      navs.push({
        kind: 'action',
        id: 'nav-calendar',
        group: 'navigation',
        label: t.nav.calendar,
        keywords: 'calendar schedule timeline календарь расписание',
        shortcut: sc.goToCalendar,
        Icon: Calendar,
        onRun: () => closeAndRun(() => setActiveSection('calendar')),
      })
    }
    if (mods.pomodoro) {
      navs.push({
        kind: 'action',
        id: 'nav-pomodoro',
        group: 'navigation',
        label: t.nav.pomodoro,
        keywords: 'pomodoro focus timer помодоро фокус',
        shortcut: sc.goToPomodoro,
        Icon: Timer,
        onRun: () => closeAndRun(() => setActiveSection('pomodoro')),
      })
    }
    if (mods.habits) {
      navs.push({
        kind: 'action',
        id: 'nav-habits',
        group: 'navigation',
        label: t.nav.habits,
        keywords: 'habits streak tracker привычки трекер',
        shortcut: sc.goToHabits,
        Icon: Flame,
        onRun: () => closeAndRun(() => setActiveSection('habits')),
      })
    }
    if (mods.matrix) {
      navs.push({
        kind: 'action',
        id: 'nav-matrix',
        group: 'navigation',
        label: t.matrix.title,
        keywords: 'matrix eisenhower quadrants матрица эйзенхауэра',
        shortcut: sc.goToMatrix,
        Icon: LayoutGrid,
        onRun: () => closeAndRun(() => setActiveSection('matrix')),
      })
    }
    if (mods.analytics) {
      navs.push({
        kind: 'action',
        id: 'nav-analytics',
        group: 'navigation',
        label: t.nav.analytics,
        keywords: 'analytics stats heatmap аналитика статистика графики',
        shortcut: sc.goToAnalytics,
        Icon: BarChart3,
        onRun: () => closeAndRun(() => setActiveSection('analytics')),
      })
    }

    return [...cmds, ...navs]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    cloud.shortcuts,
    cloud.enabledModules,
    isMobile,
    language,
    t,
    taskLayoutMode,
    timerRunning,
    user,
  ])

  const results = useMemo<PaletteItem[]>(() => {
    const trimmed = query.trim()
    const q = trimmed.replace(/^>\s*/, '').toLowerCase()
    const commandOnly = trimmed.startsWith('>')
    const items: PaletteItem[] = []

    const matchedActions = allActionItems.filter((item) => {
      if (item.kind !== 'action') return false
      if (!q) {
        return !item.id.startsWith('cmd-lang-')
      }
      return (
        item.label.toLowerCase().includes(q) || item.keywords.toLowerCase().includes(q)
      )
    })

    if (!q) {
      items.push(...matchedActions.filter((i) => i.group === 'commands').slice(0, 6))
      items.push(...matchedActions.filter((i) => i.group === 'navigation').slice(0, 5))
    } else {
      items.push(...matchedActions.slice(0, 10))
    }

    if (!commandOnly) {
      const matchedProjects = projects.filter((p) =>
        q ? p.name.toLowerCase().includes(q) : true
      )
      for (const project of matchedProjects.slice(0, q ? 5 : 3)) {
        items.push({
          kind: 'project',
          id: `proj-${project.id}`,
          group: 'projects',
          project,
          onRun: () =>
            closeAndRun(() => {
              setActiveSection('tasks')
              setActiveView({ type: 'project', id: project.id })
            }),
        })
      }

      const matchedTasks = tasks
        .filter((task) => {
          if (!q) return !task.is_completed
          const projName = task.project_id ? (projectMap.get(task.project_id)?.name ?? '') : ''
          return (
            task.title.toLowerCase().includes(q) ||
            task.description_md.toLowerCase().includes(q) ||
            task.tags.some((tag) => tag.toLowerCase().includes(q)) ||
            projName.toLowerCase().includes(q)
          )
        })
        .sort((a, b) => {
          if (a.is_completed !== b.is_completed) return a.is_completed ? 1 : -1
          return a.order - b.order
        })

      for (const task of matchedTasks.slice(0, q ? 12 : 6)) {
        const proj = task.project_id ? (projectMap.get(task.project_id) ?? null) : null
        items.push({
          kind: 'task',
          id: `task-${task.id}`,
          group: 'tasks',
          task,
          project: proj,
          onRun: () =>
            closeAndRun(() => {
              setActiveSection('tasks')
              if (task.is_completed) {
                setActiveView({ type: 'smart', id: 'completed' })
              } else if (task.project_id) {
                setActiveView({ type: 'project', id: task.project_id })
              } else {
                setActiveView({ type: 'smart', id: 'inbox' })
              }
              selectTask(task.id)
            }),
        })
      }

      if (trimmed.length >= 2) {
        items.push({
          kind: 'action',
          id: 'cmd-quick-create-inline',
          group: 'commands',
          label: t.commandPalette.createTaskFromQuery.replace('{query}', trimmed),
          keywords: trimmed,
          Icon: Plus,
          onRun: () =>
            closeAndRun(() => {
              const parsed = cloud.enableNlp
                ? parseSmartTaskInput(trimmed, projects)
                : null
              addTask({
                title: parsed ? parsed.title : trimmed,
                project_id: parsed?.project_id ?? cloud.defaultProjectId,
                due_date:
                  parsed?.due_date ??
                  (cloud.defaultDueDate === 'today' ? getTodayISO() : null),
                due_time: parsed?.due_time ?? null,
                priority: parsed?.priority ?? cloud.defaultPriority,
                tags: parsed?.tags ?? [],
              })
            }),
        })
      }
    }

    return items
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    query,
    allActionItems,
    projects,
    tasks,
    projectMap,
    t,
    cloud.enableNlp,
    cloud.defaultProjectId,
    cloud.defaultDueDate,
    cloud.defaultPriority,
  ])

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setQuery('')
      setActiveIndex(0)
    }
    setOpen(nextOpen)
  }

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      setQuery('')
      setActiveIndex(0)
      inputRef.current?.focus()
    }, 15)
    return () => window.clearTimeout(timer)
  }, [open])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (results.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (prev + 1) % results.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) => (prev - 1 + results.length) % results.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const selected = results[activeIndex]
      if (selected) selected.onRun()
    }
  }

  const groupHeading = (group: PaletteGroup): string => {
    switch (group) {
      case 'commands':
        return t.commandPalette.groupCommands
      case 'navigation':
        return t.commandPalette.groupNavigation
      case 'projects':
        return t.nav.projects
      case 'tasks':
        return t.commandPalette.groupTasks
    }
  }

  const renderRow = (item: PaletteItem, idx: number, isActive: boolean) => {
    if (item.kind === 'action') {
      return (
        <button
          type="button"
          onMouseEnter={() => setActiveIndex(idx)}
          onClick={item.onRun}
          className={cn(
            'flex min-h-[36px] w-full items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-xs transition-colors',
            isActive ? 'bg-accent text-foreground' : 'text-foreground/85'
          )}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <item.Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="truncate font-medium">{item.label}</span>
          </span>
          {item.shortcut && (
            <kbd className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              {item.shortcut}
            </kbd>
          )}
        </button>
      )
    }

    if (item.kind === 'project') {
      const ProjIcon = PROJECT_ICONS[item.project.icon] ?? Folder
      return (
        <button
          type="button"
          onMouseEnter={() => setActiveIndex(idx)}
          onClick={item.onRun}
          className={cn(
            'flex min-h-[36px] w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-xs transition-colors',
            isActive ? 'bg-accent text-foreground' : 'text-foreground/85'
          )}
        >
          <span className="flex items-center gap-2.5 truncate">
            <ProjIcon
              className="h-4 w-4 shrink-0"
              style={{ color: item.project.color }}
            />
            <span className="truncate font-medium">{item.project.name}</span>
          </span>
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {t.search.projectBadge}
          </span>
        </button>
      )
    }

    const { task, project } = item
    const prio = PRIORITY_META[task.priority]
    return (
      <button
        type="button"
        onMouseEnter={() => setActiveIndex(idx)}
        onClick={item.onRun}
        className={cn(
          'flex min-h-[38px] w-full items-center justify-between gap-3 rounded-lg px-3 py-1.5 text-left transition-colors',
          isActive ? 'bg-accent text-foreground' : 'text-foreground/85'
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {task.is_completed ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
          ) : (
            <Circle
              className="h-4 w-4 shrink-0"
              style={{ color: prio.dotColor }}
            />
          )}
          <div className="min-w-0">
            <p
              className={cn(
                'truncate text-xs font-medium',
                task.is_completed && 'text-muted-foreground line-through'
              )}
            >
              {task.title}
            </p>
            {(task.tags.length > 0 || project) && (
              <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                {project && (
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: project.color }}
                    />
                    {project.name}
                  </span>
                )}
                {task.tags.slice(0, 3).map((tag) => (
                  <span key={tag}>#{tag}</span>
                ))}
              </div>
            )}
          </div>
        </div>

        {task.due_date && (
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
            <Calendar className="h-3 w-3" />
            {formatHumanDate(task.due_date, language)}
          </span>
        )}
      </button>
    )
  }

  const paletteBody = (
    <>
      <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
        <Command className="h-4 w-4 shrink-0 text-primary" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActiveIndex(0)
          }}
          onKeyDown={handleKeyDown}
          placeholder={t.commandPalette.placeholder}
          className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
        <kbd className="hidden rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
          ESC
        </kbd>
      </div>

      <div className="max-h-[55dvh] overflow-y-auto p-2 sm:max-h-[400px]">
        {results.length === 0 ? (
          <EmptyState
            variant="search"
            compact
            title={`${t.search.noResults} «${query}»`}
            actions={
              query.trim() ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setQuery('')}
                  className="h-7 text-xs"
                >
                  {t.search.clearSearchAction}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-0.5">
            {results.map((item, idx) => {
              const isActive = idx === activeIndex
              const prevGroup = idx > 0 ? results[idx - 1]?.group : null
              const showGroupLabel = item.group !== prevGroup

              return (
                <div key={item.id}>
                  {showGroupLabel && (
                    <div className="px-2.5 pt-2 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {groupHeading(item.group)}
                    </div>
                  )}
                  {renderRow(item, idx, isActive)}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-border bg-muted/35 px-4 py-2 text-[11px] text-muted-foreground">
        <span>{t.search.footerNav}</span>
        <span>
          {results.length} {t.search.resultsCount}
        </span>
      </div>
    </>
  )

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetContent
          side="bottom"
          showHandle
          onSwipeClose={() => handleOpenChange(false)}
          className="overflow-hidden p-0 pb-[env(safe-area-inset-bottom)]"
        >
          <SheetTitle className="sr-only">{t.common.search}</SheetTitle>
          <SheetDescription className="sr-only">
            {t.commandPalette.placeholder}
          </SheetDescription>
          {paletteBody}
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        hideClose
        className="top-[14%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
      >
        <DialogTitle className="sr-only">{t.common.search}</DialogTitle>
        <DialogDescription className="sr-only">
          {t.commandPalette.placeholder}
        </DialogDescription>
        {paletteBody}
      </DialogContent>
    </Dialog>
  )
}
