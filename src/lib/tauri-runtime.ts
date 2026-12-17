import { invoke, isTauri } from '@tauri-apps/api/core'

export const DESKTOP_QUICK_ADD_EVENT = 'tmsg://quick-add'

export interface DesktopRuntimeStatus {
  autostart_enabled: boolean
  close_to_tray: boolean
  start_minimized: boolean
  global_shortcut: string
  always_on_top: boolean
}

/**
 * Returns true only when running inside a Tauri WebView (Windows, Linux, macOS, Android, iOS).
 */
export function isTauriRuntime(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return isTauri()
  } catch {
    return '__TAURI_INTERNALS__' in window
  }
}

export function isMobileUserAgent(): boolean {
  if (typeof navigator === 'undefined') return false
  return /android|iphone|ipad|ipod/i.test(navigator.userAgent)
}

export function isAndroidTauri(): boolean {
  if (!isTauriRuntime() || typeof navigator === 'undefined') return false
  return /android/i.test(navigator.userAgent)
}

export function isDesktopTauri(): boolean {
  return isTauriRuntime() && !isMobileUserAgent()
}

export function detectRuntimePlatform(): 'windows' | 'linux' | 'android' | 'web' {
  if (isAndroidTauri()) return 'android'
  if (isDesktopTauri()) {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : ''
    if (ua.includes('win')) return 'windows'
    return 'linux'
  }
  return 'web'
}

/**
 * Subscribes to the native desktop global shortcut event (`tmsg://quick-add`).
 * No-ops safely in regular browsers and on Android/iOS.
 */
export function subscribeDesktopQuickAdd(onTrigger: () => void): () => void {
  if (!isDesktopTauri()) {
    return () => {}
  }

  let disposed = false
  let unlisten: (() => void) | null = null

  void import('@tauri-apps/api/event')
    .then(({ listen }) =>
      listen(DESKTOP_QUICK_ADD_EVENT, () => {
        if (!disposed) {
          onTrigger()
        }
      })
    )
    .then((stopListening) => {
      if (disposed) {
        stopListening()
      } else {
        unlisten = stopListening
      }
    })
    .catch((err: unknown) => {
      console.warn('[tauri-runtime] Failed to subscribe to quick-add event:', err)
    })

  return () => {
    disposed = true
    if (unlisten) {
      unlisten()
      unlisten = null
    }
  }
}

export async function fetchDesktopStatus(): Promise<DesktopRuntimeStatus | null> {
  if (!isDesktopTauri()) return null
  try {
    return await invoke<DesktopRuntimeStatus>('desktop_get_status')
  } catch (err: unknown) {
    console.warn('[tauri-runtime] desktop_get_status failed:', err)
    return null
  }
}

export async function setDesktopAutostart(enabled: boolean): Promise<boolean> {
  if (!isDesktopTauri()) return false
  return invoke<boolean>('desktop_set_autostart', { enabled })
}

export async function setDesktopCloseToTray(enabled: boolean): Promise<void> {
  if (!isDesktopTauri()) return
  await invoke('desktop_set_close_to_tray', { enabled })
}

export async function setDesktopStartMinimized(enabled: boolean): Promise<void> {
  if (!isDesktopTauri()) return
  await invoke('desktop_set_start_minimized', { enabled })
}

export async function setDesktopAlwaysOnTop(enabled: boolean): Promise<void> {
  if (!isDesktopTauri()) return
  await invoke('desktop_set_always_on_top', { enabled })
}

export async function setDesktopGlobalShortcut(shortcut: string): Promise<string> {
  if (!isDesktopTauri()) return shortcut
  return invoke<string>('desktop_set_global_shortcut', { shortcut })
}
