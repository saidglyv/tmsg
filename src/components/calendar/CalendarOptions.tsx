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
export function CalendarOptions({ tasks, first, last }: { tasks: Task[]; first: string; last: string }) {
  const { t, m } = useTranslation()
  const p = useMobile()
  const [ids, pick] = useState<string[]>([])
  const rows = tasks
    .filter((x) => x.due_date && x.due_date >= first && x.due_date <= last)
    .sort((a, b) => (a.due_date! + (a.due_time ?? '')).localeCompare(b.due_date! + (b.due_time ?? '')))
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
        <label className="pref-row">
          {t.projects.colorLabel}
          <select
            value={p.calendarColors}
            onChange={(e) => configure({ calendarColors: e.target.value as typeof p.calendarColors })}
          >
            <option value="project">{t.tasks.project}</option>
            <option value="priority">{t.tasks.changePriority}</option>
            <option value="accent">{t.settings.appearance.accentColor}</option>
          </select>
        </label>
        <label className="pref-row">
          + {m('zone')}
          <select
            className="max-w-44"
            value={p.calendarZone ?? ''}
            onChange={(e) => configure({ calendarZone: e.target.value || undefined })}
          >
            <option value="">{t.common.none}</option>
            {['UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [])].map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>
        </label>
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
                  <input
                    type="checkbox"
                    checked={ids.includes(row.id)}
                    onChange={(e) =>
                      pick(e.target.checked ? [...ids, row.id] : ids.filter((x) => x !== row.id))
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
