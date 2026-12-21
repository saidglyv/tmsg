import { PhoneDrawer } from './components/layout/PhoneDrawer'
import { PhonePage } from './components/layout/PhonePage'
import { FloatingTimer, useFocusSharing } from '@/components/pomodoro/TimerTools'
import { useBackdrop } from '@/components/settings/Backdrop'
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog'
import { TaskDeletionDialog } from '@/components/tasks/TaskDeletionDialog'
import { selectTaskView } from '@/lib/task-domain'
import { useTodayISO } from '@/hooks/useTodayISO'
import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { lazy, Suspense, useLayoutEffect, useCallback, useEffect, useMemo, useRef } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { Minimize2 } from 'lucide-react'
import { AuthScreen } from '@/components/auth/AuthScreen'
import { AppSplashScreen } from '@/components/layout/AppSplashScreen'
import { MobileBottomNav } from '@/components/layout/MobileBottomNav'
import { MobileQuickAddSheet } from '@/components/layout/MobileQuickAddSheet'
import { Sidebar } from '@/components/layout/Sidebar'
import { UpdateBanner } from '@/components/layout/UpdateBanner'
import { Onboarding } from '@/components/onboarding/Onboarding'
import { MiniTimerIndicator } from '@/components/pomodoro/MiniTimerIndicator'
import { GlobalSearchModal } from '@/components/search/GlobalSearchModal'
import { TaskDetailPanel } from '@/components/tasks/TaskDetailPanel'
import { TaskListPanel } from '@/components/tasks/TaskListPanel'
import { GlobalContextMenu } from '@/components/ui/global-context-menu'
import { useIsMobileViewport } from '@/components/ui/responsive-modal'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { UndoToast } from '@/components/ui/undo-toast'
import { useTranslation } from '@/i18n/useTranslation'
import { getPomodoroModeLabels } from '@/lib/constants'
import { formatTimerClock } from '@/lib/date-utils'
import { ensureNotificationPermission } from '@/lib/notifications'
import { goBackInOnboarding, initializeOnboarding } from '@/lib/onboarding'
import { matchesShortcut } from '@/lib/shortcuts'
import { bootstrapSync } from '@/lib/sync-bootstrap'
import { useCalendarFeeds } from '@/lib/calendar-feeds'
import { useAndroid, useDeviceAppearance } from '@/lib/android'
import { startTaskReminderScheduler } from '@/lib/task-reminders'
import { isTauriRuntime, subscribeDesktopQuickAdd } from '@/lib/tauri-runtime'
import { applyAppearanceToDocument } from '@/lib/theme-engine'
import { useUpdateStore } from '@/lib/update-checker'
import { useBackNavigation } from '@/lib/use-back-navigation'
import { useShouldReduceMotion } from '@/lib/use-reduced-motion'
import { useContextMenuStore } from '@/stores/useContextMenuStore'
import { useFocusStore } from '@/stores/useFocusStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useSyncStore } from '@/stores/useSyncStore'
import { useUndoStore } from '@/stores/useUndoStore'
import type { Priority } from '@/types'

const AnalyticsView = lazy(() =>
  import('@/components/analytics/AnalyticsView').then((m) => ({ default: m.AnalyticsView }))
)
const CalendarView = lazy(() =>
  import('@/components/calendar/CalendarView').then((m) => ({ default: m.CalendarView }))
)
const HabitsView = lazy(() =>
  import('@/components/habits/HabitsView').then((m) => ({ default: m.HabitsView }))
)
const EisenhowerView = lazy(() =>
  import('@/components/matrix/EisenhowerView').then((m) => ({ default: m.EisenhowerView }))
)
const PomodoroView = lazy(() =>
  import('@/components/pomodoro/PomodoroView').then((m) => ({ default: m.PomodoroView }))
)
const SettingsModal = lazy(() =>
  import('@/components/settings/SettingsModal').then((m) => ({ default: m.SettingsModal }))
)
const CountdownView = lazy(() =>
  import('@/components/CountdownView').then((m) => ({ default: m.CountdownView }))
)

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tagName = target.tagName.toLowerCase()
  if (tagName === 'input' || tagName === 'textarea' || tagName === 'select') {
    return true
  }
  return target.isContentEditable
}

