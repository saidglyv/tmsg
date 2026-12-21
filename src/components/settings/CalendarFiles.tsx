import { Disclosure } from '@/components/ui/fields'
import { useConfirmation } from '@/lib/confirmation'
import { RefreshCw, Trash2 } from 'lucide-react'
import { calendarHosts, refreshCalendar, unsubscribe, useFeeds } from '@/lib/calendar-feeds'
import { useState } from 'react'
import { useTranslation } from '@/i18n/useTranslation'
import { useTaskStore } from '@/stores/useTaskStore'
import { triggerFileDownload } from '@/lib/backup-utils'
import { useSyncStore } from '@/stores/useSyncStore'

export function CalendarFiles() {
  const ask = useConfirmation()
  const { t, m, locale } = useTranslation()
  const { rows: feeds, ready } = useFeeds()
  const [busy, loading] = useState(false)
  const [url, setUrl] = useState('')
  const refresh = async (value: string, id?: string) => {
    loading(true)
    try {
      await refreshCalendar(value, id)
      if (!id) setUrl('')
      result(t.settings.dataTab.importSuccess)
    } catch {
      result(t.settings.dataTab.importError)
    } finally {
      loading(false)
    }
  }
  const [message, result] = useState('')
  const load = async (file: File) => {
    const owner = useSyncStore.getState().user?.id
    try {
      const { fromCalendar, parseTasksCsv, fromToDo } = await import('@/lib/calendar-files')
      const content = await file.text()
      const store = useTaskStore.getState()
      const rows = /\.ics$/i.test(file.name)
        ? fromCalendar(content)
        : /\.json$/i.test(file.name)
          ? fromToDo(content)
          : parseTasksCsv(content, store.projects)
      if (!rows.length || rows.length > 5000) throw Error('Empty')
      if (owner !== useSyncStore.getState().user?.id) return
      const keys = new Set(
        store.tasks.map((x) => JSON.stringify([x.title, x.due_date, x.due_time]))
      )
      const unique = rows.filter((x) => {
        const key = JSON.stringify([x.title.trim(), x.due_date, x.due_time])
        if (keys.has(key)) return false
        keys.add(key)
        return true
      })
      if (
        unique.length &&
        !(await ask(t.settings.dataTab.importModeMerge, file.name + ' · ' + unique.length, false))
      )
        return
      if (owner !== useSyncStore.getState().user?.id) return
      for (const row of unique) store.addTask(row)
      result(t.settings.dataTab.importSuccess + ' · ' + unique.length)
    } catch {
      result(t.settings.dataTab.importError)
    }
  }
  return (
    <section className="prefs card-stack">
      <h3>iCalendar · CSV · Microsoft To Do</h3>
      <p className="text-xs text-muted-foreground">
        tmsg / Todoist · CSV &nbsp; · &nbsp; Microsoft Graph · todoTask JSON
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          className="pill"
          onClick={async () => {
            const { toCalendar } = await import('@/lib/calendar-files')
            triggerFileDownload(
              'tmsg.ics',
              toCalendar(useTaskStore.getState().tasks),
              'text/calendar;charset=utf-8'
            )
          }}
        >
          ↓ iCalendar
        </button>
        <label className="pill cursor-pointer">
          ↑ CSV · ICS · To Do
          <input
            className="sr-only"
            type="file"
            accept=".csv,.ics,.json"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void load(file)
            }}
          />
        </label>
      </div>
      <h3>{m('feeds')}</h3>
      <p className="text-xs text-muted-foreground">
        {m('localFile')} · {m('feedHelp')}
      </p>
      <Disclosure title={<>HTTPS · ICS</>}>
        {calendarHosts.map((host) => (
          <p className="text-xs" key={host}>
            {host}
          </p>
        ))}
      </Disclosure>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void refresh(url)
        }}
        className="flex flex-wrap gap-2"
      >
        <input
          required
          type="url"
          className="flex-1"
          value={url}
          placeholder={m('source')}
          autoComplete="off"
          onChange={(e) => setUrl(e.target.value)}
        />
        <button className="pill" disabled={!ready || !url.trim() || busy}>
          {m('subscribe')}
        </button>
      </form>
      {feeds.map((row) => (
        <div key={row.id} className="pref-row">
          <div className="min-w-0 flex-1">
            <div className="truncate">
              {new URL(row.url).hostname} · {row.events.length}
            </div>
            <small>{new Date(row.updated).toLocaleString(locale)}</small>
            {row.error && <p className="text-destructive">{t.settings.dataTab.importError}</p>}
          </div>
          <button
            disabled={busy}
            aria-label={m('refresh')}
            onClick={() => void refresh(row.url, row.id)}
          >
            <RefreshCw size={16} />
          </button>
          <button
            aria-label={t.common.delete}
            onClick={async () => {
              if (await ask(t.common.delete, m('feeds') + ' · ' + row.url)) unsubscribe(row.id)
            }}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <p role="status">{message}</p>
    </section>
  )
}
