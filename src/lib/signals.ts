import { eventDistance } from './organizer'
import { addDaysISO } from './date-utils'
import { isWithinQuietHours, parseISODate, timeStringToMinutes } from './date-utils'
import type { CloudSettings, Task } from '@/types'

export function playTone(choice: number) {
  if (!choice || typeof AudioContext === 'undefined') return
  try {
    const context = new AudioContext()
    const melody = [
      [523, 784],
      [784, 1175, 988],
      [392, 523],
      [660, 880, 1320],
    ][choice - 1]
    melody.forEach((freq, i) => {
      const osc = context.createOscillator(),
        gain = context.createGain(),
        t = context.currentTime + i * 0.09
      osc.frequency.value = freq
      osc.type = choice === 3 ? 'triangle' : 'sine'
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.14, t + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32)
      osc.connect(gain).connect(context.destination)
      osc.start(t)
      osc.stop(t + 0.33)
    })
    setTimeout(() => void context.close(), 1100)
  } catch {
    return
  }
}

export function reminderTimes(task: Task, settings: CloudSettings) {
  const data = settings.mobile.tasks[task.id]
  if (!settings.notificationsEnabled || task.is_completed || data?.skip || data?.note || !task.due_date)
    return []
  const hour = task.due_time ?? settings.mobile.allDay ?? (data?.reminders?.length ? '09:00' : null)
  const time = timeStringToMinutes(hour)
  const date = parseISODate(task.due_date)
  if (time === null || !date) return []
  date.setHours(0, time)
  let ms = date.getTime()
  const zone = data?.zone || settings.mobile.zone
  if (zone) {
    try {
      const fmt = new Intl.DateTimeFormat('sv-SE', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      })
      const target = Date.parse(task.due_date + 'T' + hour + ':00Z')
      for (let i = 0; i < 2; i++) {
        const local = Date.parse(fmt.format(ms).replace(' ', 'T') + ':00Z')
        if (Number.isFinite(local)) ms += target - local
      }
    } catch {
      ms = date.getTime()
    }
  }
  const times = (data?.reminders ?? [settings.defaultReminderOffsetMin]).map((n) => ms - 60000 * n)
  const repeats =
    task.priority === 3 && settings.mobile.urgentAlarm
      ? [0, 1, 3, 5, 10]
      : (data?.insist ?? settings.mobile.insist)
        ? [0, 5]
        : [0]
  return [...new Set(times.flatMap((at) => repeats.map((extra) => at + extra * 60000)))]
    .sort((a, b) => a - b)
    .filter(
      (timestamp) =>
        !isWithinQuietHours(
          new Date(timestamp),
          settings.quietHoursEnabled,
          settings.quietHoursStart,
          settings.quietHoursEnd
        )
    )
}

export function digestsForDay(tasks: Task[], settings: CloudSettings, day: string) {
  const p = settings.mobile
  const date = parseISODate(day)
  if (
    !settings.notificationsEnabled ||
    !settings.morningDigestEnabled ||
    !date ||
    !p.digestDays.includes(date.getDay())
  )
    return []
  const count = tasks.filter(
    (t) =>
      !t.is_completed &&
      !p.tasks[t.id]?.skip &&
      !p.tasks[t.id]?.note &&
      t.due_date &&
      (p.untimed || t.due_time) &&
      (t.due_date === day || (p.overdue && t.due_date < day))
  ).length
  if (!count) return []
  return Array.from(new Set([settings.morningDigestTime, ...p.digestTimes]))
    .sort()
    .flatMap((time) => {
      const when = new Date(day + 'T' + time)
      return isWithinQuietHours(
        when,
        settings.quietHoursEnabled,
        settings.quietHoursStart,
        settings.quietHoursEnd
      )
        ? []
        : [{ at: +when, count }]
    })
}

export function eventAlarms(settings: CloudSettings, day: string) {
  const when = new Date(day + 'T09:00:00')
  if (
    !settings.notificationsEnabled ||
    isWithinQuietHours(
      when,
      settings.quietHoursEnabled,
      settings.quietHoursStart,
      settings.quietHoursEnd
    )
  )
    return []
  return settings.mobile.events.flatMap((event) =>
    (event.alerts ?? []).flatMap((offset) => {
      const date = addDaysISO(offset, when)
      if (eventDistance(event, date).days !== 0) return []
      return [
        {
          id: 'event:' + event.id,
          at: +when,
          tone: settings.mobile.alarm,
          title: settings.mobile.privacy ? 'tmsg' : event.title + ' · ' + date,
        },
      ]
    })
  )
}
