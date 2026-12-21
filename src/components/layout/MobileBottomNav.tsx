import { useUiStore } from '@/stores/useUiStore'
import { useTodayISO } from '@/hooks/useTodayISO'
import { arrangeTabs, type Tab } from '@/lib/mobile-model'
import { useMobile } from '@/stores/mobile'
import { openTab, useTabs } from './mobile-tabs'
import { MoreHorizontal, Plus } from 'lucide-react'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useTranslation } from '@/i18n/useTranslation'

import { triggerHaptic } from '@/lib/haptics'
import { cn } from '@/lib/utils'
import { useFocusStore } from '@/stores/useFocusStore'
import { useSettingsStore } from '@/stores/useSettingsStore'

function TabIcon({ id, icon: Icon, day }: { id: Tab; icon: typeof MoreHorizontal; day: number }) {
  const cutout = 'var(--nav-cutout, var(--background))'
  if (!['calendar', 'tasks', 'pomodoro', 'matrix'].includes(id)) return <Icon />
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {id === 'tasks' && (
        <>
          <rect x="1.5" y="1.5" width="21" height="21" rx="6" />
          <path
            d="m6.5 12 4 4 7-9"
            fill="none"
            stroke={cutout}
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {id === 'calendar' && (
        <>
          <rect x="1" y="3" width="22" height="20" rx="5" />
          <path d="M7 1.6v3M17 1.6v3" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <text x="12" y="18" textAnchor="middle" fontSize="13" fontWeight="750" fill={cutout}>
            {day}
          </text>
        </>
      )}
      {id === 'pomodoro' && (
        <>
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" fill="none" />
          <circle cx="12" cy="12" r="4" />
        </>
      )}
      {id === 'matrix' &&
        [1.25, 12.75].map((x) =>
          [1.25, 12.75].map((y) => (
            <rect key={x + '-' + y} x={x} y={y} width="10" height="10" rx="4.5" />
          ))
        )}
    </svg>
  )
}
export function MobileBottomNav() {
  const { t } = useTranslation()
  const day = Number(useTodayISO().slice(-2))
  const activeSection = useUiStore((s) => s.activeSection)
  const view = useUiStore((s) => s.activeView)
  const selectedTaskIds = useUiStore((s) => s.selectedTaskIds)
  const isMoreOpen = useUiStore((s) => s.isMobileMoreOpen)
  const setMoreOpen = useUiStore((s) => s.setMobileMoreOpen)
  const setMobileQuickAddOpen = useUiStore((s) => s.setMobileQuickAddOpen)
  const timerRunning = useFocusStore((s) => s.isRunning)
  const enabledModules = useSettingsStore((s) => s.cloud.enabledModules)

  const p = useMobile()
  const tabFor = useTabs()
  const { primary, overflow } = arrangeTabs({ ...p, limit: 5 }, enabledModules)
  if (primary.length === 5) overflow.unshift(primary.pop()!)
  const primaryTabs = primary.map(tabFor),
    overflowModules = overflow.map(tabFor)
  const isOverflowActive = overflow.includes(activeSection)
  return (
    <>
      {/* Floating Action Button (FAB) for thumb-friendly Quick Add on mobile Tasks */}
      {activeSection === 'tasks' &&
        !(view.type === 'smart' && ['trash', 'skip', 'completed'].includes(view.id)) &&
        selectedTaskIds.length === 0 && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10)
              setMobileQuickAddOpen(true)
            }}
            aria-label={t.nav.newTask}
            className="phone-fab"
          >
            <Plus className="h-6 w-6 stroke-[2.25]" />
          </button>
        )}

      {/* Clean 4-5 Tab Bottom Navigation (Zero overflow) */}
      <nav
        aria-label={t.common.mobileNavigation}
        className="phone-nav flex shrink-0 items-center justify-around overflow-hidden bg-sidebar/96 px-1 pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {primaryTabs.map((tab) => {
          const Icon = tab.icon
          const active = activeSection === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              aria-label={tab.label}
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                triggerHaptic()
                openTab(tab.id)
              }}
              className={cn(
                'relative flex min-h-[54px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-xs font-medium transition-colors',
                active ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <div className="relative">
                <TabIcon id={tab.id} icon={Icon} day={day} />
                {tab.id === 'pomodoro' && timerRunning && (
                  <span className="absolute -right-1 -top-0.5 h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                )}
              </div>
            </button>
          )
        })}

        {
          <button
            type="button"
            onClick={() => {
              triggerHaptic()
              setMoreOpen(true)
            }}
            aria-label={t.nav.more}
            className={cn(
              'flex min-h-[54px] min-w-[52px] flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-xs font-medium transition-colors',
              isOverflowActive || isMoreOpen
                ? 'text-primary'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>
        }
      </nav>

      {/* Mobile "More" Bottom Sheet */}
      <Sheet open={isMoreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          showHandle
          onSwipeClose={() => setMoreOpen(false)}
          className="more-sheet"
        >
          <SheetTitle className="flex items-center justify-between px-4 font-semibold">
            {t.nav.more}
            <button
              className="text-sm font-normal text-primary"
              onClick={() => {
                setMoreOpen(false)
                useSettingsStore.getState().openSettings('tabs')
              }}
            >
              {t.common.edit}
            </button>
          </SheetTitle>
          <SheetDescription className="sr-only">{t.nav.more}</SheetDescription>

          <div className="more-icons">
            {overflowModules.map((mod) => {
              const Icon = mod.icon
              const active = activeSection === mod.id
              return (
                <button
                  key={mod.id}
                  aria-label={mod.label}
                  type="button"
                  onClick={() => {
                    openTab(mod.id)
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
          </div>
          <div className="phone-nav flex">
            {primaryTabs.map(({ id, icon: Icon, label }) => (
              <button
                className="flex-1"
                aria-label={label}
                aria-current={id === activeSection ? 'page' : undefined}
                key={id}
                onClick={() => openTab(id)}
              >
                <TabIcon id={id} icon={Icon} day={day} />
              </button>
            ))}
            <button
              className="flex-1"
              aria-label={t.common.close}
              onClick={() => setMoreOpen(false)}
            >
              <MoreHorizontal />
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