export function App() {
  const { t } = useTranslation()
  const reduceMotion = useShouldReduceMotion()
  const isMobile = useIsMobileViewport()
  const isCompactDetail = useIsMobileViewport(1023)

  const tasks = useTaskStore((s) => s.tasks)
  const activeView = useUiStore((s) => s.activeView)
  const taskLayoutMode = useUiStore((s) => s.taskLayoutMode)
  const selectedTaskId = useUiStore((s) => s.selectedTaskId)
  const selectedTaskIds = useUiStore((s) => s.selectedTaskIds)
  const selectTask = useUiStore((s) => s.selectTask)
  const clearTaskSelection = useUiStore((s) => s.clearTaskSelection)
  const activeSection = useUiStore((s) => s.activeSection)
  const setActiveSection = useUiStore((s) => s.setActiveSection)
  const setActiveView = useUiStore((s) => s.setActiveView)
  const setTaskLayoutMode = useUiStore((s) => s.setTaskLayoutMode)
  const updateTask = useTaskStore((s) => s.updateTask)
  const toggleTaskComplete = useTaskStore((s) => s.toggleTaskComplete)
  const rolloverOverdueTasks = useTaskStore((s) => s.rolloverOverdueTasks)
  const isSearchOpen = useUiStore((s) => s.isSearchOpen)
  const setSearchOpen = useUiStore((s) => s.setSearchOpen)
  const isSidebarOpen = useUiStore((s) => s.isSidebarOpen)
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen)
  const isZenMode = useUiStore((s) => s.isZenMode)
  const setZenMode = useUiStore((s) => s.setZenMode)
  const toggleZenMode = useUiStore((s) => s.toggleZenMode)
  const isMobileQuickAddOpen = useUiStore((s) => s.isMobileQuickAddOpen)
  const setMobileQuickAddOpen = useUiStore((s) => s.setMobileQuickAddOpen)
  const isMobileMoreOpen = useUiStore((s) => s.isMobileMoreOpen)
  const setMobileMoreOpen = useUiStore((s) => s.setMobileMoreOpen)
  const hasHydrated = useTaskStore((s) => s.hasHydrated)

  const cloudSettings = useSettingsStore((s) => s.cloud)
  const onboardingCompleted = useSettingsStore((s) => s.local.onboardingCompleted)
  const onboardingStep = useSettingsStore((s) => s.onboardingStep)
  const isSettingsOpen = useSettingsStore((s) => s.isSettingsOpen)
  const openSettings = useSettingsStore((s) => s.openSettings)
  const setSettingsOpen = useSettingsStore((s) => s.setSettingsOpen)

  const user = useSyncStore((s) => s.user)
  const authInitialized = useSyncStore((s) => s.authInitialized)
  const localOnlyMode = useSyncStore((s) => s.localOnlyMode)
  const showAuthModal = useSyncStore((s) => s.showAuthModal)
  const setShowAuthModal = useSyncStore((s) => s.setShowAuthModal)

  const contextMenuTarget = useContextMenuStore((s) => s.target)
  const closeContextMenu = useContextMenuStore((s) => s.closeMenu)
  const triggerUndo = useUndoStore((s) => s.triggerUndo)
  const checkForUpdates = useUpdateStore((s) => s.checkForUpdates)

  const deviceAccent = useDeviceAppearance((s) => s.accent)
  useLayoutEffect(() => {
    const appearance =
      cloudSettings.mobile.systemAccent && deviceAccent
        ? { ...cloudSettings, accentColor: deviceAccent }
        : cloudSettings
    applyAppearanceToDocument(appearance)
    if (cloudSettings.themeMode !== 'system' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyAppearanceToDocument(appearance)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [cloudSettings, deviceAccent])

  const startupAppliedRef = useRef(false)
  useEffect(() => {
    if (!authInitialized || !hasHydrated || startupAppliedRef.current) return
    startupAppliedRef.current = true
    initializeOnboarding()
    const { startupView, enabledModules, autoRolloverOverdue } = useSettingsStore.getState().cloud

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
  }, [
    authInitialized,
    hasHydrated,
    setActiveView,
    setTaskLayoutMode,
    setActiveSection,
    rolloverOverdueTasks,
  ])

  useEffect(() => {
    if (activeSection === 'tasks' || activeSection === 'countdown') return
    if (!cloudSettings.enabledModules[activeSection]) {
      setActiveSection('tasks')
    }
  }, [activeSection, cloudSettings.enabledModules, setActiveSection])

  useEffect(() => {
    return bootstrapSync()
  }, [])

  // Unobtrusive daily release check (no-ops offline or if checked within 24h)
  useEffect(() => {
    if (!authInitialized || localOnlyMode || !user) return
    const timer = window.setTimeout(() => {
      void checkForUpdates({ manual: false })
    }, 2500)
    return () => window.clearTimeout(timer)
  }, [authInitialized, localOnlyMode, user, checkForUpdates])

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
    if (!authInitialized || !isTimerRunning) return
    const interval = window.setInterval(() => {
      tickTimer(linkedTaskTitle)
    }, 500)
    return () => window.clearInterval(interval)
  }, [authInitialized, isTimerRunning, linkedTaskTitle, tickTimer])

  useEffect(() => {
    if (isTimerRunning) {
      const modeShort = getPomodoroModeLabels(timerMode, t).shortLabel
      document.title = `${formatTimerClock(remainingSeconds)} • ${modeShort} — tmsg`
    } else {
      document.title = 'tmsg'
    }
  }, [isTimerRunning, remainingSeconds, timerMode, t])

  const quickAddRef = useRef<HTMLInputElement | null>(null)
  const initialMobileClearedRef = useRef(false)

  useEffect(() => {
    if (isMobile && !initialMobileClearedRef.current) {
      initialMobileClearedRef.current = true
      selectTask(null)
    }
  }, [isMobile, selectTask])

  const step = onboardingStep === 'email' && user ? 'modules' : onboardingStep
  const initializing = !authInitialized || !hasHydrated || (!onboardingCompleted && !step)
  const workspaceHidden = initializing || !!step || showAuthModal || (!user && !localOnlyMode)

  useEffect(() => {
    const viewport = window.visualViewport
    const update = () => {
      const style = document.documentElement.style
      if (viewport) {
        style.setProperty(
          '--keyboard-offset',
          Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px'
        )
        style.setProperty('--keyboard-height', viewport.height + 'px')
      }
      const [top, bottom, ime] = (window as Window & { tmsgInsets?: number[] }).tmsgInsets ?? []
      if (top === undefined) return
      style.setProperty('--inset-t', top + 'px')
      style.setProperty('--inset-b', bottom + 'px')
      style.setProperty('--ime', ime + 'px')
    }
    viewport?.addEventListener('resize', update)
    viewport?.addEventListener('scroll', update)
    window.addEventListener('tmsg-insets', update)
    update()
    return () => {
      viewport?.removeEventListener('resize', update)
      viewport?.removeEventListener('scroll', update)
      window.removeEventListener('tmsg-insets', update)
    }
  }, [])

  useBackdrop(workspaceHidden ? null : (user?.id ?? 'local'))
  useCalendarFeeds(initializing || step ? null : (user?.id ?? (localOnlyMode ? 'local' : null)))
  useFocusSharing(!workspaceHidden && !initializing && !step)
  useAndroid(user?.id ?? (localOnlyMode ? 'local' : null), !initializing && !step)
  const focusQuickAddInput = useCallback(() => {
    setSearchOpen(false)
    setSidebarOpen(false)
    setSettingsOpen(false)
    setMobileMoreOpen(false)
    if (isMobile) {
      setMobileQuickAddOpen(true)
      return
    }
    if (useUiStore.getState().activeSection !== 'tasks') {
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
  }, [
    isMobile,
    setActiveSection,
    setMobileMoreOpen,
    setMobileQuickAddOpen,
    setSearchOpen,
    setSidebarOpen,
    setSettingsOpen,
  ])

  useEffect(() => {
    if (workspaceHidden) return
    return subscribeDesktopQuickAdd(focusQuickAddInput)
  }, [workspaceHidden, focusQuickAddInput])

  useEffect(() => {
    if (workspaceHidden) return
    if (isTauriRuntime()) {
      void ensureNotificationPermission()
    }
    return startTaskReminderScheduler(() => useTaskStore.getState().tasks)
  }, [workspaceHidden, user?.id])

  const selectedTask = useMemo(
    () => tasks.find((item) => item.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId]
  )

  // Base routes, after the last registered overlay has been dismissed.
  const hasBackLayer = step
    ? step !== 'welcome' || !!onboardingCompleted
    : showAuthModal ||
      (!workspaceHidden &&
        (contextMenuTarget !== null ||
          isSearchOpen ||
          isMobileQuickAddOpen ||
          isMobileMoreOpen ||
          isSettingsOpen ||
          isSidebarOpen ||
          (isMobile && activeSection === 'tasks' && selectedTask !== null) ||
          selectedTaskIds.length > 0 ||
          isZenMode ||
          (isMobile && activeSection !== 'tasks')))

  useBackNavigation(hasBackLayer, () => {
    if (step) return goBackInOnboarding(step)
    if (showAuthModal) {
      setShowAuthModal(false)
      return true
    }
    if (workspaceHidden) return false
    if (contextMenuTarget !== null) {
      closeContextMenu()
      return true
    }
    if (isSearchOpen) {
      setSearchOpen(false)
      return true
    }
    if (isMobileQuickAddOpen) {
      setMobileQuickAddOpen(false)
      return true
    }
    if (isMobileMoreOpen) {
      setMobileMoreOpen(false)
      return true
    }
    if (isSettingsOpen) {
      setSettingsOpen(false)
      return true
    }
    if (isSidebarOpen) {
      setSidebarOpen(false)
      return true
    }
    if (isMobile && activeSection === 'tasks' && selectedTask !== null) {
      selectTask(null)
      return true
    }
    if (selectedTaskIds.length > 0) {
      clearTaskSelection()
      return true
    }
    if (isZenMode) {
      setZenMode(false)
      return true
    }
    if (isMobile && activeSection !== 'tasks') {
      setActiveSection('tasks')
      return true
    }
    return false
  })

  const todayISO = useTodayISO()
  const { visibleTasks: visibleActiveTasks } = useMemo(
    () => selectTaskView(tasks, activeView, todayISO, cloudSettings.mobile),
    [tasks, activeView, todayISO, cloudSettings.mobile]
  )

  useEffect(() => {
    if (workspaceHidden || isSettingsOpen || isMobile) return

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

      if (e.key === 'Escape' && selectedTaskIds.length > 0 && !isSearchOpen) {
        e.preventDefault()
        clearTaskSelection()
        return
      }

      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'z' &&
        !isEditableElement(e.target)
      ) {
        if (triggerUndo()) {
          e.preventDefault()
          return
        }
      }

      if (isSearchOpen || isEditableElement(e.target)) return

      if (matchesShortcut(e, sc.toggleZen)) {
        e.preventDefault()
        toggleZenMode()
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

      if (matchesShortcut(e, sc.newTask)) {
        e.preventDefault()
        focusQuickAddInput()
        return
      }

      if (
        cloudSettings.vimModeEnabled &&
        activeSection === 'tasks' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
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
    workspaceHidden,
    isSettingsOpen,
    isSearchOpen,
    selectedTaskIds.length,
    isMobile,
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
    clearTaskSelection,
    triggerUndo,
    toggleZenMode,
    setActiveSection,
    setTaskLayoutMode,
    selectTask,
    updateTask,
    toggleTaskComplete,
  ])

  if (initializing) {
    return <AppSplashScreen label={t.common.loading} />
  }

  if (step) {
    return (
      <MotionConfig reducedMotion={reduceMotion ? 'always' : 'never'}>
        <Onboarding key={user?.id ?? 'local'} step={step} />
      </MotionConfig>
    )
  }

  if (showAuthModal) {
    return <AuthScreen onCancel={() => setShowAuthModal(false)} />
  }

  if (!user && !localOnlyMode) {
    return <AuthScreen />
  }

  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'never'}>
      <div className="safe-area-app flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground md:flex-row">
        {/* Desktop Column 1: Sidebar (collapses smoothly in Zen Mode) */}
        <AnimatePresence initial={false}>
          {!isMobile && !isZenMode && (
            <motion.div
              key="desktop-sidebar"
              initial={reduceMotion ? false : { width: 0, opacity: 0 }}
              animate={{ width: 256, opacity: 1 }}
              exit={reduceMotion ? { width: 0 } : { width: 0, opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="hidden h-full shrink-0 overflow-hidden border-r border-sidebar-border md:block"
            >
              <div className="h-full w-[256px]">
                <Sidebar />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {isMobile && <PhoneDrawer />}
        {/* Mobile Persistent Mini-Timer Strip */}
        {isTimerRunning && cloudSettings.mobile.floating && activeSection !== 'pomodoro' && (
          <FloatingTimer />
        )}
        {isMobile &&
          !(isTimerRunning && cloudSettings.mobile.floating) &&
          cloudSettings.enabledModules.pomodoro &&
          activeSection !== 'pomodoro' && <MiniTimerIndicator compact />}

        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <UpdateBanner />

          {isZenMode && (
            <button
              type="button"
              onClick={() => setZenMode(false)}
              title={`${t.nav.exitZen} (${cloudSettings.shortcuts.toggleZen})`}
              className="fixed bottom-4 left-4 z-30 hidden items-center gap-1.5 rounded-lg border border-border bg-popover/95 px-2.5 py-1.5 text-xs font-medium text-foreground shadow-md backdrop-blur-sm transition-colors hover:bg-accent md:inline-flex"
            >
              <Minimize2 className="h-3.5 w-3.5 text-primary" />
              <span>{t.nav.exitZen}</span>
            </button>
          )}

          <AnimatePresence mode={isMobile ? 'popLayout' : 'wait'} initial={false}>
            <motion.div
              key={activeSection}
              initial={reduceMotion ? false : { opacity: 0, y: isMobile ? 0 : 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={
                reduceMotion
                  ? { opacity: 0 }
                  : {
                      opacity: 0,
                      y: isMobile ? 0 : -3,
                      pointerEvents: 'none',
                      transition: { duration: 0.18, ease: [0.4, 0, 1, 1] },
                    }
              }
              transition={{
                duration: reduceMotion ? 0 : 0.21,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
            >
              <Suspense
                fallback={
                  <div className="m-auto">
                    <progress className="h-1 w-24 accent-primary" />
                  </div>
                }
              >
                {activeSection === 'tasks' && <TaskListPanel quickAddRef={quickAddRef} />}
                {activeSection === 'calendar' && <CalendarView />}
                {activeSection === 'pomodoro' && <PomodoroView />}
                {activeSection === 'habits' && <HabitsView />}
                {activeSection === 'matrix' && <EisenhowerView />}
                {activeSection === 'analytics' && <AnalyticsView />}
                {activeSection === 'countdown' && <CountdownView />}
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Desktop Column 3: Task Detail Panel (hidden when empty in Kanban or narrow desktop viewports) */}
        {!isCompactDetail &&
          activeSection === 'tasks' &&
          (selectedTask !== null || (!isZenMode && taskLayoutMode === 'list')) && (
            <div
              className={
                selectedTask !== null
                  ? 'hidden h-full w-[380px] shrink-0 border-l border-border/80 lg:block xl:w-[416px]'
                  : 'hidden h-full w-[380px] shrink-0 border-l border-border/80 xl:block xl:w-[416px]'
              }
            >
              <TaskDetailPanel
                key={selectedTask?.id}
                task={selectedTask}
                onClose={selectedTask ? () => selectTask(null) : undefined}
              />
            </div>
          )}

        {isMobile && (
          <PhonePage
            sheet={!cloudSettings.mobile.page}
            open={activeSection === 'tasks' && !!selectedTask}
            close={() => selectTask(null)}
          >
            <TaskDetailPanel
              key={selectedTask?.id}
              task={selectedTask}
              onClose={() => selectTask(null)}
            />
          </PhonePage>
        )}
        <Sheet
          open={!isMobile && isCompactDetail && activeSection === 'tasks' && selectedTask !== null}
          onOpenChange={(open) => {
            if (!open) selectTask(null)
          }}
        >
          <SheetContent
            side={isMobile ? 'bottom' : 'right'}
            showHandle={isMobile}
            onSwipeClose={() => selectTask(null)}
            className={
              isMobile
                ? (cloudSettings.mobile.page
                    ? 'h-dvh max-h-dvh rounded-none pt-[env(safe-area-inset-top)]'
                    : 'h-[88dvh]') + ' overflow-hidden p-0'
                : 'overflow-hidden p-0'
            }
          >
            <SheetTitle className="sr-only">{t.nav.tasks}</SheetTitle>
            <SheetDescription className="sr-only">{t.tasks.noTaskSelectedHint}</SheetDescription>
            <div className="min-h-0 flex-1 overflow-hidden">
              <TaskDetailPanel
                key={selectedTask?.id}
                task={selectedTask}
                onClose={() => selectTask(null)}
              />
            </div>
          </SheetContent>
        </Sheet>

        {isMobile && <MobileBottomNav />}
        <MobileQuickAddSheet />
        <GlobalSearchModal onRequestQuickAdd={focusQuickAddInput} />
        {/* Keep the phone stack mounted for the exit transition and load its code before the first tap. */}
        {(isMobile || isSettingsOpen) && (
          <Suspense
            fallback={
              isMobile ? null : (
                <progress className="fixed left-0 top-0 z-50 h-1 w-full accent-primary" />
              )
            }
          >
            <SettingsModal key={user?.id ?? 'local'} />
          </Suspense>
        )}
        <GlobalContextMenu />
        <TaskDeletionDialog />
        <ConfirmationDialog />
        <UndoToast />
      </div>
    </MotionConfig>
  )
}

export default App
