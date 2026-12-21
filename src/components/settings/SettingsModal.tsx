import { useState } from 'react'
import { PhonePage } from '../layout/PhonePage'
import { useIsMobileViewport } from '../ui/responsive-modal'
import { ChevronRight, CalendarDays } from 'lucide-react'
import { AppLogo } from '../ui/AppLogo'
import { useEffect, useMemo, useRef } from 'react'
import { PlannerHelp } from './PlannerHelp'
import { CircleHelp } from 'lucide-react'
import { Widgets } from './Widgets'
import { TabSettings, ListSettings, SwipeSettings, Templates } from './MobileSettings'
import {
  Columns3,
  ListFilter,
  MoveHorizontal,
  Files,
  Bell,
  Database,
  Info,
  Keyboard,
  Laptop,
  Palette,
  Settings,
  Timer,
  User,
} from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useTranslation } from '@/i18n/useTranslation'
import { isDesktopTauri } from '@/lib/tauri-runtime'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { SettingsTabId } from '@/types'
import { GeneralSettings } from './GeneralSettings'
import { AppearanceSettings } from './AppearanceSettings'
import { FocusSettings } from './FocusSettings'
import { NotificationsSettings } from './NotificationsSettings'
import { ShortcutSettings } from './ShortcutSettings'
import { DesktopSettings } from './DesktopSettings'
import { AccountSettings } from './AccountSettings'
import { DataSettings } from './DataSettings'
import { AboutSettings } from './AboutSettings'

