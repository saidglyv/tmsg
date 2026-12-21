import { Button } from '@/components/ui/button'
import { Choice } from '@/components/ui/fields'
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
      className="prefs editor"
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
      <div className="editor-body">
        <input
          className="field"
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
              className="field"
              maxLength={100}
              aria-label={m('tag')}
              value={entry.tag}
              placeholder={m('tag')}
              onChange={(e) => edit({ ...entry, tag: e.target.value })}
            />
            <div className="setting-group">
              <Choice
                label={t.tasks.project}
                value={entry.project}
                onChange={(next) => edit({ ...entry, project: next })}
                options={[
                  ['', t.common.all],
                  ['inbox', t.nav.inbox],
                  ...projects.map((p) => [p.id, p.name] as const),
                ]}
              />
              <Choice
                label={t.tasks.changePriority}
                value={entry.priority}
                onChange={(next) => edit({ ...entry, priority: +next })}
                options={[
                  ...([0, 1, 2, 3] as const).map(
                    (n) => [n, '≥ ' + getPriorityLabel(n, t)] as const
                  ),
                ]}
              />
            </div>
          </>
        )}
      </div>
      <div className="editor-footer">
        <Button type="submit" disabled={!title}>
          {initial ? t.common.save : t.common.add}
        </Button>
      </div>
    </form>
  )
}
