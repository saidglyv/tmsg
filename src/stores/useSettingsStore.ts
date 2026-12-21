import { isNonEmptyString, isPlainRecord, isTimestamp } from '@/lib/domain-validators'
import { resolveFont } from '@/lib/fonts'
import { readMobile } from '@/lib/mobile-model'
import { create } from 'zustand'
import { detectSystemLanguage, isSupportedLanguage } from '@/i18n'
import type {
  AppLanguage,
  CloudSettings,
  LocalSystemSettings,
  OnboardingStep,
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
    mobile: readMobile({}),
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
    fontFamily: 'inter',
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

function choice<T extends string | number>(value: unknown, choices: readonly T[], fallback: T): T {
  return choices.find((candidate) => candidate === value) ?? fallback
}

function bool(value: unknown, fallback: boolean) {
  return typeof value === 'boolean' ? value : fallback
}

function minutes(value: unknown, max: number, fallback: number) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max
    ? value
    : fallback
}

function clock(value: unknown, fallback: string) {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback
}

export function sanitizeCloudSettings(
  partial: unknown,
  base = createDefaultCloudSettings()
): CloudSettings {
  if (!isPlainRecord(partial)) return base

  const enabledModules = { ...base.enabledModules }
  if (isPlainRecord(partial.enabledModules)) {
    for (const key of Object.keys(DEFAULT_ENABLED_MODULES) as ToggleableModule[]) {
      enabledModules[key] = bool(partial.enabledModules[key], enabledModules[key])
    }
  }
  const shortcuts = { ...base.shortcuts }
  if (isPlainRecord(partial.shortcuts)) {
    for (const key of Object.keys(DEFAULT_SHORTCUTS) as ShortcutActionId[]) {
      const value = partial.shortcuts[key]
      if (isNonEmptyString(value) && value.length <= 80) shortcuts[key] = value.trim()
    }
  }
  const project = partial.defaultProjectId
  const accent = partial.accentColor
  const volume = partial.timerSoundVolume
  return {
    mobile: readMobile(partial.mobile, base.mobile),
    language: isSupportedLanguage(partial.language) ? partial.language : base.language,
    timeFormat: choice(partial.timeFormat, ['12h', '24h', 'system'], base.timeFormat),
    dateFormat: choice(
      partial.dateFormat,
      ['DD.MM.YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'],
      base.dateFormat
    ),
    weekStart: choice(
      partial.weekStart,
      ['monday', 'sunday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
      base.weekStart
    ),
    startupView: choice(
      partial.startupView,
      ['today', 'inbox', 'calendar', 'kanban', 'habits'],
      base.startupView
    ),
    defaultProjectId:
      project === null ? null : isNonEmptyString(project) ? project.trim() : base.defaultProjectId,
    defaultPriority: choice(partial.defaultPriority, [0, 1, 2, 3], base.defaultPriority),
    defaultDueDate: choice(partial.defaultDueDate, ['none', 'today'], base.defaultDueDate),
    enableNlp: bool(partial.enableNlp, base.enableNlp),
    confirmBeforeDelete: bool(partial.confirmBeforeDelete, base.confirmBeforeDelete),

    themeMode: choice(partial.themeMode, ['system', 'light', 'dark', 'amoled'], base.themeMode),
    accentColor:
      typeof accent === 'string' && /^#[0-9a-f]{6}$/i.test(accent)
        ? accent.toLowerCase()
        : base.accentColor,
    density: choice(partial.density, ['compact', 'default', 'comfortable'], base.density),
    fontScale: choice(partial.fontScale, ['sm', 'md', 'lg'], base.fontScale),
    fontFamily: resolveFont(partial.fontFamily, resolveFont(base.fontFamily)),
    borderRadius: choice(partial.borderRadius, ['sharp', 'default', 'soft'], base.borderRadius),
    reduceMotion: bool(partial.reduceMotion, base.reduceMotion),
    enabledModules,

    focusDuration: minutes(partial.focusDuration, 120, base.focusDuration),
    shortBreakDuration: minutes(partial.shortBreakDuration, 60, base.shortBreakDuration),
    longBreakDuration: minutes(partial.longBreakDuration, 60, base.longBreakDuration),
    sessionsBeforeLongBreak: minutes(
      partial.sessionsBeforeLongBreak,
      12,
      base.sessionsBeforeLongBreak
    ),
    autoStartBreaks: bool(partial.autoStartBreaks, base.autoStartBreaks),
    autoStartPomodoros: bool(partial.autoStartPomodoros, base.autoStartPomodoros),
    timerSoundEnabled: bool(partial.timerSoundEnabled, base.timerSoundEnabled),
    timerSoundVolume:
      typeof volume === 'number' && volume >= 0 && volume <= 1 ? volume : base.timerSoundVolume,
    defaultAmbientNoise: choice(
      partial.defaultAmbientNoise,
      ['off', 'white', 'brown', 'rain', 'cafe'],
      base.defaultAmbientNoise
    ),
    completedTasksDisplay: choice(
      partial.completedTasksDisplay,
      ['bottom', 'hide'],
      base.completedTasksDisplay
    ),
    showSidebarCounts: bool(partial.showSidebarCounts, base.showSidebarCounts),
    autoRolloverOverdue: bool(partial.autoRolloverOverdue, base.autoRolloverOverdue),

    notificationsEnabled: bool(partial.notificationsEnabled, base.notificationsEnabled),
    defaultReminderOffsetMin: choice(
      partial.defaultReminderOffsetMin,
      [0, 5, 15, 30],
      base.defaultReminderOffsetMin
    ),
    morningDigestEnabled: bool(partial.morningDigestEnabled, base.morningDigestEnabled),
    morningDigestTime: clock(partial.morningDigestTime, base.morningDigestTime),
    quietHoursEnabled: bool(partial.quietHoursEnabled, base.quietHoursEnabled),
    quietHoursStart: clock(partial.quietHoursStart, base.quietHoursStart),
    quietHoursEnd: clock(partial.quietHoursEnd, base.quietHoursEnd),
    shortcuts,
    vimModeEnabled: bool(partial.vimModeEnabled, base.vimModeEnabled),
    displayName: typeof partial.displayName === 'string' ? partial.displayName : base.displayName,
  }
}

function sanitizeLocalSettings(
  value: unknown,
  base = DEFAULT_LOCAL_SYSTEM_SETTINGS
): LocalSystemSettings {
  if (!isPlainRecord(value)) return base
  return {
    onboardingCompleted:
      typeof value.onboardingCompleted === 'boolean'
        ? value.onboardingCompleted
        : base.onboardingCompleted,
    autostartEnabled: bool(value.autostartEnabled, base.autostartEnabled),
    closeBehavior: choice(value.closeBehavior, ['tray', 'quit'], base.closeBehavior),
    startMinimizedToTray: bool(value.startMinimizedToTray, base.startMinimizedToTray),
    alwaysOnTop: bool(value.alwaysOnTop, base.alwaysOnTop),
    globalQuickAddShortcut: isNonEmptyString(value.globalQuickAddShortcut)
      ? value.globalQuickAddShortcut
      : base.globalQuickAddShortcut,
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
    const updatedAt = isTimestamp(parsed._updatedAt) ? parsed._updatedAt : null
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
    return sanitizeLocalSettings(JSON.parse(raw))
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
  onboardingStep: OnboardingStep | null
  setOnboardingStep: (step: OnboardingStep | null) => void
  isSettingsOpen: boolean
  activeTab: SettingsTabId

  updateCloudSettings: (patch: Partial<CloudSettings>) => void
  setLanguage: (lang: AppLanguage) => void
  toggleModule: (mod: ToggleableModule, enabled: boolean) => void
  setShortcut: (action: ShortcutActionId, combo: string) => void
  resetShortcuts: () => void
  applyRemoteCloudSettings: (remote: Partial<CloudSettings>, updatedAt: string) => void

  updateLocalSettings: (patch: Partial<LocalSystemSettings>) => void
  resetCloudSettings: (displayName?: string, mobile?: CloudSettings['mobile']) => void
  resetFactorySettings: (wipe?: boolean) => void

  initialSettingsTab?: SettingsTabId
  openSettings: (tab?: SettingsTabId) => void
  setSettingsOpen: (open: boolean) => void
  setActiveTab: (tab: SettingsTabId) => void
}

const initialCached = readCachedCloudSettings()

export const useSettingsStore = create<SettingsStoreState>()((set, get) => ({
  cloud: initialCached.settings,
  cloudUpdatedAt: initialCached.updatedAt,
  local: readLocalSystemSettings(),
  onboardingStep: null,
  setOnboardingStep: (onboardingStep) => set({ onboardingStep, isSettingsOpen: false }),
  isSettingsOpen: false,
  activeTab: 'general',

  updateCloudSettings: (patch) => {
    const now = new Date().toISOString()
    const next = sanitizeCloudSettings(patch, get().cloud)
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
    const next = sanitizeLocalSettings(patch, get().local)
    writeLocalSystemSettings(next)
    set({ local: next })
  },

  resetCloudSettings: (displayName = '', mobile) => {
    const cloud = { ...createDefaultCloudSettings(), displayName, ...(mobile ? { mobile } : {}) }
    writeCachedCloudSettings(cloud, null)
    set({ cloud, cloudUpdatedAt: null, isSettingsOpen: false, activeTab: 'general' })
  },

  resetFactorySettings: (wipe = false) => {
    const now = new Date().toISOString()
    const freshCloud = createDefaultCloudSettings(get().cloud.language)
    if (!wipe) {
      // Reset preferences independently of documents saved alongside them.
      const { tasks, habits, sessions, templates, events, projects, tags, filters, timers, views } =
        get().cloud.mobile
      Object.assign(freshCloud.mobile, {
        tasks,
        habits,
        sessions,
        templates,
        events,
        projects,
        tags,
        filters,
        timers,
        views,
      })
    }
    const freshLocal = {
      ...DEFAULT_LOCAL_SYSTEM_SETTINGS,
      onboardingCompleted: get().local.onboardingCompleted,
    }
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
      initialSettingsTab: tab,
      activeTab: tab ?? state.activeTab,
    })),

  setSettingsOpen: (isSettingsOpen) => set({ isSettingsOpen }),
  setActiveTab: (activeTab) => set({ activeTab }),
}))
