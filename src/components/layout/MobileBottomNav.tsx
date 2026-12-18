import { useMemo } from 'react'
import {
  BarChart3,
  Calendar,
  CheckSquare,
  Flame,
  FolderOpen,
  LayoutGrid,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  Timer,
} from 'lucide-react'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet'
import { useTranslation } from '@/i18n/useTranslation'
import { triggerHaptic } from '@/lib/haptics'
import { cn } from '@/lib/utils'
import { useFocusStore } from '@/stores/useFocusStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { useUndoStore } from '@/stores/useUndoStore'
import type { AppSection } from '@/types'

export function MobileBottomNav() {
  const { t } = useTranslation()
  const activeSection = useTaskStore((s) => s.activeSection)
  const setActiveSection = useTaskStore((s) => s.setActiveSection)
  const selectedTaskIds = useTaskStore((s) => s.selectedTaskIds)
  const isMoreOpen = useTaskStore((s) => s.isMobileMoreOpen)
  const setMoreOpen = useTaskStore((s) => s.setMobileMoreOpen)
  const setMobileQuickAddOpen = useTaskStore((s) => s.setMobileQuickAddOpen)
  const setSidebarOpen = useTaskStore((s) => s.setSidebarOpen)
  const setSearchOpen = useTaskStore((s) => s.setSearchOpen)

  const timerRunning = useFocusStore((s) => s.isRunning)
  const hasActiveUndo = useUndoStore((s) => s.current !== null)
  const enabledModules = useSettingsStore((s) => s.cloud.enabledModules)
  const openSettings = useSettingsStore((s) => s.openSettings)

  const { primaryTabs, overflowModules } = useMemo(() => {
    const primaryCandidates: Array<{
      id: AppSection
      label: string
      icon: typeof CheckSquare
    }> = [{ id: 'tasks', label: t.nav.tasks, icon: CheckSquare }]

    if (enabledModules.calendar) {
      primaryCandidates.push({ id: 'calendar', label: t.nav.calendar, icon: Calendar })
    }
    if (enabledModules.pomodoro) {
      primaryCandidates.push({ id: 'pomodoro', label: t.nav.pomodoro, icon: Timer })
    }
    if (enabledModules.habits) {
      primaryCandidates.push({ id: 'habits', label: t.nav.habits, icon: Flame })
    }

    const overflow: Array<{
      id: AppSection
      label: string
      icon: typeof CheckSquare
    }> = []

    if (enabledModules.matrix) {
      overflow.push({ id: 'matrix', label: t.matrix.title, icon: LayoutGrid })
    }
    if (enabledModules.analytics) {
      overflow.push({ id: 'analytics', label: t.nav.analytics, icon: BarChart3 })
    }

    return {
      primaryTabs: primaryCandidates.slice(0, 4),
      overflowModules: overflow,
    }
  }, [enabledModules, t])

  const isOverflowActive = useMemo(
    () => overflowModules.some((m) => m.id === activeSection),
    [overflowModules, activeSection]
  )

  return (
    <>
      {/* Floating Action Button (FAB) for thumb-friendly Quick Add on mobile Tasks */}
      {activeSection === 'tasks' && selectedTaskIds.length === 0 && !hasActiveUndo && (
        <button
          type="button"
          onClick={() => {
            triggerHaptic(10)
            setMobileQuickAddOpen(true)
          }}
          aria-label={t.nav.newTask}
          className="fixed bottom-[76px] right-4 z-30 flex h-13 w-13 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg transition-transform active:scale-95 md:hidden"
        >
          <Plus className="h-6 w-6 stroke-[2.25]" />
        </button>
      )}

      {/* Clean 4-5 Tab Bottom Navigation (Zero overflow) */}
      <nav
        aria-label={t.common.mobileNavigation}
        className="safe-area-x flex shrink-0 items-center justify-around overflow-hidden border-t border-border/80 bg-sidebar/96 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        {primaryTabs.map((tab) => {
          const Icon = tab.icon
          const active = activeSection === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={cn(
                'relative flex min-h-[54px] min-w-[52px] flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[10.5px] font-medium transition-colors',
                active ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <div className="relative">
                <Icon className={cn('h-5 w-5', active && 'stroke-[2.25]')} />
                {tab.id === 'pomodoro' && timerRunning && (
                  <span className="absolute -right-1 -top-0.5 h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                )}
              </div>
              <span className="max-w-[68px] truncate">{tab.label}</span>
            </button>
          )
        })}

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-label={t.nav.more}
          className={cn(
            'flex min-h-[54px] min-w-[52px] flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[10.5px] font-medium transition-colors',
            isOverflowActive || isMoreOpen
              ? 'text-primary'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <MoreHorizontal className="h-5 w-5" />
          <span className="max-w-[64px] truncate">{t.nav.more}</span>
        </button>
      </nav>

      {/* Mobile "More" Bottom Sheet */}
      <Sheet open={isMoreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          showHandle
          onSwipeClose={() => setMoreOpen(false)}
          className="px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-1"
        >
          <SheetTitle className="mb-3 px-1 text-sm font-semibold text-foreground">
            {t.nav.more}
          </SheetTitle>
          <SheetDescription className="sr-only">{t.nav.more}</SheetDescription>

          <div className="grid grid-cols-1 gap-1.5">
            {overflowModules.map((mod) => {
              const Icon = mod.icon
              const active = activeSection === mod.id
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(mod.id)
                    setMoreOpen(false)
                  }}
                  className={cn(
                    'flex min-h-[48px] w-full items-center gap-3 rounded-xl border px-3.5 text-left text-sm font-medium transition-colors',
                    active
                      ? 'border-primary/50 bg-primary/12 text-primary'
                      : 'border-border/70 bg-background/50 text-foreground hover:bg-accent'
                  )}
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  <span>{mod.label}</span>
                </button>
              )
            })}

            <button
              type="button"
              onClick={() => {
                setMoreOpen(false)
                setSidebarOpen(true)
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-border/70 bg-background/50 px-3.5 text-left text-sm font-medium text-foreground transition-colors hover:bg-accent"
            >
              <FolderOpen className="h-4.5 w-4.5 shrink-0 text-muted-foreground" />
              <span>{t.nav.projects}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMoreOpen(false)
                setSearchOpen(true)
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-border/70 bg-background/50 px-3.5 text-left text-sm font-medium text-foreground transition-colors hover:bg-accent"
            >
              <Search className="h-4.5 w-4.5 shrink-0 text-muted-foreground" />
              <span>{t.common.search}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMoreOpen(false)
                openSettings()
              }}
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-border/70 bg-background/50 px-3.5 text-left text-sm font-medium text-foreground transition-colors hover:bg-accent"
            >
              <Settings className="h-4.5 w-4.5 shrink-0 text-muted-foreground" />
              <span>{t.nav.settings}</span>
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
