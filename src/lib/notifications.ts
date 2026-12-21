import { getDictionary } from '@/i18n'
import { formatTimeDisplay, isWithinQuietHours } from '@/lib/date-utils'
import { isTauriRuntime } from '@/lib/tauri-runtime'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { PomodoroMode, Task } from '@/types'

let permissionRequestInFlight: Promise<boolean> | null = null

async function ensureTauriNotificationPermission(): Promise<boolean> {
  try {
    const { isPermissionGranted, requestPermission } = await import('@tauri-apps/plugin-notification')
    const granted = await isPermissionGranted()
    if (granted) return true
    const result = await requestPermission()
    return result === 'granted'
  } catch (err: unknown) {
    console.warn('[notifications] Tauri notification permission check failed:', err)
    return false
  }
}

async function ensureWebNotificationPermission(promptBrowser: boolean): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false
  }
  if (Notification.permission === 'granted') {
    return true
  }
  if (!promptBrowser || Notification.permission === 'denied') {
    return false
  }
  try {
    const result = await Notification.requestPermission()
    return result === 'granted'
  } catch {
    return false
  }
}

export function ensureNotificationPermission(options?: { promptBrowser?: boolean }): Promise<boolean> {
  const promptBrowser = options?.promptBrowser ?? false

  if (permissionRequestInFlight) {
    return permissionRequestInFlight
  }

  const task = (
    isTauriRuntime()
      ? ensureTauriNotificationPermission()
      : ensureWebNotificationPermission(promptBrowser)
  ).finally(() => {
    permissionRequestInFlight = null
  })

  permissionRequestInFlight = task
  return task
}

export async function sendSystemNotification(
  title: string,
  body: string,
  options?: { bypassQuietHours?: boolean; promptPermission?: boolean }
): Promise<boolean> {
  const cloud = useSettingsStore.getState().cloud

  if (!options?.bypassQuietHours) {
    if (!cloud.notificationsEnabled) return false
    if (
      isWithinQuietHours(new Date(), cloud.quietHoursEnabled, cloud.quietHoursStart, cloud.quietHoursEnd)
    ) {
      return false
    }
  }

  if (isTauriRuntime()) {
    try {
      const granted = await ensureNotificationPermission()
      if (!granted) return false
      const { sendNotification } = await import('@tauri-apps/plugin-notification')
      sendNotification({ title, body })
      return true
    } catch (err: unknown) {
      console.warn('[notifications] Failed to send Tauri notification:', err)
      return false
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (options?.promptPermission && Notification.permission === 'default') {
      await ensureWebNotificationPermission(true)
    }
    if (Notification.permission === 'granted') {
      try {
        new Notification(title, { body })
        return true
      } catch {
        return false
      }
    }
  }

  return false
}

export async function sendTestNotification(): Promise<boolean> {
  const dict = getDictionary(useSettingsStore.getState().cloud.language)
  return sendSystemNotification(dict.notifications.testTitle, dict.notifications.testBody, {
    bypassQuietHours: true,
    promptPermission: true,
  })
}

export async function notifyPomodoroFinished(
  completedMode: PomodoroMode,
  linkedTaskTitle: string | null
): Promise<void> {
  const dict = getDictionary(useSettingsStore.getState().cloud.language)

  if (completedMode === 'focus') {
    const body = linkedTaskTitle
      ? dict.notifications.pomodoroDoneWithTask.replace('{task}', linkedTaskTitle)
      : dict.notifications.pomodoroDoneNoTask
    await sendSystemNotification(dict.notifications.pomodoroDoneTitle, body)
    return
  }

  const title =
    completedMode === 'long_break'
      ? dict.notifications.longBreakDoneTitle
      : dict.notifications.breakDoneTitle
  const body = linkedTaskTitle
    ? dict.notifications.breakDoneWithTask.replace('{task}', linkedTaskTitle)
    : dict.notifications.breakDoneNoTask
  await sendSystemNotification(title, body)
}

export async function notifyTaskDue(task: Task): Promise<void> {
  const dict = getDictionary(useSettingsStore.getState().cloud.language)
  const formattedTime = task.due_time ? formatTimeDisplay(task.due_time) : ''
  const body = formattedTime ? `${task.title} • ${formattedTime}` : task.title
  await sendSystemNotification(
    dict.notifications.taskReminderTitle,
    useSettingsStore.getState().cloud.mobile.privacy ? 'tmsg' : body
  )
}

export async function notifyMorningDigest(count: number): Promise<void> {
  const dict = getDictionary(useSettingsStore.getState().cloud.language)
  const body = dict.notifications.morningDigestBody.replace('{count}', String(count))
  await sendSystemNotification(dict.notifications.morningDigestTitle, body)
}
