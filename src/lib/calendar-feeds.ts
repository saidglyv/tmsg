import { create } from 'zustand'
import { useEffect } from 'react'
import { idbStorage } from './idb-storage'
import { createId } from './utils'
import { getTodayISO } from './date-utils'
import { calendarShift } from './organizer'

export const calendarHosts = [
  'calendar.google.com',
  'outlook.live.com',
  'outlook.office365.com',
  'www.officeholidays.com',
  'calendars.icloud.com',
]
export function calendarUrl(value: string) {
  const url = new URL(value.trim().replace(/^webcal:/i, 'https:'))
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    !calendarHosts.includes(url.hostname)
  )
    throw Error('Unsupported calendar')
  url.hash = ''
  return url.href
}

type CalendarEvent = { title: string; date: string; time: string }
interface Subscription {
  id: string
  url: string
  events: CalendarEvent[]
  updated: number
  error?: boolean
  changes?: { item: CalendarEvent; removed: boolean }[]
}
interface FeedStore {
  key: string
  rows: Subscription[]
  ready: boolean
}
export const useFeeds = create<FeedStore>(() => ({ key: '', rows: [], ready: false }))
type NativeCalendar = {
  postMessage: (message: string) => void
  onmessage: ((event: MessageEvent<string>) => void) | null
}
declare global {
  interface Window {
    TmsgCalendar?: NativeCalendar
  }
}
const limit = 2 * 1024 * 1024
const pending = new Map<string, (text: string) => void>()
async function fetchCalendar(url: string): Promise<string> {
  const bridge = window.TmsgCalendar
  if (bridge) {
    bridge.onmessage = (e) => {
      const { id, text } = JSON.parse(e.data)
      pending.get(id)?.(text ?? '')
    }
    return new Promise<string>((resolve, reject) => {
      const id = createId()
      const timeout = setTimeout(() => {
        pending.delete(id)
        reject(Error('Timeout'))
      }, 25000)
      pending.set(id, (text) => {
        pending.delete(id)
        clearTimeout(timeout)
        if (text) resolve(text)
        else reject(Error('Calendar'))
      })
      bridge.postMessage(JSON.stringify({ id, url }))
    })
  }
  const ctrl = new AbortController()
  const timeout = setTimeout(() => ctrl.abort(), 20000)
  try {
    const res = await fetch(url, {
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: ctrl.signal,
    })
    if (!res.ok || !res.body || Number(res.headers.get('content-length')) > limit)
      throw Error('Calendar')
    const reader = res.body.getReader(),
      decoder = new TextDecoder()
    let text = '',
      size = 0
    for (;;) {
      const part = await reader.read()
      if (part.done) return text + decoder.decode()
      size += part.value.byteLength
      if (size > limit) {
        await reader.cancel()
        throw Error('Size')
      }
      text += decoder.decode(part.value, { stream: true })
    }
  } finally {
    clearTimeout(timeout)
  }
}
function commit(key: string, rows: Subscription[]) {
  if (!key || useFeeds.getState().key !== key) return
  useFeeds.setState({ rows })
  void idbStorage.setItem(key, JSON.stringify(rows))
}
export function clearFeedChanges() {
  const { key, rows } = useFeeds.getState()
  commit(
    key,
    rows.map((row) => ({ ...row, changes: [] }))
  )
}
export function feedChanges(before: CalendarEvent[], after: CalendarEvent[]) {
  const key = (x: CalendarEvent) => JSON.stringify([x.date, x.time, x.title])
  const old = new Set(before.map(key)),
    current = new Set(after.map(key))
  return [
    ...after.filter((x) => !old.has(key(x))).map((item) => ({ item, removed: false })),
    ...before.filter((x) => !current.has(key(x))).map((item) => ({ item, removed: true })),
  ]
}
export function unsubscribe(id: string) {
  const { key, rows } = useFeeds.getState()
  commit(
    key,
    rows.filter((x) => x.id !== id)
  )
}
export async function refreshCalendar(input: string, id?: string) {
  const url = calendarUrl(input)
  const { key, ready } = useFeeds.getState()
  if (!key || !ready) throw Error('Workspace')
  try {
    const raw = await fetchCalendar(url)
    const { eventsInRange } = await import('./calendar-files')
    const today = getTodayISO()
    const events = eventsInRange(raw, calendarShift(today, -3), calendarShift(today, 15))
    const { rows } = useFeeds.getState()
    if (id && !rows.some((row) => row.id === id)) return
    const previous = rows.find((x) => x.url === url)
    const changes = previous
      ? [...feedChanges(previous.events, events), ...(previous.changes ?? [])].slice(0, 100)
      : []
    const fresh = { id: id ?? previous?.id ?? createId(), url, updated: Date.now(), events, changes }
    commit(key, [fresh, ...rows.filter((x) => x.url !== url)])
  } catch (error) {
    if (id)
      commit(
        key,
        useFeeds.getState().rows.map((r) => (r.id === id ? { ...r, error: true } : r))
      )
    throw error
  }
}

export function useCalendarFeeds(owner: string | null) {
  useEffect(() => {
    if (!owner) return
    const key = 'tmsg-feeds-v1:' + owner
    let aborted = false
    const refresh = () => {
      for (const row of useFeeds.getState().rows) {
        if (Date.now() - row.updated >= 3600000) void refreshCalendar(row.url, row.id).catch(() => {})
      }
    }
    void Promise.resolve(idbStorage.getItem(key)).then((raw) => {
      if (aborted) return
      let rows: Subscription[] = []
      try {
        const stored = JSON.parse(raw ?? '[]')
        if (Array.isArray(stored))
          rows = stored.filter((row) => {
            if (
              !Array.isArray(row?.events) ||
              typeof row.id !== 'string' ||
              !Number.isFinite(row.updated)
            )
              return false
            try {
              return calendarUrl(row.url) === row.url
            } catch {
              return false
            }
          })
      } catch {
        rows = []
      }
      useFeeds.setState({ key, rows, ready: true })
      refresh()
    })
    const timer = window.setInterval(refresh, 3600000)
    return () => {
      aborted = true
      clearInterval(timer)
      useFeeds.setState({ key: '', rows: [], ready: false })
    }
  }, [owner])
}
