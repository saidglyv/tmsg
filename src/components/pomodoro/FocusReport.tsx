import { Disclosure } from '@/components/ui/fields'
import { useIsMobileViewport } from '../ui/responsive-modal'
import { DateField } from '@/components/ui/DateField'
import { useMemo, useState } from 'react'
import { useTranslation } from '@/i18n/useTranslation'
import { useFocusStore } from '@/stores/useFocusStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { focusRange, focusReport } from '@/lib/focus-report'
import { parseISODate, addDaysISO } from '@/lib/date-utils'
import { ShareText } from '@/components/ui/DeviceActions'
import { useTodayISO } from '@/hooks/useTodayISO'
import { useMobile } from '@/stores/mobile'

export function FocusReport() {
  const { t, m } = useTranslation()
  const phone = useIsMobileViewport()
  const today = useTodayISO()
  const [range, choose] = useState(() => focusRange(today, phone ? 'day' : 'week'))
  const [selected, select] = useState('')
  const log = useFocusStore((s) => s.focus_sessions)
  const tasks = useTaskStore((s) => s.tasks)
  const lists = useTaskStore((s) => s.projects)
  const prefs = useMobile()
  const r = useMemo(() => focusReport(log, tasks, range.start, range.end), [log, tasks, range])
  const all = useMemo(() => focusReport(log, tasks, '1970-01-01', today), [log, tasks, today])
  const prev = addDaysISO(-1)
  const unit = t.common.minutesShort
  const peak = Math.max(1, ...(r?.bars.map((d) => d.minutes) ?? []))
  const peakHour = Math.max(1, ...(r?.hours ?? []))
  const year = focusRange(today, 'year')
  const peakDay = Math.max(
    1,
    ...[...(all?.days ?? [])].filter(([date]) => date >= year.start).map((x) => x[1])
  )
  const streakDays = Array.from(
    { length: Math.round((Date.parse(today) - Date.parse(year.start)) / 86400000) + 1 },
    (_, n) => addDaysISO(n, parseISODate(year.start)!)
  )
  const yesterday = all?.days.get(prev) ?? 0
  const delta = (all?.days.get(today) ?? 0) - yesterday
  return (
    <section className="prefs card-stack min-w-0 space-y-2">
      <div className="flex justify-between gap-2 text-sm">
        <span>
          {t.common.yesterday} · {yesterday} {unit}
        </span>
        <strong className="text-primary">
          {delta > 0 ? '+' : ''}
          {delta} {unit}
        </strong>
      </div>
      <p className="text-xs text-muted-foreground">
        {m('total')} · {all?.total} {unit} · {all?.sessions.length} {t.pomodoro.focusSessionsUnit}
      </p>
      <Disclosure
        defaultOpen={phone}
        title={
          <>
            {m('period')} · {t.nav.analytics}
          </>
        }
      >
        <div className="flex flex-wrap gap-1">
          {(['day', 'week', 'month', 'year'] as const).map((k) => {
            const period = focusRange(today, k)
            return (
              <button
                className="pill"
                key={k}
                aria-pressed={range.start === period.start && range.end === today}
                onClick={() => {
                  choose(period)
                  select('')
                }}
              >
                {k === 'day' || k === 'week' ? t.calendar[k] : m(k)}
              </button>
            )
          })}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(['start', 'end'] as const).map((k) => (
            <label className="min-w-0 text-xs" key={k}>
              {m(k)}
              <DateField
                className="block w-full"
                type="date"
                min={k === 'end' ? range.start : '1970-01-01'}
                max={k === 'start' ? range.end : today}
                value={range[k]}
                onChange={(e) => {
                  choose({ ...range, [k]: e.target.value })
                  select('')
                }}
              />
            </label>
          ))}
        </div>
        {!r ? (
          <p role="alert">
            {m('start')} ≤ {m('end')}
          </p>
        ) : (
          <>
            <div className="pref-row">
              <strong>
                {r.total} {unit} · {r.sessions.length} {t.pomodoro.focusSessionsUnit}
              </strong>
              <ShareText
                text={[
                  t.nav.pomodoro,
                  range.start + ' — ' + range.end,
                  r.total + ' ' + unit,
                  m('dailyMean') + ' · ' + r.average + ' ' + unit,
                ].join('\n')}
              />
            </div>
            <div className="text-xs text-muted-foreground">
              {m('dailyMean')} · {r.total && !r.average ? '< 0.1' : r.average} {unit}
            </div>
            {phone && !r.sessions.length && <div className="report-empty">{t.common.none}</div>}
            <div className="mt-3 flex h-24 items-end gap-0.5 border-b border-border">
              {(range.start === range.end
                ? r.hours.map((minutes, i) => ({ from: i + ':00', to: i + ':00', minutes }))
                : r.bars
              ).map((bar) => {
                const tooltip =
                  (bar.from === bar.to ? bar.from : bar.from + ' — ' + bar.to) +
                  ' · ' +
                  bar.minutes +
                  ' ' +
                  unit
                return (
                  <button
                    key={bar.from}
                    aria-label={tooltip}
                    title={tooltip}
                    onClick={() => select(tooltip)}
                    className="flex h-full flex-1 items-end"
                  >
                    <span
                      className="w-full rounded-t-sm bg-primary"
                      style={{
                        height: bar.minutes
                          ? Math.max(
                              3,
                              (100 * bar.minutes) / (range.start === range.end ? peakHour : peak)
                            ) + '%'
                          : '1px',
                        opacity: bar.minutes ? 1 : 0.2,
                      }}
                    />
                  </button>
                )
              })}
            </div>
            <div className="flex justify-between text-[10px] text-muted-foreground">
              {range.start === range.end ? (
                <>
                  <span>00</span>
                  <span>12</span>
                  <span>23</span>
                </>
              ) : (
                <>
                  <span>{range.start}</span>
                  <span>{range.end}</span>
                </>
              )}
            </div>
            {selected && (
              <p className="text-xs text-primary" role="status">
                {selected}
              </p>
            )}
            <h3>{m('hoursFocus')}</h3>
            <div className="grid grid-cols-8 gap-1">
              {r.hours.map((n, i) => (
                <button
                  key={i}
                  className="rounded py-1 text-[10px]"
                  onClick={() => select(i + ':00 · ' + n + ' ' + unit)}
                  style={{
                    background:
                      'color-mix(in srgb,var(--primary) ' +
                      (4 + (50 * n) / peakHour) +
                      '%,transparent)',
                  }}
                >
                  {String(i).padStart(2, '0')}
                </button>
              ))}
            </div>
            <h3>{t.nav.projects}</h3>
            {r.ranking.map(([id, n]) => (
              <div key={id ?? 'inbox'} className="pref-row">
                <span className="truncate">
                  {id === ''
                    ? t.pomodoro.freeFocus
                    : (lists.find((x) => x.id === id)?.name ?? t.nav.inbox)}
                </span>
                <span>
                  {n} {unit} · {Math.round((n / Math.max(r.total, 1)) * 100)}%
                </span>
              </div>
            ))}
            <Disclosure
              title={
                <>
                  {t.pomodoro.logTitle} · {r.sessions.length}
                </>
              }
            >
              {r.sessions.map((s) => (
                <div key={s.id} className="border-b border-border py-2 text-xs">
                  <div>
                    {s.date} · {s.duration_min} {unit} · {s.task_title || t.pomodoro.freeFocus}
                  </div>
                  {prefs.sessions[s.id]?.note}
                </div>
              ))}
            </Disclosure>
          </>
        )}
        <h3>
          {m('year')} · {year.start} — {today}
        </h3>
        <div
          className="grid grid-flow-col grid-rows-7 gap-px"
          style={{ gridAutoColumns: 'minmax(0,1fr)' }}
        >
          {streakDays.map((day) => {
            const minutes = all?.days.get(day) ?? 0
            const label = day + ' · ' + minutes + ' ' + unit
            return (
              <button
                key={day}
                title={label}
                aria-label={label}
                className="h-3 rounded-[1px] bg-primary"
                style={{ opacity: minutes ? 0.3 + (0.7 * minutes) / peakDay : 0.085 }}
                onClick={() => {
                  choose({ start: day, end: day })
                  select(label)
                }}
              />
            )
          })}
        </div>
      </Disclosure>
    </section>
  )
}
