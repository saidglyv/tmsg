import { useConfirmation } from '@/lib/confirmation'
import { useState } from 'react'
import { ChevronUp, ChevronDown, Trash2 } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { configure, mobile, useMobile } from '@/stores/mobile'
import { createId } from '@/lib/utils'
import type { Task } from '@/types'
import type { Mobile } from '@/lib/mobile-model'

type ListPrefs = Mobile['views'][string]
export function ListOptions({
  scope,
  tasks,
  group,
}: {
  scope: string
  tasks: Task[]
  group: () => void
}) {
  const { t, m } = useTranslation()
  const ask = useConfirmation()
  const p = useMobile()
  const view = p.views[scope] ?? {}
  const sections = view.sections ?? []
  const [name, setName] = useState('')
  const update = (patch: Partial<ListPrefs>) => {
    const { views } = mobile()
    configure({ views: { ...views, [scope]: { ...views[scope], ...patch } } })
  }
  function assign(id: string, destination: string) {
    update({
      sections: sections.map((section) => ({
        ...section,
        items:
          section.id === destination
            ? [...section.items.filter((x) => x !== id), id]
            : section.items.filter((x) => x !== id),
      })),
    })
    group()
  }
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button
          className="pill"
          aria-pressed={!!view.details}
          onClick={() => update({ details: !view.details })}
        >
          {m('details')}
        </button>
        <button
          className="pill"
          aria-pressed={!!view.done}
          onClick={() => update({ done: !view.done })}
        >
          {t.nav.completed}
        </button>
        <select
          aria-label={m('backdrop')}
          value={view.scene ?? ''}
          onChange={(e) => update({ scene: (e.target.value || undefined) as ListPrefs['scene'] })}
        >
          <option value="">{m('backdrop')}</option>
          {(['plain', 'city', 'spring', 'autumn'] as const).map((s) => (
            <option key={s} value={s}>
              {m(s)}
            </option>
          ))}
        </select>
      </div>
      <details>
        <summary>
          {m('section')} · {sections.length}
        </summary>
        <form
          className="pref-row"
          onSubmit={(e) => {
            e.preventDefault()
            if (!name.trim() || sections.some((s) => s.title === name.trim())) return
            update({ sections: [...sections, { id: createId(), title: name.trim(), items: [] }] })
            setName('')
            group()
          }}
        >
          <input
            className="min-w-0 flex-1"
            value={name}
            maxLength={120}
            placeholder={m('section')}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            className="pill"
            disabled={!name.trim() || sections.some((s) => s.title === name.trim())}
          >
            + {t.common.add}
          </button>
        </form>
        {sections.map((s, i) => (
          <div key={s.id} className="pref-row">
            <input
              className="min-w-0 flex-1"
              defaultValue={s.title}
              maxLength={120}
              aria-label={s.title}
              onBlur={(e) => {
                const title = e.target.value.trim()
                if (!title || sections.some((row) => row.id !== s.id && row.title === title))
                  e.target.value = s.title
                else
                  update({ sections: sections.map((row) => (row === s ? { ...s, title } : row)) })
              }}
            />
            {[-1, 1].map((step) => (
              <button
                key={step}
                disabled={!sections[i + step]}
                aria-label={step < 0 ? '↑' : '↓'}
                onClick={() => {
                  const next = [...sections]
                  next.splice(i, 1)
                  next.splice(i + step, 0, s)
                  update({ sections: next })
                }}
              >
                {step < 0 ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
              </button>
            ))}
            <button
              aria-label={t.common.delete}
              onClick={async () => {
                if (await ask(t.common.delete, s.title))
                  update({
                    sections: mobile().views[scope]?.sections?.filter((x) => x.id !== s.id),
                  })
              }}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        {!!sections.length &&
          tasks.map((task) => (
            <label key={task.id} className="pref-row">
              <span className="min-w-0 flex-1 truncate">{task.title}</span>
              <select
                className="max-w-[50%]"
                value={sections.find((x) => x.items.includes(task.id))?.id ?? ''}
                onChange={(e) => assign(task.id, e.target.value)}
              >
                <option value="">{t.common.none}</option>
                {sections.map((s) => (
                  <option value={s.id} key={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
          ))}
      </details>
    </div>
  )
}
