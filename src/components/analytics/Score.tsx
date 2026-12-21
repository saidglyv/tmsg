import { Disclosure } from '@/components/ui/fields'
import { Medal, Flame, CheckCheck, Timer } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { report } from '@/lib/organizer'
import type { Task, FocusSession, Habit } from '@/types'
export function Score({
  tasks,
  sessions,
  habits,
  today,
}: {
  tasks: Task[]
  sessions: FocusSession[]
  habits: Habit[]
  today: string
}) {
  const { t, m, locale } = useTranslation()
  const { score, level, badges, week } = report(tasks, sessions, habits, today)
  const criteria = [
    t.nav.completed + ' × 1',
    t.nav.completed + ' × 10',
    t.nav.pomodoro + ' · 25 ' + t.common.minutesShort,
    t.nav.habits + ' × 7',
  ]
  return (
    <section className="card-stack mx-auto mb-4 max-w-6xl">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <strong className="text-primary">
          {m('score')} · {score}
        </strong>
        <span className="mr-auto">
          {m('level')} {level}
        </span>
        <span>
          {t.nav.completed} · {tasks.filter((task) => task.is_completed).length}
        </span>
      </div>
      <Disclosure
        className="mt-3 text-xs"
        title={
          <>
            {[CheckCheck, Medal, Timer, Flame].map((Icon, i) => (
              <Icon
                key={i}
                size={22}
                aria-label={criteria[i]}
                className={badges[i] ? 'text-amber-500' : 'text-muted-foreground/40'}
              />
            ))}
            <span className="ml-auto">
              {m('badges')} · {badges.filter(Boolean).length}/4
            </span>
          </>
        }
      >
        {criteria.map((label, i) => (
          <p key={label} className="mt-2">
            {badges[i] ? '✓' : '○'} {label}
          </p>
        ))}
      </Disclosure>
      {!badges.some(Boolean) && (
        <p className="mt-2 text-xs text-muted-foreground">{m('firstBadge')}</p>
      )}
      <div className="mt-4 grid grid-cols-7 gap-2">
        {week.map((d) => (
          <div key={d.date} className="text-center text-xs">
            <div className="flex h-16 items-end justify-center gap-1">
              {(['done', 'minutes'] as const).map((key, i) => (
                <div
                  key={key}
                  className={'w-2 rounded-t-md ' + (i ? 'bg-teal-500' : 'bg-primary')}
                  style={{
                    height:
                      Math.max(0, (100 * d[key]) / Math.max(1, ...week.map((x) => x[key]))) + '%',
                  }}
                />
              ))}
            </div>
            <p>{new Date(d.date + 'T12:00').toLocaleDateString(locale, { weekday: 'short' })}</p>
            <span className="text-primary">{d.done}</span> ·{' '}
            <span className="text-teal-500">{d.minutes}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-center text-xs">
        {t.nav.completed} · {t.nav.pomodoro} ({t.common.minutesShort})
      </p>
    </section>
  )
}
