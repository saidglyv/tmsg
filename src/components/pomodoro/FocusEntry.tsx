import { Disclosure } from '@/components/ui/fields'
import { DateField } from '@/components/ui/DateField'
import { useState } from 'react'
import { Timer, Coffee, BookOpen, Trash2 } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { useMobile, configure } from '@/stores/mobile'
import { useFocusStore } from '@/stores/useFocusStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { getPomodoroModeLabels } from '@/lib/constants'
import { getTodayISO } from '@/lib/date-utils'
import { createId } from '@/lib/utils'
import type { Mobile } from '@/lib/mobile-model'
const icons = { timer: Timer, coffee: Coffee, book: BookOpen }

export function TimerPresets() {
  const { t, m } = useTranslation()
  const { timers } = useMobile()
  const running = useFocusStore((s) => s.isRunning || s.watchStart !== null)
  const mode = useFocusStore((s) => s.mode)
  const minutes = useFocusStore((s) => s.durations[mode])
  const [icon, choose] = useState<Mobile['timers'][number]['icon']>('timer')
  const [title, edit] = useState('')
  return (
    <Disclosure
      className="prefs"
      title={
        <>
          {t.nav.pomodoro} · {m('template')} ({timers.length})
        </>
      }
    >
      {timers.map((row) => {
        const Icon = icons[row.icon]
        return (
          <div key={row.id} className="pref-row">
            <button
              disabled={running}
              className="flex items-center gap-2"
              onClick={() => {
                const state = useFocusStore.getState()
                state.setDuration(row.mode, row.minutes)
                state.setMode(row.mode)
              }}
            >
              <Icon size={16} />
              {row.title} · {row.minutes} {t.common.minutesShort}
            </button>
            <button
              aria-label={t.common.delete}
              onClick={() => configure({ timers: timers.filter((x) => x.id !== row.id) })}
            >
              <Trash2 size={15} />
            </button>
          </div>
        )
      })}
      <form
        className="mb-3 space-y-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!title.trim()) return
          configure({
            timers: [...timers, { id: createId(), title: title.trim(), mode, minutes, icon }],
          })
          edit('')
        }}
      >
        <p>
          {getPomodoroModeLabels(mode, t).label} · {minutes} {t.common.minutesShort}
        </p>
        <div className="flex gap-1">
          {(['timer', 'coffee', 'book'] as const).map((key) => {
            const Icon = icons[key]
            return (
              <button
                className="pill"
                type="button"
                key={key}
                aria-label={m(`${key}Icon`)}
                aria-pressed={key === icon}
                onClick={() => choose(key)}
              >
                <Icon size={16} />
              </button>
            )
          })}
        </div>
        <input
          value={title}
          maxLength={60}
          placeholder={m('label')}
          onChange={(e) => edit(e.target.value)}
        />
        <button className="pill" disabled={!title.trim()}>
          {t.common.save}
        </button>
      </form>
    </Disclosure>
  )
}

export function FocusEntry({ expanded }: { expanded?: boolean }) {
  const { t, m } = useTranslation()
  const linked = useFocusStore((s) => s.linkedTaskId)
  const task = useTaskStore((s) => s.tasks.find((t) => t.id === linked))
  const [day, choose] = useState(getTodayISO())
  const [time, at] = useState(() => new Date().toTimeString().slice(0, 5))
  const [minutes, duration] = useState(25)
  const [now, tick] = useState(Date.now)
  const end = new Date(day + 'T' + time)
  const valid =
    Number.isFinite(+end) &&
    +end <= now &&
    Number.isInteger(minutes) &&
    minutes > 0 &&
    minutes <= 1440
  return (
    <Disclosure
      defaultOpen={expanded}
      className="prefs"
      onToggle={() => tick(Date.now())}
      title={<>+ {t.pomodoro.logTitle}</>}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid) return
          useFocusStore.getState().importFocusSessions(
            [
              {
                id: createId(),
                task_id: task?.id ?? null,
                task_title: task?.title ?? null,
                mode: 'focus',
                date: day,
                duration_min: minutes,
                started_at: new Date(+end - minutes * 60000).toISOString(),
                completed_at: end.toISOString(),
              },
            ],
            'merge'
          )
          if (task) useTaskStore.getState().addFocusMinutesToTask(task.id, minutes)
          e.currentTarget.closest('details')?.removeAttribute('open')
        }}
      >
        <p>{task?.title ?? t.pomodoro.freeFocus}</p>
        <label className="pref-row">
          {m('date')}
          <DateField
            type="date"
            max={getTodayISO()}
            value={day}
            onChange={(e) => choose(e.target.value)}
          />
        </label>
        <label className="pref-row">
          {m('end')}
          <DateField
            type="time"
            value={time}
            onChange={(e) => {
              tick(Date.now())
              at(e.target.value)
            }}
          />
        </label>
        <label className="pref-row">
          {t.tasks.duration} · {t.common.minutesShort}
          <input
            type="number"
            min={1}
            max={1440}
            value={minutes}
            onChange={(e) => duration(+e.target.value)}
          />
        </label>
        <button className="pill" disabled={!valid}>
          {t.common.save}
        </button>
      </form>
    </Disclosure>
  )
}
