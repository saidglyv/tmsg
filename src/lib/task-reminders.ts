import { eventAlarms, digestsForDay, reminderTimes, playTone } from './signals'
import { getTodayISO } from '@/lib/date-utils'
import { sendSystemNotification, notifyMorningDigest, notifyTaskDue } from '@/lib/notifications'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { Task } from '@/types'

const STORAGE_KEY = 'tmsg-notified-reminders-v1'
const DIGEST_STORAGE_KEY = 'tmsg-morning-digest-date-v1'
const CHECK_INTERVAL_MS = 15_000
const TRIGGER_WINDOW_MINUTES = 1

function loadNotifiedKeys(): Set<string> {
  if (typeof window === 'undefined') return new Set()
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return new Set()
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((item): item is string => typeof item === 'string'))
  } catch {
    return new Set()
  }
}

function saveNotifiedKeys(keys: Set<string>): void {
  if (typeof window === 'undefined') return
  try {
    const trimmed = Array.from(keys).slice(-200)
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed))
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function getLastDigestDate(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(DIGEST_STORAGE_KEY)
  } catch {
    return null
  }
}

function setLastDigestDate(dateISO: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(DIGEST_STORAGE_KEY, dateISO)
  } catch {
    // Ignore storage errors
  }
}

/**
 * Periodically checks for tasks approaching due_time (with configured reminder offset)
 * and morning daily digests, respecting notificationsEnabled & quiet hours.
 */
export function startTaskReminderScheduler(getTasks: () => Task[]): () => void {
  const notifiedKeys = loadNotifiedKeys()

  const checkDueTasks = () => {
    const settings = useSettingsStore.getState().cloud
    if (!settings.notificationsEnabled || window.TmsgNative) return

    const now = new Date()
    const todayISO = getTodayISO(now)
    const tasks = getTasks()
    let updated = false

    const due = digestsForDay(tasks, settings, todayISO)
      .filter((d) => now.getTime() >= d.at && now.getTime() - d.at < 900000)
      .at(-1)
    if (due && getLastDigestDate() !== String(due.at)) {
      setLastDigestDate(String(due.at))
      void notifyMorningDigest(due.count)
    }

    for (const alarm of eventAlarms(settings, todayISO)) {
      const key = alarm.id + '|' + alarm.at
      if (+now < alarm.at || +now - alarm.at > 60000 || notifiedKeys.has(key)) continue
      updated = true
      notifiedKeys.add(key)
      playTone(alarm.tone)
      void sendSystemNotification('tmsg', alarm.title)
    }
    for (const task of tasks) {
      for (const timestamp of reminderTimes(task, settings)) {
        const diff = now.getTime() - timestamp
        const key = task.id + '|' + timestamp
        if (diff < 0 || diff > TRIGGER_WINDOW_MINUTES * 60000 || notifiedKeys.has(key)) continue
        notifiedKeys.add(key)
        updated = true
        playTone(
          task.priority === 3
            ? (settings.mobile.alarmHigh ?? settings.mobile.alarm)
            : settings.mobile.alarm
        )
        void notifyTaskDue(task)
      }
    }
    if (updated) {
      saveNotifiedKeys(notifiedKeys)
    }
  }

  checkDueTasks()
  const intervalId = window.setInterval(checkDueTasks, CHECK_INTERVAL_MS)

  return () => {
    window.clearInterval(intervalId)
  }
}
