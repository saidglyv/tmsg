import { create } from 'zustand'
import { detectSystemLanguage, isSupportedLanguage } from '@/i18n'
import type {
  AppLanguage,
  CloudSettings,
  LocalSystemSettings,
  SettingsTabId,
  ShortcutActionId,
  ToggleableModule,
} from '@/types'

export const SETTINGS_CACHE_KEY = 'tmsg-settings-cache-v1'
export const LOCAL_SYSTEM_SETTINGS_KEY = 'tmsg-local-system-v1'

export const DEFAULT_SHORTCUTS: Record<ShortcutActionId, string> = {
  newTask: 'N',
  globalSearch: 'Ctrl+K',
  openSettings: 'Ctrl+,',
  toggleKanban: 'Alt+B',
  toggleZen: 'Shift+F',
  goToTasks: 'Alt+1',
  goToCalendar: 'Alt+2',
  goToPomodoro: 'Alt+3',
  goToHabits: 'Alt+4',
  goToMatrix: 'Alt+5',
  goToAnalytics: 'Alt+6',
}

export const DEFAULT_ENABLED_MODULES: Record<ToggleableModule, boolean> = {
  calendar: true,
  pomodoro: true,
  habits: true,
  matrix: true,
  analytics: true,
}

export function createDefaultCloudSettings(lang?: AppLanguage): CloudSettings {
  return {
    language: lang ?? detectSystemLanguage(),
    timeFormat: '24h',
    dateFormat: 'DD.MM.YYYY',
    weekStart: 'monday',
    startupView: 'today',
    defaultProjectId: null,
    defaultPriority: 0,
    defaultDueDate: 'none',
    enableNlp: true,
    confirmBeforeDelete: true,

    themeMode: 'dark',
    accentColor: '#5e7bff',
    density: 'default',
    fontScale: 'md',
    fontFamily: 'sans',
    borderRadius: 'default',
    reduceMotion: false,
    enabledModules: { ...DEFAULT_ENABLED_MODULES },

    focusDuration: 25,
    shortBreakDuration: 5,
    longBreakDuration: 15,
    sessionsBeforeLongBreak: 4,
    autoStartBreaks: false,
    autoStartPomodoros: false,
    timerSoundEnabled: true,
    timerSoundVolume: 0.7,
    defaultAmbientNoise: 'off',
    completedTasksDisplay: 'bottom',
    showSidebarCounts: true,
    autoRolloverOverdue: false,

    notificationsEnabled: true,
    defaultReminderOffsetMin: 0,
    morningDigestEnabled: false,
    morningDigestTime: '09:00',
    quietHoursEnabled: false,
    quietHoursStart: '23:00',
    quietHoursEnd: '08:00',

    shortcuts: { ...DEFAULT_SHORTCUTS },
    vimModeEnabled: true,

    displayName: '',
  }
}

export const DEFAULT_LOCAL_SYSTEM_SETTINGS: LocalSystemSettings = {
  autostartEnabled: false,
  closeBehavior: 'tray',
  startMinimizedToTray: false,
  globalQuickAddShortcut: 'Alt+Shift+T',
  alwaysOnTop: false,
}

interface CachedCloudBundle extends CloudSettings {
  _updatedAt?: string
}

export function sanitizeCloudSettings(
  partial: Partial<CloudSettings> | null | undefined,
  fallback?: CloudSettings
): CloudSettings {
  const base = fallback ?? createDefaultCloudSettings()
  if (!partial || typeof partial !== 'object') return base

  const accent =
    typeof partial.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(partial.accentColor)
      ? partial.accentColor.toLowerCase()
      : base.accentColor

  return {
    ...base,
    ...partial,
    language: isSupportedLanguage(partial.language) ? partial.language : base.language,
    accentColor: accent,
    enabledModules: {
      ...DEFAULT_ENABLED_MODULES,
      ...(partial.enabledModules ?? {}),
    },
    shortcuts: {
      ...DEFAULT_SHORTCUTS,
      ...(partial.shortcuts ?? {}),
    },
  }
}

function readCachedCloudSettings(): { settings: CloudSettings; updatedAt: string | null } {
  const defaults = createDefaultCloudSettings()
  if (typeof window === 'undefined') {
    return { settings: defaults, updatedAt: null }
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_CACHE_KEY)
    if (!raw) return { settings: defaults, updatedAt: null }
    const parsed = JSON.parse(raw) as Partial<CachedCloudBundle>
    const updatedAt = typeof parsed._updatedAt === 'string' ? parsed._updatedAt : null
    delete parsed._updatedAt
    return {
      settings: sanitizeCloudSettings(parsed, defaults),
      updatedAt,
    }
  } catch {
    return { settings: defaults, updatedAt: null }
  }
}

function writeCachedCloudSettings(settings: CloudSettings, updatedAt: string | null): void {
  if (typeof window === 'undefined') return
  try {
    const payload: CachedCloudBundle = {
      ...settings,
      ...(updatedAt ? { _updatedAt: updatedAt } : {}),
    }
    window.localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage quota errors
  }
}

