import { CalendarDays, Check, ChevronLeft, ChevronRight, Inbox, MoreHorizontal, Sun } from 'lucide-react'
import { useTodayISO } from '@/hooks/useTodayISO'
import { useTranslation } from '@/i18n/useTranslation'
import { getMobileTabs, PROJECT_ICONS } from '@/lib/constants'
import { addDaysISO, formatDateISO, getStartOfWeekISO, parseISODate } from '@/lib/date-utils'
import { STARTER_LISTS, type StarterListId } from '@/lib/onboarding'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { CloudSettings } from '@/types'

const frame = 'flex flex-1 items-start justify-center overflow-hidden rounded-2xl bg-linear-to-br from-primary/15 via-primary/5 to-primary/10'
const phone = 'flex w-[86%] max-w-[340px] flex-col border-[8px] border-slate-700 bg-background text-foreground shadow-lg'
const compactFrame = 'min-h-[9.25rem] max-h-[clamp(11rem,32dvh,17rem)]'

export function ModulesPreview({ enabled }: { enabled: CloudSettings['enabledModules'] }) {
  const { t } = useTranslation()
  const { primaryTabs, overflowModules } = getMobileTabs(t, enabled)
  return (
    <div className={cn(frame, compactFrame, 'pb-[6%]')} aria-hidden="true">
      <div className={cn(phone, 'h-full rounded-b-[2.5rem] border-t-0')}>
        <div className="relative flex min-h-0 flex-1 flex-col justify-end gap-2.5 overflow-hidden px-4 pb-3">
          {['w-2/3', 'w-4/5', 'w-1/2'].map((width) => (
            <div key={width} className="flex min-h-9 items-center gap-3 rounded-lg bg-muted px-3">
              <span className="size-3 rounded-sm border-2 border-slate-300" />
              <span className={cn('h-1.5 rounded-full bg-secondary', width)} />
            </div>
          ))}
          {!!overflowModules.length && (
            <div className="absolute right-3 bottom-2 flex items-center gap-3 rounded-xl border border-slate-200 bg-card px-3 py-2 shadow-md">
              <span className="text-xs font-medium">{t.nav.more}</span>
              {overflowModules.map(({ id, icon: Icon }) => (
                <Icon key={id} className="size-5 animate-[tmsg-pop-in_180ms_ease-out] text-primary" />
              ))}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center justify-around border-t border-slate-200 px-2 py-3.5">
          {primaryTabs.map(({ id, icon: Icon }) => (
            <Icon key={id} className={cn('size-[22px] animate-[tmsg-pop-in_180ms_ease-out]', id === 'tasks' ? 'text-primary' : 'text-muted-foreground')} />
          ))}
          <MoreHorizontal className={cn('size-[22px]', overflowModules.length ? 'text-primary' : 'text-muted-foreground')} />
        </div>
        <span className="mb-2 h-1 w-1/3 shrink-0 self-center rounded-full bg-secondary" />
      </div>
    </div>
  )
}

export function ListsPreview({ selected }: { selected: StarterListId[] }) {
  const { t } = useTranslation()
  const items = [
    { id: 'today', label: t.nav.today, icon: Sun, color: 'var(--primary)' },
    { id: 'inbox', label: t.nav.inbox, icon: Inbox, color: 'var(--primary)' },
    ...STARTER_LISTS.filter(({ id }) => selected.includes(id)).map(({ id, icon, color }) => ({
      id, label: t.onboarding.lists[id], icon: PROJECT_ICONS[icon], color,
    })),
  ]
  return (
    <div className={cn(frame, compactFrame)} aria-hidden="true">
      <div className={cn(phone, 'h-full border-y-0 bg-secondary')}>
        <div className="flex h-full w-[87%] flex-col bg-card px-2 py-2 shadow-md">
          {items.map(({ id, label, icon: Icon, color }, index) => (
            <div
              key={id}
              className={cn(
                'flex min-h-0 max-h-10 flex-1 animate-[tmsg-pop-in_170ms_ease-out] items-center gap-2.5 rounded-lg px-2 text-sm font-medium',
                index === items.length - 1 && 'bg-primary/20'
              )}
            >
              <Icon className="size-4 shrink-0" style={{ color }} />
              <span className="truncate">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function CalendarPreview() {
  const { t, locale } = useTranslation()
  const weekStart = useSettingsStore((s) => s.cloud.weekStart)
  const today = useTodayISO()
  const date = parseISODate(today)!
  const month = new Intl.DateTimeFormat(locale, { month: 'long' }).format(date)
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' })
  const first = new Date(date.getFullYear(), date.getMonth(), 1)
  const start = parseISODate(getStartOfWeekISO(formatDateISO(first), weekStart))!
  const days = Array.from({ length: 42 }, (_, i) => addDaysISO(i, start))

  return (
    <div className={cn(frame, 'min-h-[300px] pt-[6%]')} aria-hidden="true">
      <div className={cn(phone, 'h-full rounded-t-[2.5rem] border-b-0')}>
        <div className="flex h-full flex-col gap-[clamp(.375rem,1.6dvh,1rem)] rounded-t-[2rem] bg-primary/15 px-[5%] pt-[6%] pb-[4%] transition-colors">
          <div className="flex items-center gap-2">
            <CalendarDays className="size-4 text-primary" />
            <span className="mr-auto font-bold capitalize">{month}</span>
            <ChevronLeft className="size-4" />
            <ChevronRight className="size-4" />
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-7 grid-rows-7 place-items-center text-[clamp(.625rem,1.6dvh,.875rem)]">
            {days.slice(0, 7).map((iso) => (
              <span key={iso} className="text-[.85em] text-muted-foreground">{weekday.format(parseISODate(iso)!).replace(/\.$/, '')}</span>
            ))}
            {days.map((iso) => (
              <span
                key={iso}
                className={cn(
                  'grid aspect-square h-full max-h-8 max-w-full place-items-center rounded-full',
                  iso.slice(0, 7) !== today.slice(0, 7) && 'text-muted-foreground',
                  iso === today && 'bg-primary font-semibold text-primary-foreground transition-colors'
                )}
              >
                {Number(iso.slice(-2))}
              </span>
            ))}
          </div>
          <div className="space-y-[clamp(.25rem,1.25dvh,.875rem)] rounded-2xl bg-card p-[5%] text-[clamp(.69rem,1.6dvh,.875rem)] font-medium shadow-xs">
            <p className="font-bold">{t.nav.today}</p>
            {t.onboarding.examples.map((label, i) => (
              <div key={label} className="flex items-center gap-2">
                <span className={cn('size-3.5 shrink-0 rounded border', i ? 'border-slate-400' : 'border-primary bg-primary text-primary-foreground')}>
                  {!i && <Check className="size-3" strokeWidth={3} />}
                </span>
                <span className={cn('truncate', !i && 'text-muted-foreground line-through')}>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
