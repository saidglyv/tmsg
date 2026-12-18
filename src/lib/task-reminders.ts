import { getTodayISO, parseISODate, timeStringToMinutes } from '@/lib/date-utils'
import { notifyMorningDigest, notifyTaskDue } from '@/lib/notifications'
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
    if (!settings.notificationsEnabled) return

    const now = new Date()
    const todayISO = getTodayISO(now)
    const nowMinutes = now.getHours() * 60 + now.getMinutes()
    const tasks = getTasks()
    let updated = false

    // 1. Morning daily digest check
    if (settings.morningDigestEnabled) {
      const digestMin = timeStringToMinutes(settings.morningDigestTime)
      if (
        digestMin !== null &&
        nowMinutes >= digestMin &&
        nowMinutes <= digestMin + 15 &&
        getLastDigestDate() !== todayISO
      ) {
        setLastDigestDate(todayISO)
        const todayTaskCount = tasks.filter(
          (t) => !t.is_completed && t.due_date !== null && t.due_date <= todayISO
        ).length
        if (todayTaskCount > 0) {
          void notifyMorningDigest(todayTaskCount)
        }
      }
    }

    // 2. Per-task reminder check (supports 0, 5, 15, 30 min offset, including across midnight)
    const offsetMs = settings.defaultReminderOffsetMin * 60_000
    const windowMs = TRIGGER_WINDOW_MINUTES * 60_000
    const nowMs = now.getTime()

    for (const task of tasks) {
      if (task.is_completed) continue
      if (!task.due_date || !task.due_time) continue

      const dueDateObj = parseISODate(task.due_date)
      const dueMinutes = timeStringToMinutes(task.due_time)
      if (!dueDateObj || dueMinutes === null) continue

      dueDateObj.setHours(Math.floor(dueMinutes / 60), dueMinutes % 60, 0, 0)
      const triggerMs = dueDateObj.getTime() - offsetMs
      const deltaMs = nowMs - triggerMs
      if (deltaMs < 0 || deltaMs > windowMs) continue

      const key = `${task.id}|${task.due_date}|${task.due_time}|${settings.defaultReminderOffsetMin}`
      if (notifiedKeys.has(key)) continue

      notifiedKeys.add(key)
      updated = true
      void notifyTaskDue(task)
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