function readLocalSystemSettings(): LocalSystemSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_LOCAL_SYSTEM_SETTINGS }
  try {
    const raw = window.localStorage.getItem(LOCAL_SYSTEM_SETTINGS_KEY)
    if (!raw) return { ...DEFAULT_LOCAL_SYSTEM_SETTINGS }
    const parsed = JSON.parse(raw) as Partial<LocalSystemSettings>
    return {
      ...DEFAULT_LOCAL_SYSTEM_SETTINGS,
      ...parsed,
    }
  } catch {
    return { ...DEFAULT_LOCAL_SYSTEM_SETTINGS }
  }
}

function writeLocalSystemSettings(settings: LocalSystemSettings): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(LOCAL_SYSTEM_SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // Ignore storage errors
  }
}

type CloudSettingsChangeListener = (settings: CloudSettings, updatedAt: string) => void

let cloudChangeListener: CloudSettingsChangeListener | null = null

export function setCloudSettingsSyncListener(listener: CloudSettingsChangeListener | null): void {
  cloudChangeListener = listener
}

interface SettingsStoreState {
  cloud: CloudSettings
  cloudUpdatedAt: string | null
  local: LocalSystemSettings
  isSettingsOpen: boolean
  activeTab: SettingsTabId

  updateCloudSettings: (patch: Partial<CloudSettings>) => void
  setLanguage: (lang: AppLanguage) => void
  toggleModule: (mod: ToggleableModule, enabled: boolean) => void
  setShortcut: (action: ShortcutActionId, combo: string) => void
  resetShortcuts: () => void
  applyRemoteCloudSettings: (remote: Partial<CloudSettings>, updatedAt: string) => void

  updateLocalSettings: (patch: Partial<LocalSystemSettings>) => void
  resetCloudSettings: (displayName?: string) => void
  resetFactorySettings: () => void

  openSettings: (tab?: SettingsTabId) => void
  setSettingsOpen: (open: boolean) => void
  setActiveTab: (tab: SettingsTabId) => void
}

const initialCached = readCachedCloudSettings()

export const useSettingsStore = create<SettingsStoreState>()((set, get) => ({
  cloud: initialCached.settings,
  cloudUpdatedAt: initialCached.updatedAt,
  local: readLocalSystemSettings(),
  isSettingsOpen: false,
  activeTab: 'general',

  updateCloudSettings: (patch) => {
    const now = new Date().toISOString()
    const next = sanitizeCloudSettings({ ...get().cloud, ...patch }, get().cloud)
    writeCachedCloudSettings(next, now)
    set({ cloud: next, cloudUpdatedAt: now })
    cloudChangeListener?.(next, now)
  },

  setLanguage: (language) => {
    get().updateCloudSettings({ language })
  },

  toggleModule: (mod, enabled) => {
    const current = get().cloud.enabledModules
    get().updateCloudSettings({
      enabledModules: {
        ...current,
        [mod]: enabled,
      },
    })
  },

  setShortcut: (action, combo) => {
    const current = get().cloud.shortcuts
    get().updateCloudSettings({
      shortcuts: {
        ...current,
        [action]: combo,
      },
    })
  },

  resetShortcuts: () => {
    get().updateCloudSettings({
      shortcuts: { ...DEFAULT_SHORTCUTS },
    })
  },

  applyRemoteCloudSettings: (remote, updatedAt) => {
    const localUpdated = get().cloudUpdatedAt
    if (localUpdated && Date.parse(localUpdated) > Date.parse(updatedAt)) {
      return
    }
    const merged = sanitizeCloudSettings(remote, get().cloud)
    writeCachedCloudSettings(merged, updatedAt)
    set({ cloud: merged, cloudUpdatedAt: updatedAt })
  },

  updateLocalSettings: (patch) => {
    const next: LocalSystemSettings = {
      ...get().local,
      ...patch,
    }
    writeLocalSystemSettings(next)
    set({ local: next })
  },

  resetCloudSettings: (displayName = '') => {
    const cloud = { ...createDefaultCloudSettings(), displayName }
    writeCachedCloudSettings(cloud, null)
    set({ cloud, cloudUpdatedAt: null, isSettingsOpen: false, activeTab: 'general' })
  },

  resetFactorySettings: () => {
    const now = new Date().toISOString()
    const freshCloud = createDefaultCloudSettings(get().cloud.language)
    const freshLocal = { ...DEFAULT_LOCAL_SYSTEM_SETTINGS }
    writeCachedCloudSettings(freshCloud, now)
    writeLocalSystemSettings(freshLocal)
    set({
      cloud: freshCloud,
      cloudUpdatedAt: now,
      local: freshLocal,
    })
    cloudChangeListener?.(freshCloud, now)
  },

  openSettings: (tab) =>
    set((state) => ({
      isSettingsOpen: true,
      activeTab: tab ?? state.activeTab,
    })),

  setSettingsOpen: (isSettingsOpen) => set({ isSettingsOpen }),
  setActiveTab: (activeTab) => set({ activeTab }),
}))
