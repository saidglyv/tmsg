import { useState, useRef, type ComponentProps } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react'
import {
  getTodayISO,
  getWeekDatesISO,
  parseISODate,
  addDaysISO,
  formatDateISO,
} from '@/lib/date-utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useTranslation } from '@/i18n/useTranslation'
import { useIsMobileViewport, ResponsiveModal } from './responsive-modal'
import { weekGesture } from '@/lib/swipe'
import { ClockDial } from '../tasks/ClockDial'

type Selection = {
  value: string
  change: (iso: string) => void
  min?: string | number
  max?: string | number
}

export function WeekStrip({ value, change }: Selection) {
  const { locale } = useTranslation()
  const week = useSettingsStore((s) => s.cloud.weekStart)
  const point = useRef<{ x: number; y: number } | null>(null)
  return (
    <div
      className="phone-week"
      onTouchStart={(e) => {
        point.current =
          e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
      }}
      onTouchCancel={() => {
        point.current = null
      }}
      onTouchEnd={(e) => {
        const start = point.current
        point.current = null
        if (!start || e.touches.length) return
        const touch = e.changedTouches[0]
        const action = weekGesture(touch.clientX - start.x, touch.clientY - start.y)
        // WebView sometimes suppresses the synthetic click just after a fling.
        // Resolve a touch here, keeping click for keyboard, mouse and accessibility.
        if (e.cancelable) e.preventDefault()
        if (action === 'tap') {
          const day = (e.target as Element).closest('button')?.value
          if (day) change(day)
        } else if (action !== 'cancel')
          change(addDaysISO(action === 'previous' ? -7 : 7, parseISODate(value)!))
      }}
    >
      {getWeekDatesISO(value, week).map((date) => (
        <button
          key={date}
          value={date}
          type="button"
          aria-pressed={date === value}
          onClick={() => change(date)}
        >
          <small>{parseISODate(date)!.toLocaleDateString(locale, { weekday: 'short' })}</small>
          <span>{Number(date.slice(-2))}</span>
        </button>
      ))}
    </div>
  )
}

export function DateGrid({ value, change, min, max }: Selection) {
  const { locale, t } = useTranslation()
  const week = useSettingsStore((s) => s.cloud.weekStart)
  const [anchor, go] = useState((value || getTodayISO()).slice(0, 7) + '-01')
  const base = parseISODate(anchor)!
  const shift = (by: number) =>
    go(formatDateISO(new Date(base.getFullYear(), base.getMonth() + by, 1)))
  const dates = getWeekDatesISO(anchor, week)
  const first = parseISODate(dates[0])!
  return (
    <div className="phone-date">
      <div className="flex items-center">
        <button
          type="button"
          className="flex-1 text-left font-semibold"
          onClick={() => go(getTodayISO().slice(0, 7) + '-01')}
        >
          {base.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}
        </button>
        <button type="button" aria-label={t.common.back} onClick={() => shift(-1)}>
          <ChevronLeft />
        </button>
        <button type="button" aria-label="→" onClick={() => shift(1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center">
        {dates.map((x) => (
          <small key={x}>{parseISODate(x)!.toLocaleDateString(locale, { weekday: 'short' })}</small>
        ))}
        {Array.from({ length: 42 }, (_, i) => {
          const iso = addDaysISO(i, first)
          if (iso.slice(0, 7) !== anchor.slice(0, 7))
            return iso < anchor ? <span key={iso} /> : null
          return (
            <button
              key={iso}
              type="button"
              disabled={!!((min && iso < min) || (max && iso > max))}
              aria-pressed={value === iso}
              onClick={() => change(iso)}
            >
              <span>{Number(iso.slice(-2))}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function DateField({
  triggerText,
  ...props
}: Omit<ComponentProps<'input'>, 'onChange'> & {
  triggerText?: string
  onChange?: (event: { target: { value: string } }) => void
}) {
  const phone = useIsMobileViewport()
  const { t, m, locale } = useTranslation()
  const [open, show] = useState(false)
  const [local, set] = useState(String(props.defaultValue ?? ''))
  const clock = useRef<() => string>(null)
  const [draft, change] = useState('')
  const value = String(props.value ?? local)

  if (!phone) return <input {...props} />
  const time = props.type === 'time'
  const label = props['aria-label'] ?? (time ? m('clockTime') : t.tasks.dueDate)
  const commit = (next: string) => {
    set(next)
    props.onChange?.({ target: { value: next } })
    show(false)
  }
  return (
    <>
      <input type="hidden" name={props.name} disabled={props.disabled} value={value} />
      <button
        type="button"
        disabled={props.disabled}
        className="pill date-trigger"
        aria-label={triggerText ?? label}
        onClick={() => {
          const today = getTodayISO()
          const lower = typeof props.min === 'string' && today < props.min ? props.min : today
          const valid = typeof props.max === 'string' && lower > props.max ? props.max : lower
          change(value || (time ? '09:00' : valid))
          show(true)
        }}
      >
        {time ? <Clock3 size={17} /> : <CalendarDays size={17} />}
        {triggerText}
        <span>
          {value ? (time ? value : parseISODate(value)?.toLocaleDateString(locale)) : t.common.none}
        </span>
      </button>
      <ResponsiveModal centered={time} open={open} onOpenChange={show} title={label}>
        {open &&
          (time ? (
            <ClockDial value={draft} ref={clock} />
          ) : (
            <DateGrid value={draft} change={change} min={props.min} max={props.max} />
          ))}
        <div className="flex justify-between text-primary">
          <button
            disabled={props.required}
            type="button"
            className="pill"
            onClick={() => commit('')}
          >
            {t.common.clear}
          </button>
          <button type="button" className="pill" onClick={() => show(false)}>
            {t.common.cancel}
          </button>
          <button
            type="button"
            className="pill"
            disabled={
              !time && !!((props.min && draft < props.min) || (props.max && draft > props.max))
            }
            onClick={() => commit(time ? (clock.current?.() ?? draft) : draft)}
          >
            OK
          </button>
        </div>
      </ResponsiveModal>
    </>
  )
}