export function SettingsModal() {
  const { t, m } = useTranslation()
  const open = useSettingsStore((s) => s.isSettingsOpen)
  const setOpen = useSettingsStore((s) => s.setSettingsOpen)
  const activeTab = useSettingsStore((s) => s.activeTab)
  const setActiveTab = useSettingsStore((s) => s.setActiveTab)
  const phone = useIsMobileViewport()
  const initial = useSettingsStore((s) => s.initialSettingsTab)
  const name = useSettingsStore((s) => s.cloud.displayName)
  const [page, go] = useState<SettingsTabId | 'dates' | undefined>()
  useEffect(() => {
    if (!phone) return
    if (!open) {
      const frame = requestAnimationFrame(() => go(undefined))
      return () => cancelAnimationFrame(frame)
    }
    if (initial && initial !== 'shortcuts' && initial !== 'desktop') {
      const frame = requestAnimationFrame(() => go(initial))
      return () => cancelAnimationFrame(frame)
    }
  }, [phone, open, initial])
  const desktopRuntime = isDesktopTauri()
  const activeTabBtnRef = useRef<HTMLButtonElement | null>(null)

  // Prevent landing on desktop tab when not in Desktop Tauri
  useEffect(() => {
    if (!desktopRuntime && activeTab === 'desktop') {
      setActiveTab('general')
    }
  }, [desktopRuntime, activeTab, setActiveTab])

  // Keep active tab visible in horizontal strip on mobile
  useEffect(() => {
    if (!open || phone) return
    const frame = window.requestAnimationFrame(() => {
      activeTabBtnRef.current?.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [open, activeTab, phone])

  const tabs = useMemo(() => {
    const base: Array<{ id: SettingsTabId; label: string; Icon: typeof Settings }> = [
      { id: 'general', label: t.settings.tabs.general, Icon: Settings },
      { id: 'tabs', label: m('tabs'), Icon: Columns3 },
      { id: 'lists', label: m('lists'), Icon: ListFilter },
      { id: 'swipes', label: m('swipes') + ' · ' + m('quick'), Icon: MoveHorizontal },
      { id: 'template', label: m('template'), Icon: Files },
      { id: 'appearance', label: t.settings.tabs.appearance, Icon: Palette },
      { id: 'focus', label: t.settings.tabs.focus, Icon: Timer },
      { id: 'notifications', label: t.settings.tabs.notifications, Icon: Bell },
      { id: 'shortcuts', label: t.settings.tabs.shortcuts, Icon: Keyboard },
    ]
    if (desktopRuntime) {
      base.push({ id: 'desktop', label: t.settings.tabs.desktop, Icon: Laptop })
    }
    base.push(
      { id: 'account', label: t.sync.account, Icon: User },
      { id: 'coach', label: m('coach'), Icon: CircleHelp },
      { id: 'widgets', label: m('widgets'), Icon: Columns3 },
      { id: 'data', label: t.settings.tabs.data, Icon: Database },
      { id: 'about', label: t.settings.tabs.about, Icon: Info }
    )
    return base
  }, [t, m, desktopRuntime])

  if (phone) {
    const groups = [
      ['tabs'],
      ['appearance', 'dates', 'notifications', 'widgets', 'general'],
      ['lists', 'swipes', 'template', 'focus'],
      ['data', 'coach', 'about'],
    ] as const
    const entries = [...tabs, { id: 'dates' as const, label: m('dateTime'), Icon: CalendarDays }]
    const title = (id: typeof page) =>
      id === 'notifications' ? m('soundAlerts') : entries.find((x) => x.id === id)?.label
    const renderers = {
      coach: PlannerHelp,
      widgets: Widgets,
      tabs: TabSettings,
      lists: ListSettings,
      swipes: SwipeSettings,
      template: Templates,
      general: GeneralSettings,
      dates: GeneralSettings,
      appearance: AppearanceSettings,
      focus: FocusSettings,
      notifications: NotificationsSettings,
      account: AccountSettings,
      data: DataSettings,
      about: AboutSettings,
    }
    const Content = page && page !== 'shortcuts' && page !== 'desktop' ? renderers[page] : null
    return (
      <PhonePage open={open} close={() => setOpen(false)} title={t.settings.title}>
        <div className="phone-scroll">
          <button className="phone-profile" onClick={() => go('account')}>
            <AppLogo size="lg" />
            <strong>{name || 'tmsg'}</strong>
            <ChevronRight />
          </button>
          {groups.map((ids) => (
            <div key={ids[0]} className="phone-group">
              {ids.map((id) => {
                const { Icon } = entries.find((entry) => entry.id === id)!
                return (
                  <button key={id} onClick={() => go(id)}>
                    <Icon />
                    <span>{title(id)}</span>
                    <ChevronRight />
                  </button>
                )
              })}
            </div>
          ))}
        </div>
        <PhonePage open={!!Content} close={() => go(undefined)} title={title(page)}>
          <div className="phone-scroll phone-settings">
            {Content &&
              (page === 'dates' || page === 'general' ? (
                <GeneralSettings section={page} />
              ) : (
                <Content />
              ))}
          </div>
        </PhonePage>
      </PhonePage>
    )
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="mobile-settings flex h-[90dvh] max-h-[760px] w-[96vw] max-w-4xl flex-col gap-0 overflow-hidden p-0">
        <div className="shrink-0 border-b border-border px-5 py-3.5 pr-11">
          <DialogTitle className="text-base font-semibold text-foreground">
            {t.settings.title}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {t.settings.subtitle}
          </DialogDescription>
        </div>

        {/* Body: Responsive Left Rail (Desktop) / Top Strip (Mobile) + Content */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav
            aria-label={t.settings.title}
            className="flex shrink-0 gap-1 overflow-x-auto border-b border-border bg-sidebar/60 p-2 md:w-56 md:flex-col md:overflow-y-auto md:border-r md:border-b-0 md:p-3"
          >
            {tabs.map((tab) => {
              const Icon = tab.Icon
              const isActive = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  ref={isActive ? activeTabBtnRef : undefined}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-2xs'
                      : 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap md:truncate">{tab.label}</span>
                </button>
              )
            })}
          </nav>

          <div key={activeTab} className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            {open && activeTab === 'coach' && <PlannerHelp />}
            {open && activeTab === 'widgets' && <Widgets />}
            {open && activeTab === 'tabs' && <TabSettings />}
            {open && activeTab === 'lists' && <ListSettings />}
            {open && activeTab === 'swipes' && <SwipeSettings />}
            {open && activeTab === 'template' && <Templates />}
            {open && activeTab === 'general' && <GeneralSettings />}
            {open && activeTab === 'appearance' && <AppearanceSettings />}
            {open && activeTab === 'focus' && <FocusSettings />}
            {open && activeTab === 'notifications' && <NotificationsSettings />}
            {open && activeTab === 'shortcuts' && <ShortcutSettings />}
            {open && activeTab === 'desktop' && desktopRuntime && <DesktopSettings />}
            {open && activeTab === 'account' && <AccountSettings />}
            {open && activeTab === 'data' && <DataSettings />}
            {open && activeTab === 'about' && <AboutSettings />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
