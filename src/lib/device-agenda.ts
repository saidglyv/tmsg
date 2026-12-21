import { create } from 'zustand'
import { createId } from './utils'
import { formatDateISO, isWithinQuietHours } from './date-utils'
import type { CloudSettings } from '@/types'

interface Instance {
  key: string
  title: string
  at: number
  allDay: boolean
}
type DeviceEvent = Instance & { date: string; time: string }
export const useDeviceAgenda = create<{
  owner: string
  rows: DeviceEvent[]
  request: string
  enabled: boolean
  error: boolean
}>(() => ({
  owner: '',
  rows: [],
  request: '',
  enabled: false,
  error: false,
}))

export function readAgenda(request: boolean) {
  const { owner } = useDeviceAgenda.getState()
  if (!window.TmsgNative || !owner) return
  const id = createId()
  useDeviceAgenda.setState({ request: id, error: false })
  window.TmsgNative.postMessage(JSON.stringify({ op: 'deviceEvents', owner, id, request }))
  window.setTimeout(() => {
    if (useDeviceAgenda.getState().request === id)
      useDeviceAgenda.setState({ request: '', error: true, rows: [] })
  }, 60000)
}
export function disableAgenda() {
  const { owner } = useDeviceAgenda.getState()
  localStorage.removeItem('tmsg-agenda:' + owner)
  useDeviceAgenda.setState({ request: '', enabled: false, error: false, rows: [] })
}
export function asDeviceEvent(item: Instance): DeviceEvent {
  const date = new Date(item.at)
  // CalendarContract stores all-day dates at midnight UTC.
  return {
    ...item,
    date: item.allDay ? date.toISOString().slice(0, 10) : formatDateISO(date),
    time: item.allDay ? '' : date.toTimeString().slice(0, 5),
  }
}
export function receiveAgenda(response: {
  owner: string
  id: string
  events?: Instance[]
  error?: boolean
}) {
  const { owner, request } = useDeviceAgenda.getState()
  if (!request || response.id !== request || response.owner !== owner) return
  if (response.error || !response.events) {
    disableAgenda()
    useDeviceAgenda.setState({ error: true })
    return
  }
  localStorage.setItem('tmsg-agenda:' + owner, 'on')
  useDeviceAgenda.setState({
    request: '',
    enabled: true,
    error: false,
    rows: response.events.map(asDeviceEvent),
  })
}
export function deviceReminders(rows: DeviceEvent[], settings: CloudSettings, now: number) {
  if (!settings.notificationsEnabled) return []
  return rows.flatMap((row) => {
    if (row.allDay && !settings.mobile.allDay) return []
    const at = row.allDay
      ? Date.parse(row.date + 'T' + settings.mobile.allDay)
      : row.at - settings.defaultReminderOffsetMin * 60000
    if (
      !(at > now) ||
      isWithinQuietHours(
        new Date(at),
        settings.quietHoursEnabled,
        settings.quietHoursStart,
        settings.quietHoursEnd
      )
    )
      return []
    return [
      {
        id: 'device:' + row.key + ':' + row.at,
        at,
        title: settings.mobile.privacy ? 'tmsg' : row.title || 'tmsg',
        tone: settings.mobile.alarm,
      },
    ]
  })
}
