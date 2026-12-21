import { useState } from 'react'
import { useTranslation } from '@/i18n/useTranslation'
import { useTaskStore } from '@/stores/useTaskStore'
import { configure, useMobile } from '@/stores/mobile'
import { createId } from '@/lib/utils'
import { getPriorityLabel } from '@/lib/constants'
import type { Mobile } from '@/lib/mobile-model'

export type EntryKind = 'tag' | 'filter'
export function ListEntry({
  kind,
  onSave,
  initial,
}: {
  kind: EntryKind
  onSave?: (id: string) => void
  initial?: Mobile['filters'][number]
}) {
  const { m, t } = useTranslation()
  const prefs = useMobile()
  const projects = useTaskStore((s) => s.projects)
  const [entry, edit] = useState(initial ?? { title: '', tag: '', project: '', priority: 0 })
  const isTag = kind === 'tag'
  const title = entry.title
    .trim()
    .replace(isTag ? /^#+/ : /^$/, '')
    .trim()
  return (
    <form
      className="prefs grid gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!title) return
        const id = isTag ? title : (initial?.id ?? createId())
        if (isTag) configure({ tags: [...new Set([...prefs.tags, title])] })
        else
          configure({
            filters: [
              ...prefs.filters.filter((x) => x.id !== id),
              { ...entry, title, tag: entry.tag.trim().replace(/^#+/, ''), id },
            ],
          })
        edit({ title: '', tag: '', project: '', priority: 0 })
        onSave?.(id)
      }}
    >
      <input
        required
        maxLength={100}
        autoFocus={!!onSave}
        aria-label={isTag ? m('addTag') : m('label')}
        value={entry.title}
        placeholder={isTag ? m('addTag') : m('label')}
        onChange={(e) => edit({ ...entry, title: e.target.value })}
      />
      {!isTag && (
        <>
          <input
            maxLength={100}
            aria-label={m('tag')}
            value={entry.tag}
            placeholder={m('tag')}
            onChange={(e) => edit({ ...entry, tag: e.target.value })}
          />
          <select
            aria-label={t.tasks.project}
            value={entry.project}
            onChange={(e) => edit({ ...entry, project: e.target.value })}
          >
            <option value="">{t.common.all}</option>
            <option value="inbox">{t.nav.inbox}</option>
            {projects.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <select
            aria-label={t.tasks.changePriority}
            value={entry.priority}
            onChange={(e) => edit({ ...entry, priority: +e.target.value })}
          >
            {([0, 1, 2, 3] as const).map((n) => (
              <option key={n} value={n}>
                ≥ {getPriorityLabel(n, t)}
              </option>
            ))}
          </select>
        </>
      )}
      <button disabled={!title} className="min-h-10 rounded-xl bg-primary text-primary-foreground">
        {initial ? t.common.save : t.common.add}
      </button>
    </form>
  )
}
