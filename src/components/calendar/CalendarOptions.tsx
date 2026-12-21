import { Choice, ToggleSwitch } from '@/components/ui/fields'
import { useState } from 'react'
import { Settings2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Switches } from '@/components/settings/MobileSettings'
import { ShareText } from '@/components/ui/DeviceActions'
import { useTranslation } from '@/i18n/useTranslation'
import { configure, useMobile } from '@/stores/mobile'
import { triggerFileDownload } from '@/lib/backup-utils'
import type { Task } from '@/types'
export function CalendarOptions({
  tasks,
  first,
  last,
}: {
  tasks: Task[]
  first: string
  last: string
}) {
  const { t, m } = useTranslation()
  const p = useMobile()
  const [ids, pick] = useState<string[]>([])
  const rows = tasks
    .filter((x) => x.due_date && x.due_date >= first && x.due_date <= last)
    .sort((a, b) =>
      (a.due_date! + (a.due_time ?? '')).localeCompare(b.due_date! + (b.due_time ?? ''))
    )
  const chosen = rows.filter((x) => ids.includes(x.id))
  return (
    <Dialog onOpenChange={() => pick([])}>
      <DialogTrigger asChild>
        <button className="pill" aria-label={t.nav.settings}>
          <Settings2 size={16} />
        </button>
      </DialogTrigger>
      <DialogContent className="prefs max-h-[85dvh] overflow-y-auto">
        <DialogTitle>{t.nav.calendar}</DialogTitle>
        <DialogDescription>
          {first} — {last}
        </DialogDescription>
        <Switches
          items={[
            ['calendarDetails', m('details')],
            ['calendarChecks', t.tasks.subtasks],
            ['calendarRepeats', t.tasks.recurrence],
            ['calendarFocus', t.pomodoro.logTitle],
            ['showDone', t.nav.completed],
          ]}
        />
        <Choice
          label={t.projects.colorLabel}
          value={p.calendarColors}
          onChange={(next) => configure({ calendarColors: next as typeof p.calendarColors })}
          options={[
            ['project', t.tasks.project],
            ['priority', t.tasks.changePriority],
            ['accent', t.settings.appearance.accentColor],
          ]}
        />
        <Choice
          label={m('zone')}
          value={p.calendarZone ?? ''}
          onChange={(next) => configure({ calendarZone: next || undefined })}
          options={[
            ['', t.common.none],
            ...['UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [])].map(
              (zone) => [zone, zone] as const
            ),
          ]}
        />
        {!!rows.length && (
          <>
            <div className="pref-row">
              <button
                className="pill"
                onClick={() => pick(chosen.length === rows.length ? [] : rows.map((x) => x.id))}
              >
                {t.common.all} · {chosen.length}/{rows.length}
              </button>
              {!!chosen.length && (
                <>
                  <ShareText
                    text={chosen
                      .map((x) => [x.due_date, x.due_time, x.title].filter(Boolean).join(' '))
                      .join('\n')}
                  />
                  <button
                    className="pill"
                    onClick={async () => {
                      const { toCalendar } = await import('@/lib/calendar-files')
                      triggerFileDownload(
                        'tmsg-' + first + '.ics',
                        toCalendar(chosen),
                        'text/calendar;charset=utf-8'
                      )
                    }}
                  >
                    ↓ ICS
                  </button>
                </>
              )}
            </div>
            <div>
              {rows.map((row) => (
                <label key={row.id} className="pref-row">
                  <ToggleSwitch
                    checked={ids.includes(row.id)}
                    onChange={(checked) =>
                      pick(checked ? [...ids, row.id] : ids.filter((x) => x !== row.id))
                    }
                  />
                  <span className="min-w-0 flex-1 truncate">{row.title}</span>
                  <small>{row.due_date}</small>
                </label>
              ))}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
