import { CalendarClock, Settings, Search } from 'lucide-react'
import { MOBILE_MODULES } from '@/lib/constants'
import { useTranslation } from '@/i18n/useTranslation'
import type { Tab } from '@/lib/mobile-model'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useUiStore } from '@/stores/useUiStore'

export function useTabs() {
  const { t, m } = useTranslation()
  return (id: Tab) => {
    if (id === 'settings') return { id, icon: Settings, label: t.nav.settings }
    if (id === 'search') return { id, icon: Search, label: t.common.search }
    if (id === 'countdown') return { id, icon: CalendarClock, label: m('countdown') }
    return { id, icon: MOBILE_MODULES.find((x) => x.id === id)!.icon, label: t.nav[id] }
  }
}
export function openTab(id: Tab) {
  const ui = useUiStore.getState()
  ui.setMobileMoreOpen(false)
  if (id === 'settings') useSettingsStore.getState().openSettings()
  else if (id === 'search') ui.setSearchOpen(true)
  else ui.setActiveSection(id)
}
