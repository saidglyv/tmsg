import { Preview } from './ui/AppearancePicker'
import { Button } from './ui/button'
import { Choice, ToggleSwitch } from '@/components/ui/fields'
import { useConfirmation } from '@/lib/confirmation'
import { useBackLayer } from '@/lib/layers'
import { PhonePage } from './layout/PhonePage'
import { Check, EllipsisVertical } from 'lucide-react'
import { useIsMobileViewport } from './ui/responsive-modal'
import { DateField } from '@/components/ui/DateField'
import { fromVcards } from '@/lib/birthdays'
import { useSyncStore } from '@/stores/useSyncStore'
import { mobile } from '@/stores/mobile'
import { useState } from 'react'
import { Cake, PartyPopper, Heart, CalendarClock, Menu, Pin, Plus, Trash2 } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { useTodayISO } from '@/hooks/useTodayISO'
import { createId } from '@/lib/utils'
import { useMobile, configure } from '@/stores/mobile'
import { useUiStore } from '@/stores/useUiStore'
import { eventDistance } from '@/lib/organizer'
import type { Countdown } from '@/lib/mobile-model'
import { formatDateByPattern } from '@/lib/date-utils'

const symbols = {
  birthday: Cake,
  holiday: PartyPopper,
  anniversary: Heart,
  countdown: CalendarClock,
}
export function CountdownView() {
  const ask = useConfirmation()
  const { t, m } = useTranslation()
  const phone = useIsMobileViewport()
  const [more, show] = useState(false)
  useBackLayer(phone && more, () => show(false))
  const today = useTodayISO()
  const [filter, select] = useState('')
  const [message, result] = useState('')
  async function importBirthdays(file: File) {
    const owner = useSyncStore.getState().user?.id
    try {
      if (file.size > 8 * 1024 * 1024) throw Error()
      const data = await file.text()
      if (owner !== useSyncStore.getState().user?.id) return
      const prior = mobile().events
      const batch = fromVcards(data, prior)
      if (batch.length > 5000 || !data.match(/^BEGIN:VCARD/im)) throw Error()
      if (batch.length && !(await ask(m('birthImport'), file.name + ' · ' + batch.length, false)))
        return
      if (owner !== useSyncStore.getState().user?.id) return
      if (batch.length) configure({ events: [...mobile().events, ...batch] })
      result(t.settings.dataTab.importSuccess + ' · ' + batch.length)
    } catch {
      result(t.settings.dataTab.importError)
    }
  }
  const [draft, edit] = useState<Countdown | null>(null)
  const { events } = useMobile()
  const put = (event: Countdown) =>
    configure({ events: [event, ...mobile().events.filter((x) => x.id !== event.id)] })
  const rows = events
    .filter((e) => !filter || filter === (e.kind ?? (e.anniversary ? 'anniversary' : 'countdown')))
    .map((x) => ({ ...x, ...eventDistance(x, today) }))
    .sort((a, b) => Number(b.pin) - Number(a.pin) || Math.abs(a.days) - Math.abs(b.days))
  const repeat = {
    none: t.tasks.recurrenceNone,
    weekly: t.tasks.recurrenceWeekly,
    monthly: t.tasks.recurrenceMonthly,
    yearly: t.tasks.recurrenceYearly,
  }
  const start = () =>
    edit({
      id: createId(),
      title: '',
      date: today,
      pin: false,
      repeat: filter && filter !== 'countdown' ? 'yearly' : 'none',
      anniversary: filter === 'anniversary',
      kind: (filter || 'countdown') as Countdown['kind'],
    })
  const kind = draft?.kind ?? (draft?.anniversary ? 'anniversary' : 'countdown')
  const colors = {
    birthday: '#e28a38',
    holiday: '#24ac94',
    anniversary: '#ed618a',
    countdown: 'var(--primary)',
  }
  const distance = draft && eventDistance(draft, today)
  const form = draft && distance && (
    <form
      id="countdown-form"
      className="editor-body countdown-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (!draft.title.trim()) return
        put({ ...draft, title: draft.title.trim() })
        edit(null)
      }}
    >
      <Preview
        icon={symbols[kind]}
        color={colors[kind]}
        title={draft.title.trim() || m(kind)}
        subtitle={formatDateByPattern(distance.occurrence)}
      >
        <b>{distance.days ? distance.days + ' ' + t.common.daysShort : t.common.today}</b>
      </Preview>
      <input
        className="field w-full"
        aria-label={m('label')}
        required
        autoFocus={!phone}
        maxLength={256}
        placeholder={m('label')}
        value={draft.title}
        onChange={(e) => edit({ ...draft, title: e.target.value })}
      />
      <div className="setting-group">
        <DateField
          triggerText={m('date')}
          aria-label={m('date')}
          type="date"
          required
          value={draft.unknownYear ? distance.occurrence : draft.date}
          onChange={(e) => edit({ ...draft, date: e.target.value, unknownYear: false })}
        />
        <Choice
          label={t.tasks.recurrence}
          value={draft.repeat}
          onChange={(next) => edit({ ...draft, repeat: next as Countdown['repeat'] })}
          options={Object.entries(repeat)}
        />
        <Choice
          label={m('eventKind')}
          value={kind}
          onChange={(next) =>
            edit({
              ...draft,
              kind: next as Countdown['kind'],
              anniversary: next === 'anniversary',
              repeat: next === 'countdown' ? 'none' : 'yearly',
            })
          }
          options={[
            ...(['birthday', 'holiday', 'anniversary', 'countdown'] as const).map(
              (k) => [k, m(k)] as const
            ),
          ]}
        />
        <label className="pref-row">
          {m('showInLists')}
          <ToggleSwitch
            checked={!!draft.show}
            onChange={(checked) => edit({ ...draft, show: checked })}
          />
        </label>
      </div>
      <div className="setting-group">
        <span>{m('reminders')} · 09:00</span>
        <div className="grid grid-cols-3 gap-2 mt-2">
          {[0, 1, 3, 7, 14, 30].map((n) => (
            <button
              key={n}
              className="pill"
              type="button"
              aria-pressed={!!draft.alerts?.includes(n)}
              onClick={() =>
                edit({
                  ...draft,
                  alerts: draft.alerts?.includes(n)
                    ? draft.alerts.filter((x) => x !== n)
                    : [...(draft.alerts ?? []), n],
                })
              }
            >
              {n ? '-' + n + ' ' + t.common.daysShort : t.common.today}
            </button>
          ))}
        </div>
      </div>
      {!phone && (
        <div className="flex justify-end gap-2">
          <button type="button" className="pill" onClick={() => edit(null)}>
            {t.common.cancel}
          </button>
          <Button type="submit" disabled={!draft.title.trim()}>
            {t.common.save}
          </Button>
        </div>
      )}
    </form>
  )
  return (
    <section className="flex h-full flex-col">
      {phone ? (
        <>
          <header className="phone-head">
            <h1>{m('countdown')}</h1>
            <button aria-label={t.nav.more} onClick={() => show(!more)}>
              <EllipsisVertical />
            </button>
          </header>
          {!draft && (
            <button className="phone-fab" aria-label={t.common.add} onClick={start}>
              <Plus />
            </button>
          )}
        </>
      ) : (
        <header className="flex min-h-14 items-center gap-3 border-b border-border px-4">
          <button
            className="md:hidden"
            aria-label={t.common.menu}
            onClick={() => useUiStore.getState().setSidebarOpen(true)}
          >
            <Menu size={22} />
          </button>
          <CalendarClock className="text-primary" />
          <h1 className="flex-1 font-semibold">{m('countdown')}</h1>
          <button onClick={start} aria-label={t.common.add} className="pill">
            <Plus size={18} />
          </button>
        </header>
      )}
      <div className="prefs flex-1 overflow-auto p-4">
        <div className="mx-auto max-w-xl space-y-3">
          {(!phone || more) && (
            <div className="flex flex-wrap gap-1">
              <button className="pill" aria-pressed={!filter} onClick={() => select('')}>
                {t.common.all}
              </button>
              {(['birthday', 'holiday', 'anniversary', 'countdown'] as const).map((k) => {
                const Icon = symbols[k]
                return (
                  <button
                    className="pill"
                    key={k}
                    aria-pressed={filter === k}
                    onClick={() => select(k)}
                  >
                    <Icon size={14} />
                    {m(k)}
                  </button>
                )
              })}
            </div>
          )}
          {filter === 'birthday' && !draft && (
            <div>
              <label className="pill cursor-pointer">
                {m('birthImport')} · vCard
                <input
                  className="sr-only"
                  type="file"
                  accept=".vcf,text/vcard"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (file) void importBirthdays(file)
                  }}
                />
              </label>
              <p role="status">{message}</p>
            </div>
          )}
          {phone ? (
            <PhonePage
              title={m('countdown')}
              action={
                <Button
                  size="icon"
                  aria-label={t.common.save}
                  type="submit"
                  form="countdown-form"
                  disabled={!draft?.title.trim()}
                >
                  <Check strokeWidth={2.5} />
                </Button>
              }
              open={!!draft}
              close={() => edit(null)}
            >
              <div className="phone-scroll prefs">{form}</div>
            </PhonePage>
          ) : (
            form
          )}
          {!draft && !rows.length && (
            <button
              onClick={start}
              className="mt-16 grid w-full justify-items-center gap-3 text-muted-foreground"
            >
              <CalendarClock size={55} className="text-primary" />
              {t.common.add} · {m('countdown')}
            </button>
          )}
          {rows.map(({ days, occurrence, ...event }) => (
            <div key={event.id} className="card-stack flex items-center gap-3">
              <SymbolFor event={event} />
              <button className="min-w-0 flex-1 text-left" onClick={() => edit(event)}>
                <strong>{event.title}</strong>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatDateByPattern(occurrence)} · {repeat[event.repeat]}
                </p>
              </button>
              <span className="text-lg font-bold text-primary">
                {days ? days + ' ' + t.common.daysShort : t.common.today}
              </span>
              {(!phone || more) && (
                <>
                  <button
                    aria-label={m('pin')}
                    aria-pressed={event.pin}
                    onClick={() => put({ ...event, pin: !event.pin })}
                  >
                    <Pin size={17} fill={event.pin ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    aria-label={t.common.delete}
                    onClick={async () => {
                      if (!(await ask(t.common.delete + ' · ' + m('countdown'), event.title)))
                        return
                      configure({ events: mobile().events.filter((e) => e.id !== event.id) })
                      if (draft?.id === event.id) edit(null)
                    }}
                  >
                    <Trash2 size={17} />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function SymbolFor({ event }: { event: Countdown }) {
  const Icon = symbols[event.kind ?? (event.anniversary ? 'anniversary' : 'countdown')]
  return <Icon size={18} className="shrink-0 text-primary" />
}
