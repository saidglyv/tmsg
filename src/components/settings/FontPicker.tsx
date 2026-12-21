import { useState } from 'react'
import { Check, ChevronRight, Search } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { fonts } from '@/lib/font-catalog'
import { fontIds, fontStack, resolveFont } from '@/lib/fonts'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { PhonePage } from '../layout/PhonePage'
import { ResponsiveModal, useIsMobileViewport } from '../ui/responsive-modal'

function Library() {
  const { t, m } = useTranslation()
  const active = useSettingsStore((s) => resolveFont(s.cloud.fontFamily))
  const [query, search] = useState('')
  const [filter, select] = useState('all')
  const categories = {
    all: t.common.all,
    sans: 'UI Sans',
    mono: m('fontTerminal'),
    rounded: m('fontRounded'),
    serif: m('fontSerif'),
  }
  const matches = fontIds.filter(
    (id) =>
      (filter === 'all' || filter === fonts[id][1]) &&
      fonts[id][0].toLowerCase().includes(query.trim().toLowerCase())
  )
  return (
    <div className="font-library">
      <label className="font-search">
        <Search size={18} />
        <input
          type="search"
          aria-label={t.common.search}
          placeholder={t.common.search}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="font-filters">
        {Object.entries(categories).map(([id, label]) => (
          <button type="button" key={id} aria-pressed={filter === id} onClick={() => select(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="font-results" key={filter + query}>
        {matches.length === 0 && <p className="text-center text-muted-foreground">{m('empty')}</p>}
        {matches.map((id) => (
          <button
            type="button"
            key={id}
            className="font-preview"
            style={{ fontFamily: fontStack(id) }}
            aria-pressed={id === active}
            onClick={() => useSettingsStore.getState().updateCloudSettings({ fontFamily: id })}
          >
            <strong>{fonts[id][0]}</strong>
            {active === id && <Check size={20} />}
            <span>{t.onboarding.examples[0]}</span>
            <b>25:00</b>
          </button>
        ))}
      </div>
    </div>
  )
}

export function FontPicker() {
  const phone = useIsMobileViewport()
  const [open, show] = useState(false)
  const active = useSettingsStore((s) => resolveFont(s.cloud.fontFamily))
  const { t } = useTranslation()
  const title = t.settings.appearance.fontFamily
  return (
    <>
      <button className="pref-row text-left" type="button" onClick={() => show(true)}>
        <span>{title}</span>
        <span className="flex items-center text-primary">
          {fonts[active][0]}
          <ChevronRight size={18} />
        </span>
      </button>
      {phone ? (
        <PhonePage title={title} open={open} close={() => show(false)}>
          <Library />
        </PhonePage>
      ) : (
        <ResponsiveModal
          open={open}
          onOpenChange={show}
          desktopClassName="max-h-[85dvh] flex flex-col"
          title={title}
        >
          <Library />
        </ResponsiveModal>
      )}
    </>
  )
}
