import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { AnalyticsView } from '@/components/analytics/AnalyticsView'
import { AuthScreen } from '@/components/auth/AuthScreen'
import { CalendarView } from '@/components/calendar/CalendarView'
import { HabitsView } from '@/components/habits/HabitsView'
import { MobileBottomNav } from '@/components/layout/MobileBottomNav'
import { Sidebar } from '@/components/layout/Sidebar'
import { EisenhowerView } from '@/components/matrix/EisenhowerView'
import { MiniTimerIndicator } from '@/components/pomodoro/MiniTimerIndicator'
import { PomodoroView } from '@/components/pomodoro/PomodoroView'
import { GlobalSearchModal } from '@/components/search/GlobalSearchModal'
import { SettingsModal } from '@/components/settings/SettingsModal'
import { TaskDetailPanel } from '@/components/tasks/TaskDetailPanel'
import { TaskListPanel } from '@/components/tasks/TaskListPanel'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useTranslation } from '@/i18n/useTranslation'
import { getPomodoroModeLabels } from '@/lib/constants'
import { addDaysISO, formatTimerClock, getTodayISO } from '@/lib/date-utils'
import { ensureNotificationPermission } from '@/lib/notifications'
import { matchesShortcut } from '@/lib/shortcuts'
import { bootstrapSync } from '@/lib/sync-bootstrap'
import { startTaskReminderScheduler } from '@/lib/task-reminders'
import { isTauriRuntime, subscribeDesktopQuickAdd } from '@/lib/tauri-runtime'
import { applyAppearanceToDocument } from '@/lib/theme-engine'
import { useFocusStore } from '@/stores/useFocusStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useSyncStore } from '@/stores/useSyncStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type { Priority, Task } from '@/types'

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tagName = target.tagName.toLowerCase()
  if (tagName === 'input' || tagName === 'textarea' || tagName === 'select') {
    return true
  }
  return target.isContentEditable
}

function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    return window.matchMedia('(max-width: 767px)').matches
  })

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches)
    setIsMobile(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  return isMobile
}

