import { useTranslation } from '@/i18n/useTranslation'
import { useDeviceAppearance, widgetData } from '@/lib/android'
import { useTaskStore } from '@/stores/useTaskStore'
import { useHabitsStore } from '@/stores/useHabitsStore'
import { useFocusStore } from '@/stores/useFocusStore'
import { configure, useMobile } from '@/stores/mobile'
export function Widgets() {
  const { m, t } = useTranslation()
  const projects = useTaskStore((s) => s.projects)
  const canPin = useDeviceAppearance((s) => s.pinnable)
  useTaskStore((s) => s.tasks)
  useHabitsStore((s) => s.habits)
  useFocusStore((s) => s.focus_sessions)
  const p = useMobile()
  return (
    <section className="prefs">
      <label className="pref-row">
        {m('quick')} · {t.tasks.project}
        <select
          className="max-w-44"
          value={p.widgetList ?? ''}
          onChange={(e) => configure({ widgetList: e.target.value || undefined })}
        >
          <option value="">{t.nav.inbox}</option>
          {projects.map((pr) => (
            <option key={pr.id} value={pr.id}>
              {pr.name}
            </option>
          ))}
        </select>
      </label>
      <h3>Android · {m('preview')}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {Object.entries(widgetData()).map(([key, [title, body]]) => (
          <article key={key} className="rounded-2xl bg-[#181d46] p-4 text-white">
            <h4 className="mb-3 flex items-center justify-between font-semibold text-[#30ebd1]">
              tmsg · {title}
              {canPin && (
                <button
                  onClick={() =>
                    window.TmsgNative?.postMessage(JSON.stringify({ op: 'pinWidget', id: key }))
                  }
                >
                  + {m('pin')}
                </button>
              )}
            </h4>
            <p className="line-clamp-7 whitespace-pre-line">{body}</p>
          </article>
        ))}
      </div>
    </section>
  )
}
