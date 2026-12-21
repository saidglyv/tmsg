import { Disclosure } from '@/components/ui/fields'
import { useTodayISO } from '@/hooks/useTodayISO'
import { useTranslation } from '@/i18n/useTranslation'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { useUiStore } from '@/stores/useUiStore'
import { useMobile } from '@/stores/mobile'
import { ArrowUpRight } from 'lucide-react'

export function PlannerHelp() {
  const { m, t } = useTranslation()
  const today = useTodayISO()
  const p = useMobile()
  const tasks = useTaskStore((s) => s.tasks)
  const candidates = tasks
    .filter(
      (x) =>
        !x.is_completed &&
        !p.tasks[x.id]?.skip &&
        !p.tasks[x.id]?.note &&
        (!x.due_date || x.due_date <= today)
    )
    .sort(
      (a, b) =>
        (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || b.priority - a.priority
    )
  return (
    <section className="prefs space-y-4">
      <h3>{m('coach')}</h3>
      <article className="card-stack">
        <strong>
          {m('recommend')} · {candidates.length}
        </strong>
        <p className="mb-3 text-xs text-muted-foreground">
          {candidates.length ? m('planNext') : t.tasks.emptyListTitle}
        </p>
        {candidates.map((task) => (
          <button
            key={task.id}
            className="pref-row w-full text-left"
            onClick={() => {
              useSettingsStore.getState().setSettingsOpen(false)
              const ui = useUiStore.getState()
              ui.setActiveView({ type: 'smart', id: 'all' })
              ui.selectTask(task.id)
            }}
          >
            <span className="min-w-0 flex-1 truncate">{task.title}</span>
            <span className="text-xs text-muted-foreground">
              {task.due_date ?? t.calendar.unscheduled} · P{4 - task.priority}
            </span>
            <ArrowUpRight size={14} />
          </button>
        ))}
      </article>
      <h3>{m('guide')}</h3>
      {[
        [m('quick'), t.tasks.quickAddPlaceholder],
        [t.nav.calendar, t.calendar.unscheduledHint],
        [t.nav.matrix, m('matrixTip')],
        [t.nav.pomodoro, t.pomodoro.emptyLogHint],
        [t.nav.habits, t.habits.emptyHint],
        [m('reminders'), m('help')],
        [m('feeds'), m('feedHelp')],
      ].map(([label, body]) => (
        <Disclosure className="card-stack" key={label} title={<>{label}</>}>
          <p className="py-2 text-sm">{body}</p>
        </Disclosure>
      ))}
    </section>
  )
}