export function App() {
  const { t } = useTranslation()
  const tasks = useTaskStore((s) => s.tasks)
  const activeView = useTaskStore((s) => s.activeView)
  const taskLayoutMode = useTaskStore((s) => s.taskLayoutMode)
  const selectedTaskId = useTaskStore((s) => s.selectedTaskId)
  const selectTask = useTaskStore((s) => s.selectTask)
  const activeSection = useTaskStore((s) => s.activeSection)
  const setActiveSection = useTaskStore((s) => s.setActiveSection)
  const setActiveView = useTaskStore((s) => s.setActiveView)
  const setTaskLayoutMode = useTaskStore((s) => s.setTaskLayoutMode)
  const updateTask = useTaskStore((s) => s.updateTask)
  const toggleTaskComplete = useTaskStore((s) => s.toggleTaskComplete)
  const rolloverOverdueTasks = useTaskStore((s) => s.rolloverOverdueTasks)
  const isSearchOpen = useTaskStore((s) => s.isSearchOpen)
  const setSearchOpen = useTaskStore((s) => s.setSearchOpen)
  const isSidebarOpen = useTaskStore((s) => s.isSidebarOpen)
  const setSidebarOpen = useTaskStore((s) => s.setSidebarOpen)

  // Settings & Customization
  const cloudSettings = useSettingsStore((s) => s.cloud)
  const isSettingsOpen = useSettingsStore((s) => s.isSettingsOpen)
  const openSettings = useSettingsStore((s) => s.openSettings)
  const setSettingsOpen = useSettingsStore((s) => s.setSettingsOpen)

  // Auth & offline sync state
  const user = useSyncStore((s) => s.user)
  const authInitialized = useSyncStore((s) => s.authInitialized)
  const localOnlyMode = useSyncStore((s) => s.localOnlyMode)
  const showAuthModal = useSyncStore((s) => s.showAuthModal)
  const setShowAuthModal = useSyncStore((s) => s.setShowAuthModal)

  // Apply appearance & theme engine immediately and listen for OS system theme changes
  useEffect(() => {
    applyAppearanceToDocument(cloudSettings)
    if (cloudSettings.themeMode !== 'system' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyAppearanceToDocument(useSettingsStore.getState().cloud)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [cloudSettings])

  // Apply configured Startup View once on initial mount
  const startupAppliedRef = useRef(false)
  useEffect(() => {
    if (startupAppliedRef.current) return
    startupAppliedRef.current = true
    const { startupView, enabledModules, autoRolloverOverdue } =
      useSettingsStore.getState().cloud

    if (startupView === 'inbox') {
      setActiveView({ type: 'smart', id: 'inbox' })
      setTaskLayoutMode('list')
    } else if (startupView === 'today') {
      setActiveView({ type: 'smart', id: 'today' })
      setTaskLayoutMode('list')
    } else if (startupView === 'kanban') {
      setActiveView({ type: 'smart', id: 'today' })
      setTaskLayoutMode('kanban')
    } else if (startupView === 'calendar' && enabledModules.calendar) {
      setActiveSection('calendar')
    } else if (startupView === 'habits' && enabledModules.habits) {
      setActiveSection('habits')
    }

    if (autoRolloverOverdue) {
      rolloverOverdueTasks()
    }
  }, [setActiveView, setTaskLayoutMode, setActiveSection, rolloverOverdueTasks])

  // Guard active section if user disables that module in Settings
  useEffect(() => {
    if (activeSection === 'tasks') return
    if (!cloudSettings.enabledModules[activeSection]) {
      setActiveSection('tasks')
    }
  }, [activeSection, cloudSettings.enabledModules, setActiveSection])

  // Bootstrap Supabase auth, offline sync queue, and Realtime listeners
  useEffect(() => {
    const cleanup = bootstrapSync()
    return cleanup
  }, [])

  // Global persistent Pomodoro ticker
  const isTimerRunning = useFocusStore((s) => s.isRunning)
  const timerMode = useFocusStore((s) => s.mode)
  const remainingSeconds = useFocusStore((s) => s.remainingSeconds)
  const linkedTaskId = useFocusStore((s) => s.linkedTaskId)
  const tickTimer = useFocusStore((s) => s.tick)

  const linkedTaskTitle = useMemo(
    () => (linkedTaskId ? (tasks.find((item) => item.id === linkedTaskId)?.title ?? null) : null),
    [tasks, linkedTaskId]
  )

  useEffect(() => {
    if (!isTimerRunning) return
    const interval = window.setInterval(() => {
      tickTimer(linkedTaskTitle)
    }, 500)
    return () => window.clearInterval(interval)
  }, [isTimerRunning, linkedTaskTitle, tickTimer])

  // Reflect running timer in document title
  useEffect(() => {
    if (isTimerRunning) {
      const modeShort = getPomodoroModeLabels(timerMode, t).shortLabel
      document.title = `${formatTimerClock(remainingSeconds)} • ${modeShort} — tmsg`
    } else {
      document.title = 'tmsg'
    }
  }, [isTimerRunning, remainingSeconds, timerMode, t])

  const isMobile = useIsMobile()
  const quickAddRef = useRef<HTMLInputElement | null>(null)
  const initialMobileClearedRef = useRef(false)

  useEffect(() => {
    if (isMobile && !initialMobileClearedRef.current) {
      initialMobileClearedRef.current = true
      selectTask(null)
    }
  }, [isMobile, selectTask])

  const isAuthScreenVisible = !authInitialized || showAuthModal || (!user && !localOnlyMode)

  const focusQuickAddInput = useCallback(() => {
    setSearchOpen(false)
    setSidebarOpen(false)
    setSettingsOpen(false)
    if (useTaskStore.getState().activeSection !== 'tasks') {
      setActiveSection('tasks')
    }
    requestAnimationFrame(() => {
      if (quickAddRef.current) {
        quickAddRef.current.focus()
      } else {
        window.setTimeout(() => {
          quickAddRef.current?.focus()
        }, 60)
      }
    })
  }, [setActiveSection, setSearchOpen, setSidebarOpen, setSettingsOpen])

  // Native desktop global shortcut listener (`tmsg://quick-add`)
  useEffect(() => {
    if (isAuthScreenVisible) return
    return subscribeDesktopQuickAdd(focusQuickAddInput)
  }, [isAuthScreenVisible, focusQuickAddInput])

  // Local system notifications for task due times & morning digest
  useEffect(() => {
    if (isTauriRuntime()) {
      void ensureNotificationPermission()
    }
    return startTaskReminderScheduler(() => useTaskStore.getState().tasks)
  }, [])

  // Compute current visible active task list for Vim J/K navigation
  const visibleActiveTasks = useMemo<Task[]>(() => {
    const today = getTodayISO()
    const in7 = addDaysISO(6)
    const sorted = [...tasks].sort((a, b) => a.order - b.order)

    if (activeView.type === 'smart' && activeView.id === 'completed') {
      return sorted.filter((item) => item.is_completed)
    }

    return sorted.filter((item) => {
      if (item.is_completed) return false
      if (activeView.type === 'project') return item.project_id === activeView.id
      if (activeView.id === 'inbox') return item.project_id === null
      if (activeView.id === 'today') return item.due_date !== null && item.due_date <= today
      if (activeView.id === 'next7') return item.due_date !== null && item.due_date <= in7
      return false
    })
  }, [tasks, activeView])

  // Global & Vim-style keyboard shortcuts
  useEffect(() => {
    if (isAuthScreenVisible || isSettingsOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      const sc = cloudSettings.shortcuts
      const mods = cloudSettings.enabledModules

      if (matchesShortcut(e, sc.globalSearch)) {
        e.preventDefault()
        setSearchOpen(!isSearchOpen)
        return
      }

      if (matchesShortcut(e, sc.openSettings)) {
        e.preventDefault()
        openSettings()
        return
      }

      if (matchesShortcut(e, sc.toggleKanban)) {
        e.preventDefault()
        if (activeSection !== 'tasks') setActiveSection('tasks')
        setTaskLayoutMode(taskLayoutMode === 'kanban' ? 'list' : 'kanban')
        return
      }

      if (matchesShortcut(e, sc.goToTasks)) {
        e.preventDefault()
        setActiveSection('tasks')
        return
      }
      if (matchesShortcut(e, sc.goToCalendar) && mods.calendar) {
        e.preventDefault()
        setActiveSection('calendar')
        return
      }
      if (matchesShortcut(e, sc.goToPomodoro) && mods.pomodoro) {
        e.preventDefault()
        setActiveSection('pomodoro')
        return
      }
      if (matchesShortcut(e, sc.goToHabits) && mods.habits) {
        e.preventDefault()
        setActiveSection('habits')
        return
      }
      if (matchesShortcut(e, sc.goToMatrix) && mods.matrix) {
        e.preventDefault()
        setActiveSection('matrix')
        return
      }
      if (matchesShortcut(e, sc.goToAnalytics) && mods.analytics) {
        e.preventDefault()
        setActiveSection('analytics')
        return
      }

      if (isSearchOpen || isEditableElement(e.target)) return

      if (matchesShortcut(e, sc.newTask)) {
        e.preventDefault()
        focusQuickAddInput()
        return
      }

      // Vim-style Task List Navigation (J/K, 1-4 priority, X/Space complete, / search)
      if (cloudSettings.vimModeEnabled && activeSection === 'tasks' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const key = e.key.toLowerCase()
        if (key === '/') {
          e.preventDefault()
          setSearchOpen(true)
          return
        }
        if (key === 'j' || key === 'k') {
          if (visibleActiveTasks.length === 0) return
          e.preventDefault()
          const curIdx = visibleActiveTasks.findIndex((item) => item.id === selectedTaskId)
          const nextIdx =
            key === 'j'
              ? curIdx < 0
                ? 0
                : Math.min(visibleActiveTasks.length - 1, curIdx + 1)
              : curIdx <= 0
                ? 0
                : curIdx - 1
          selectTask(visibleActiveTasks[nextIdx].id)
          return
        }
        if (selectedTaskId && (key === '1' || key === '2' || key === '3' || key === '4')) {
          e.preventDefault()
          const map: Record<string, Priority> = { '1': 3, '2': 2, '3': 1, '4': 0 }
          updateTask(selectedTaskId, { priority: map[key] })
          return
        }
        if (selectedTaskId && (key === 'x' || e.key === ' ')) {
          e.preventDefault()
          toggleTaskComplete(selectedTaskId)
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    isAuthScreenVisible,
    isSettingsOpen,
    isSearchOpen,
    cloudSettings.shortcuts,
    cloudSettings.enabledModules,
    cloudSettings.vimModeEnabled,
    activeSection,
    taskLayoutMode,
    visibleActiveTasks,
    selectedTaskId,
    focusQuickAddInput,
    setSearchOpen,
    openSettings,
    setActiveSection,
    setTaskLayoutMode,
    selectTask,
    updateTask,
    toggleTaskComplete,
  ])

  const selectedTask = useMemo(
    () => tasks.find((item) => item.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId]
  )

  if (!authInitialized) {
    return (
      <div className="flex h-dvh w-full items-center justify-center bg-background text-muted-foreground">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>{t.common.loading}</span>
        </div>
      </div>
    )
  }

  if (showAuthModal) {
    return <AuthScreen onCancel={() => setShowAuthModal(false)} />
  }

  if (!user && !localOnlyMode) {
    return <AuthScreen />
  }

  return (
    <div className="safe-area-app flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground md:flex-row">
      {/* Desktop Column 1: Sidebar */}
      <div className="hidden h-full w-[248px] shrink-0 border-r border-sidebar-border md:block lg:w-[264px]">
        <Sidebar />
      </div>

      {/* Mobile Sidebar Drawer */}
      <Sheet open={isMobile && isSidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent side="left" className="p-0">
          <SheetTitle className="sr-only">{t.nav.projects}</SheetTitle>
          <SheetDescription className="sr-only">{t.nav.tasks}</SheetDescription>
          <Sidebar onNavigate={() => setSidebarOpen(false)} />
        </SheetContent>
      </Sheet>

      {/* Mobile Persistent Mini-Timer Strip */}
      {isMobile && cloudSettings.enabledModules.pomodoro && activeSection !== 'pomodoro' && (
        <MiniTimerIndicator compact />
      )}

      {/* Center Content Area */}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {activeSection === 'tasks' && <TaskListPanel quickAddRef={quickAddRef} />}
        {activeSection === 'calendar' && <CalendarView />}
        {activeSection === 'pomodoro' && <PomodoroView />}
        {activeSection === 'habits' && <HabitsView />}
        {activeSection === 'matrix' && <EisenhowerView />}
        {activeSection === 'analytics' && <AnalyticsView />}
      </main>

      {/* Desktop Column 3: Task Detail Panel (List & Kanban Tasks view) */}
      {activeSection === 'tasks' && (
        <div className="hidden h-full w-[340px] shrink-0 border-l border-border md:block lg:w-[390px] xl:w-[420px]">
          <TaskDetailPanel
            task={selectedTask}
            onClose={selectedTask ? () => selectTask(null) : undefined}
          />
        </div>
      )}

      {/* Mobile Task Detail Drawer */}
      <Sheet
        open={isMobile && activeSection === 'tasks' && selectedTask !== null}
        onOpenChange={(open) => {
          if (!open) selectTask(null)
        }}
      >
        <SheetContent side="bottom" className="h-[88dvh] overflow-hidden p-0">
          <SheetTitle className="sr-only">{t.nav.tasks}</SheetTitle>
          <SheetDescription className="sr-only">{t.tasks.noTaskSelectedHint}</SheetDescription>
          <div className="flex justify-center pt-2 pb-1">
            <div className="h-1 w-10 rounded-full bg-muted-foreground/30" />
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <TaskDetailPanel
              task={selectedTask}
              onClose={() => selectTask(null)}
            />
          </div>
        </SheetContent>
      </Sheet>

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav />

      {/* Global Search Modal */}
      <GlobalSearchModal />

      {/* Deep Settings & Customization Center */}
      <SettingsModal />
    </div>
  )
}

export default App
