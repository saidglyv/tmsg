import { useMemo } from 'react'
import {
  BarChart3,
  Calendar,
  CheckSquare,
  Flame,
  LayoutGrid,
  Settings,
  Timer,
} from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { cn } from '@/lib/utils'
import { useFocusStore } from '@/stores/useFocusStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type { AppSection } from '@/types'

export function MobileBottomNav() {
  const { t } = useTranslation()
  const activeSection = useTaskStore((s) => s.activeSection)
  const setActiveSection = useTaskStore((s) => s.setActiveSection)
  const timerRunning = useFocusStore((s) => s.isRunning)
  const enabledModules = useSettingsStore((s) => s.cloud.enabledModules)
  const openSettings = useSettingsStore((s) => s.openSettings)

  const tabs = useMemo(() => {
    const items: Array<{
      id: AppSection
      label: string
      icon: typeof CheckSquare
    }> = [{ id: 'tasks', label: t.nav.tasks, icon: CheckSquare }]

    if (enabledModules.calendar) {
      items.push({ id: 'calendar', label: t.nav.calendar, icon: Calendar })
    }
    if (enabledModules.pomodoro) {
      items.push({ id: 'pomodoro', label: t.nav.pomodoro, icon: Timer })
    }
    if (enabledModules.habits) {
      items.push({ id: 'habits', label: t.nav.habits, icon: Flame })
    }
    if (enabledModules.matrix) {
      items.push({ id: 'matrix', label: t.nav.matrix, icon: LayoutGrid })
    }
    if (enabledModules.analytics) {
      items.push({ id: 'analytics', label: t.nav.analytics, icon: BarChart3 })
    }
    return items
  }, [enabledModules, t])

  return (
    <nav
      aria-label="Mobile navigation"
      className="safe-area-x flex shrink-0 items-center justify-around overflow-x-auto border-t border-border bg-sidebar/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon
        const active = activeSection === tab.id
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSection(tab.id)}
            className={cn(
              'relative flex min-w-[52px] flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition-colors',
              active ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <div className="relative">
              <Icon className={cn('h-4.5 w-4.5', active && 'stroke-[2.25]')} />
              {tab.id === 'pomodoro' && timerRunning && (
                <span className="absolute -right-1 -top-0.5 h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              )}
            </div>
            <span className="max-w-[60px] truncate">{tab.label}</span>
          </button>
        )
      })}

      <button
        type="button"
        onClick={() => openSettings()}
        aria-label={t.nav.settings}
        className="flex min-w-[48px] flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <Settings className="h-4.5 w-4.5" />
        <span className="max-w-[56px] truncate">{t.nav.settings}</span>
      </button>
    </nav>
  )
}
