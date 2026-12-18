import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bell,
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  Info,
  Keyboard,
  Laptop,
  Loader2,
  Palette,
  RefreshCw,
  RotateCcw,
  Settings,
  Timer,
  Upload,
  Volume2,
} from 'lucide-react'
import { BrandLogo } from '@/components/ui/brand-logo'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { SUPPORTED_LANGUAGES } from '@/i18n'
import { useTranslation } from '@/i18n/useTranslation'
import { ambientAudio } from '@/lib/ambient-audio'
import {
  exportFullJsonBackup,
  exportTasksCsv,
  exportTasksMarkdown,
  importFromJsonBackupText,
} from '@/lib/backup-utils'
import { getAmbientNoiseOptions, getPriorityLabel } from '@/lib/constants'
import { clearSyncQueue } from '@/lib/idb-storage'
import { sendTestNotification } from '@/lib/notifications'
import { keyboardEventToCombo, normalizeCombo } from '@/lib/shortcuts'
import { syncEngine } from '@/lib/sync-engine'
import {
  detectRuntimePlatform,
  fetchDesktopStatus,
  isDesktopTauri,
  setDesktopAlwaysOnTop,
  setDesktopAutostart,
  setDesktopCloseToTray,
  setDesktopGlobalShortcut,
  setDesktopStartMinimized,
} from '@/lib/tauri-runtime'
import { ACCENT_PRESETS, getContrastForeground } from '@/lib/theme-engine'
import { APP_VERSION, useUpdateStore } from '@/lib/update-checker'
import { cn } from '@/lib/utils'
import { useFocusStore } from '@/stores/useFocusStore'
import { useHabitsStore } from '@/stores/useHabitsStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useSyncStore } from '@/stores/useSyncStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type {
  AmbientNoiseType,
  AppLanguage,
  BorderRadiusChoice,
  CompletedTasksDisplay,
  DateFormat,
  DefaultDueDateOption,
  FontFamilyChoice,
  FontScale,
  Priority,
  ReminderOffsetMin,
  SettingsTabId,
  ShortcutActionId,
  StartupView,
  ThemeMode,
  TimeFormat,
  ToggleableModule,
  UiDensity,
  WeekStart,
} from '@/types'

function ToggleSwitch({
  checked,
  onChange,
  disabled,
  id,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
  id?: string
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
        checked ? 'bg-primary' : 'bg-muted-foreground/30'
      )}
    >
      <span
        className={cn(
          'pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform',
          checked ? 'translate-x-4' : 'translate-x-0.5'
        )}
      />
    </button>
  )
}

export function SettingsModal() {
  const { t, locale } = useTranslation()
  const open = useSettingsStore((s) => s.isSettingsOpen)
  const setOpen = useSettingsStore((s) => s.setSettingsOpen)
  const activeTab = useSettingsStore((s) => s.activeTab)
  const setActiveTab = useSettingsStore((s) => s.setActiveTab)

  const cloud = useSettingsStore((s) => s.cloud)
  const local = useSettingsStore((s) => s.local)
  const updateCloud = useSettingsStore((s) => s.updateCloudSettings)
  const updateLocal = useSettingsStore((s) => s.updateLocalSettings)
  const toggleModule = useSettingsStore((s) => s.toggleModule)
  const setShortcut = useSettingsStore((s) => s.setShortcut)
  const resetShortcuts = useSettingsStore((s) => s.resetShortcuts)
  const resetFactorySettings = useSettingsStore((s) => s.resetFactorySettings)

  const projects = useTaskStore((s) => s.projects)
  const tasks = useTaskStore((s) => s.tasks)
  const activeSection = useTaskStore((s) => s.activeSection)
  const setActiveSection = useTaskStore((s) => s.setActiveSection)
  const rolloverOverdueTasks = useTaskStore((s) => s.rolloverOverdueTasks)
  const habits = useHabitsStore((s) => s.habits)
  const focusSessions = useFocusStore((s) => s.focus_sessions)

  const user = useSyncStore((s) => s.user)
  const syncStatus = useSyncStore((s) => s.status)
  const pendingCount = useSyncStore((s) => s.pendingCount)
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt)
  const setShowAuthModal = useSyncStore((s) => s.setShowAuthModal)

  const desktopRuntime = isDesktopTauri()

  const [customHexDraft, setCustomHexDraft] = useState<string | null>(null)
  const [recordingAction, setRecordingAction] = useState<ShortcutActionId | null>(null)
  const [shortcutConflict, setShortcutConflict] = useState<string | null>(null)
  const [recordingGlobalHotkey, setRecordingGlobalHotkey] = useState(false)
  const [desktopFeedback, setDesktopFeedback] = useState<string | null>(null)
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null)

  const [displayNameDraft, setDisplayNameDraft] = useState<string | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [profileMessage, setProfileMessage] = useState<string | null>(null)
  const [profileBusy, setProfileBusy] = useState(false)
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge')
  const [backupMessage, setBackupMessage] = useState<string | null>(null)
  const [confirmingFactoryReset, setConfirmingFactoryReset] = useState(false)
  const [confirmingFullWipe, setConfirmingFullWipe] = useState(false)
  const [copiedDiag, setCopiedDiag] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const activeTabBtnRef = useRef<HTMLButtonElement | null>(null)

  const customHexInput = customHexDraft ?? cloud.accentColor
  const effectiveDisplayName = displayNameDraft ?? (cloud.displayName || user?.displayName || '')

  const manualUpdateStatus = useUpdateStore((s) => s.manualStatus)
  const availableVersion = useUpdateStore((s) => s.availableVersion)
  const releaseUrl = useUpdateStore((s) => s.releaseUrl)
  const checkForUpdates = useUpdateStore((s) => s.checkForUpdates)

  // Sync live desktop status from Tauri Rust backend when opening Desktop tab
  useEffect(() => {
    if (!open || !desktopRuntime) return
    void fetchDesktopStatus().then((st) => {
      if (!st) return
      updateLocal({
        autostartEnabled: st.autostart_enabled,
        closeBehavior: st.close_to_tray ? 'tray' : 'quit',
        startMinimizedToTray: st.start_minimized,
        globalQuickAddShortcut: st.global_shortcut,
        alwaysOnTop: st.always_on_top,
      })
    })
  }, [open, desktopRuntime, updateLocal])

  // Prevent landing on desktop tab when not in Desktop Tauri
  useEffect(() => {
    if (!desktopRuntime && activeTab === 'desktop') {
      setActiveTab('general')
    }
  }, [desktopRuntime, activeTab, setActiveTab])

  // Keep active tab visible in horizontal strip on mobile
  useEffect(() => {
    if (!open) return
    const frame = window.requestAnimationFrame(() => {
      activeTabBtnRef.current?.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [open, activeTab])

  // Capture app shortcut key combination
  useEffect(() => {
    if (!recordingAction) return
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') {
        setRecordingAction(null)
        return
      }
      const combo = keyboardEventToCombo(e)
      if (!combo) return
      // Require a modifier for all customizable shortcuts except single-key "newTask" (N)
      if (recordingAction !== 'newTask' && !e.ctrlKey && !e.metaKey && !e.altKey) return

      const normalized = normalizeCombo(combo)
      const conflicting = (Object.entries(cloud.shortcuts) as Array<[ShortcutActionId, string]>).find(
        ([act, existing]) =>
          act !== recordingAction && normalizeCombo(existing) === normalized
      )

      if (conflicting) {
        setShortcutConflict(t.settings.shortcutsTab.conflictWarning)
        setRecordingAction(null)
        return
      }

      setShortcutConflict(null)
      setShortcut(recordingAction, normalized)
      setRecordingAction(null)
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [recordingAction, cloud.shortcuts, setShortcut, t.settings.shortcutsTab.conflictWarning])

  // Capture desktop global hotkey combination
  useEffect(() => {
    if (!recordingGlobalHotkey || !desktopRuntime) return
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') {
        setRecordingGlobalHotkey(false)
        return
      }
      const combo = keyboardEventToCombo(e)
      if (!combo) return
      // Require at least one modifier for global OS shortcut
      if (!e.ctrlKey && !e.altKey && !e.metaKey) return

      const normalized = normalizeCombo(combo)
      setRecordingGlobalHotkey(false)
      void setDesktopGlobalShortcut(normalized)
        .then((saved) => {
          updateLocal({ globalQuickAddShortcut: saved })
          setDesktopFeedback(t.settings.desktopTab.shortcutSaved)
        })
        .catch(() => {
          setDesktopFeedback(t.settings.desktopTab.shortcutError)
        })
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [recordingGlobalHotkey, desktopRuntime, updateLocal, t.settings.desktopTab])

  const tabs = useMemo(() => {
    const base: Array<{ id: SettingsTabId; label: string; Icon: typeof Settings }> = [
      { id: 'general', label: t.settings.tabs.general, Icon: Settings },
      { id: 'appearance', label: t.settings.tabs.appearance, Icon: Palette },
      { id: 'focus', label: t.settings.tabs.focus, Icon: Timer },
      { id: 'notifications', label: t.settings.tabs.notifications, Icon: Bell },
      { id: 'shortcuts', label: t.settings.tabs.shortcuts, Icon: Keyboard },
    ]
    if (desktopRuntime) {
      base.push({ id: 'desktop', label: t.settings.tabs.desktop, Icon: Laptop })
    }
    base.push(
      { id: 'data', label: t.settings.tabs.data, Icon: Database },
      { id: 'about', label: t.settings.tabs.about, Icon: Info }
    )
    return base
  }, [t, desktopRuntime])

  const handleToggleModule = (mod: ToggleableModule, enabled: boolean) => {
    toggleModule(mod, enabled)
    if (!enabled && activeSection === mod) {
      setActiveSection('tasks')
    }
  }

  const handleTestNotification = async () => {
    const sent = await sendTestNotification()
    setNotifFeedback(
      sent
        ? t.notifications.testSentFeedback
        : t.notifications.testFallbackFeedback
    )
    window.setTimeout(() => setNotifFeedback(null), 4000)
  }

  const handleSaveDisplayName = async (e: React.FormEvent) => {
    e.preventDefault()
    setProfileBusy(true)
    setProfileMessage(null)
    try {
      const res = await syncEngine.updateProfileDisplayName(effectiveDisplayName)
      setDisplayNameDraft(null)
      setProfileMessage(res.error ?? t.settings.dataTab.profileSaved)
    } finally {
      setProfileBusy(false)
    }
  }

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newPassword.trim()) return
    setProfileBusy(true)
    setProfileMessage(null)
    try {
      const res = await syncEngine.updateUserPassword(newPassword)
      if (res.error) {
        setProfileMessage(res.error)
      } else {
        setNewPassword('')
        setProfileMessage(t.settings.dataTab.passwordUpdated)
      }
    } finally {
      setProfileBusy(false)
    }
  }

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : ''
      const res = importFromJsonBackupText(text, importMode)
      setBackupMessage(
        res.ok ? t.settings.dataTab.importSuccess : t.settings.dataTab.importError
      )
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
    reader.readAsText(file)
  }

  const platformLabel = useMemo(() => {
    const p = detectRuntimePlatform()
    if (p === 'windows') return t.settings.aboutTab.platformWindows
    if (p === 'linux') return t.settings.aboutTab.platformLinux
    if (p === 'android') return t.settings.aboutTab.platformAndroid
    return t.settings.aboutTab.platformWeb
  }, [t])

  const handleCopyDiagnostics = async () => {
    const report = {
      app: 'tmsg',
      version: APP_VERSION,
      platform: detectRuntimePlatform(),
      language: cloud.language,
      themeMode: cloud.themeMode,
      accentColor: cloud.accentColor,
      syncStatus,
      pendingSyncQueue: pendingCount,
      counts: {
        projects: projects.length,
        tasks: tasks.length,
        habits: habits.length,
        focusSessions: focusSessions.length,
      },
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
      timestamp: new Date().toISOString(),
    }
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2))
      setCopiedDiag(true)
      window.setTimeout(() => setCopiedDiag(false), 2500)
    } catch {
      // Ignore clipboard failures
    }
  }

  const ambientOptions = useMemo(() => getAmbientNoiseOptions(t), [t])

  const shortcutGroups: ReadonlyArray<{
    title: string
    items: ReadonlyArray<{ id: ShortcutActionId; label: string }>
  }> = [
    {
      title: t.settings.shortcutsTab.groupGeneral,
      items: [
        { id: 'newTask', label: t.settings.shortcutsTab.scNewTask },
        { id: 'globalSearch', label: t.settings.shortcutsTab.scGlobalSearch },
        { id: 'openSettings', label: t.settings.shortcutsTab.scOpenSettings },
        { id: 'toggleKanban', label: t.settings.shortcutsTab.scToggleKanban },
        { id: 'toggleZen', label: t.settings.shortcutsTab.scToggleZen },
      ],
    },
    {
      title: t.settings.shortcutsTab.groupNavigation,
      items: [
        { id: 'goToTasks', label: t.settings.shortcutsTab.scGoTasks },
        { id: 'goToCalendar', label: t.settings.shortcutsTab.scGoCalendar },
        { id: 'goToPomodoro', label: t.settings.shortcutsTab.scGoPomodoro },
        { id: 'goToHabits', label: t.settings.shortcutsTab.scGoHabits },
        { id: 'goToMatrix', label: t.settings.shortcutsTab.scGoMatrix },
        { id: 'goToAnalytics', label: t.settings.shortcutsTab.scGoAnalytics },
      ],
    },
  ]

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex h-[90dvh] max-h-[760px] w-[96vw] max-w-4xl flex-col gap-0 overflow-hidden p-0">
        <div className="shrink-0 border-b border-border px-5 py-3.5 pr-11">
          <DialogTitle className="text-base font-semibold text-foreground">
            {t.settings.title}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {t.settings.subtitle}
          </DialogDescription>
        </div>

        {/* Body: Responsive Left Rail (Desktop) / Top Strip (Mobile) + Content */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav
            aria-label={t.settings.title}
            className="flex shrink-0 gap-1 overflow-x-auto border-b border-border bg-sidebar/60 p-2 md:w-56 md:flex-col md:overflow-y-auto md:border-r md:border-b-0 md:p-3"
          >
            {tabs.map((tab) => {
              const Icon = tab.Icon
              const isActive = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  ref={isActive ? activeTabBtnRef : undefined}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-2xs'
                      : 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap md:truncate">{tab.label}</span>
                </button>
              )
            })}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            {/* 1. GENERAL */}
            {activeTab === 'general' && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t.settings.general.language}
                  </label>
                  <p className="text-xs text-muted-foreground">
                    {t.settings.general.languageDesc}
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {SUPPORTED_LANGUAGES.map((lang) => {
                      const active = cloud.language === lang.code
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => updateCloud({ language: lang.code as AppLanguage })}
                          className={cn(
                            'flex items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors',
                            active
                              ? 'border-primary bg-primary/12 text-foreground'
                              : 'border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground'
                          )}
                        >
                          <div>
                            <p className="text-xs font-semibold text-foreground">
                              {lang.nativeName}
                            </p>
                            <p className="text-[10px] text-muted-foreground uppercase">
                              {lang.code}
                            </p>
                          </div>
                          {active && <Check className="h-3.5 w-3.5 text-primary" />}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Date, Time, Week Start, Startup Screen */}
                <div className="grid gap-4 rounded-2xl border border-border bg-card/60 p-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.general.timeFormat}
                    </span>
                    <Select
                      value={cloud.timeFormat}
                      onValueChange={(v) => updateCloud({ timeFormat: v as TimeFormat })}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="24h">{t.settings.general.time24h}</SelectItem>
                        <SelectItem value="12h">{t.settings.general.time12h}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.general.dateFormat}
                    </span>
                    <Select
                      value={cloud.dateFormat}
                      onValueChange={(v) => updateCloud({ dateFormat: v as DateFormat })}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DD.MM.YYYY">DD.MM.YYYY (31.12.2026)</SelectItem>
                        <SelectItem value="MM/DD/YYYY">MM/DD/YYYY (12/31/2026)</SelectItem>
                        <SelectItem value="YYYY-MM-DD">YYYY-MM-DD (2026-12-31)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.general.weekStart}
                    </span>
                    <Select
                      value={cloud.weekStart}
                      onValueChange={(v) => updateCloud({ weekStart: v as WeekStart })}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="monday">{t.settings.general.monday}</SelectItem>
                        <SelectItem value="sunday">{t.settings.general.sunday}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.general.startupView}
                    </span>
                    <Select
                      value={cloud.startupView}
                      onValueChange={(v) => updateCloud({ startupView: v as StartupView })}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="today">{t.settings.general.startupToday}</SelectItem>
                        <SelectItem value="inbox">{t.settings.general.startupInbox}</SelectItem>
                        <SelectItem value="calendar">{t.settings.general.startupCalendar}</SelectItem>
                        <SelectItem value="kanban">{t.settings.general.startupKanban}</SelectItem>
                        <SelectItem value="habits">{t.settings.general.startupHabits}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* New Task Defaults */}
                <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t.settings.general.newTaskDefaultsTitle}
                  </h3>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-foreground">
                        {t.settings.general.defaultProject}
                      </span>
                      <Select
                        value={cloud.defaultProjectId ?? '__inbox__'}
                        onValueChange={(v) =>
                          updateCloud({ defaultProjectId: v === '__inbox__' ? null : v })
                        }
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__inbox__">{t.nav.inbox}</SelectItem>
                          {projects.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-foreground">
                        {t.settings.general.defaultPriority}
                      </span>
                      <Select
                        value={String(cloud.defaultPriority)}
                        onValueChange={(v) =>
                          updateCloud({ defaultPriority: Number(v) as Priority })
                        }
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {([0, 1, 2, 3] as const).map((p) => (
                            <SelectItem key={p} value={String(p)}>
                              {getPriorityLabel(p, t)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-foreground">
                        {t.settings.general.defaultDueDate}
                      </span>
                      <Select
                        value={cloud.defaultDueDate}
                        onValueChange={(v) =>
                          updateCloud({ defaultDueDate: v as DefaultDueDateOption })
                        }
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">{t.settings.general.dueDateNone}</SelectItem>
                          <SelectItem value="today">{t.settings.general.dueDateToday}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-3">
                    <div>
                      <p className="text-xs font-medium text-foreground">
                        {t.settings.general.enableNlp}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {t.settings.general.enableNlpDesc}
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={cloud.enableNlp}
                      onChange={(v) => updateCloud({ enableNlp: v })}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-3">
                    <div>
                      <p className="text-xs font-medium text-foreground">
                        {t.settings.general.confirmBeforeDelete}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {t.settings.general.confirmBeforeDeleteDesc}
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={cloud.confirmBeforeDelete}
                      onChange={(v) => updateCloud({ confirmBeforeDelete: v })}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 2. APPEARANCE & MODULES */}
            {activeTab === 'appearance' && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t.settings.appearance.themeMode}
                  </span>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {(
                      [
                        { id: 'system', label: t.settings.appearance.themeSystem, preview: 'bg-gradient-to-r from-zinc-100 to-zinc-900' },
                        { id: 'light', label: t.settings.appearance.themeLight, preview: 'bg-zinc-100 border border-zinc-300' },
                        { id: 'dark', label: t.settings.appearance.themeDark, preview: 'bg-[#121316] border border-zinc-700' },
                        { id: 'amoled', label: t.settings.appearance.themeAmoled, preview: 'bg-black border border-zinc-800' },
                      ] as ReadonlyArray<{ id: ThemeMode; label: string; preview: string }>
                    ).map((item) => {
                      const selected = cloud.themeMode === item.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => updateCloud({ themeMode: item.id })}
                          className={cn(
                            'flex flex-col items-start gap-2 rounded-xl border p-3 text-left transition-colors',
                            selected
                              ? 'border-primary bg-primary/12 text-foreground'
                              : 'border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground'
                          )}
                        >
                          <div className={cn('h-6 w-full rounded-md', item.preview)} />
                          <span className="text-xs font-medium text-foreground">
                            {item.label}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                  {cloud.themeMode === 'amoled' && (
                    <p className="text-[11px] text-muted-foreground">
                      {t.settings.appearance.amoledHint}
                    </p>
                  )}
                </div>

                <div className="space-y-2.5 rounded-2xl border border-border bg-card/60 p-4">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t.settings.appearance.accentColor}
                  </span>
                  <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <div className="grid w-fit grid-cols-4 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
                      {ACCENT_PRESETS.map((swatch) => {
                        const active =
                          cloud.accentColor.toLowerCase() === swatch.hex.toLowerCase()
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            onClick={() => {
                              setCustomHexDraft(null)
                              updateCloud({ accentColor: swatch.hex })
                            }}
                            title={swatch.name}
                            aria-label={swatch.name}
                            className={cn(
                              'flex h-8 w-8 items-center justify-center rounded-full transition-transform hover:scale-110',
                              active && 'ring-2 ring-foreground ring-offset-2 ring-offset-card'
                            )}
                            style={{ backgroundColor: swatch.hex }}
                          >
                            {active && (
                              <Check
                                className="h-3.5 w-3.5"
                                style={{ color: getContrastForeground(swatch.hex) }}
                              />
                            )}
                          </button>
                        )
                      })}
                    </div>

                    {/* Custom HEX Picker + Input */}
                    <div className="flex items-center gap-1.5 sm:ml-auto">
                      <span className="text-xs text-muted-foreground">
                        {t.settings.appearance.customHex}:
                      </span>
                      <input
                        type="color"
                        value={cloud.accentColor}
                        onChange={(e) => {
                          setCustomHexDraft(null)
                          updateCloud({ accentColor: e.target.value })
                        }}
                        className="h-8 w-8 cursor-pointer rounded border border-border bg-transparent p-0.5"
                      />
                      <Input
                        value={customHexInput}
                        onChange={(e) => {
                          const val = e.target.value
                          setCustomHexDraft(val)
                          if (/^#[0-9a-fA-F]{6}$/.test(val)) {
                            updateCloud({ accentColor: val.toLowerCase() })
                            setCustomHexDraft(null)
                          }
                        }}
                        maxLength={7}
                        className="h-8 w-24 font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Density, Font, Radius, Motion */}
                <div className="grid gap-4 rounded-2xl border border-border bg-card/60 p-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.appearance.density}
                    </span>
                    <Select
                      value={cloud.density}
                      onValueChange={(v) => updateCloud({ density: v as UiDensity })}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="compact">{t.settings.appearance.densityCompact}</SelectItem>
                        <SelectItem value="default">{t.settings.appearance.densityDefault}</SelectItem>
                        <SelectItem value="comfortable">{t.settings.appearance.densityComfortable}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.appearance.fontScale}
                    </span>
                    <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-background/60 p-1">
                      {(['sm', 'md', 'lg'] as ReadonlyArray<FontScale>).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => updateCloud({ fontScale: sz })}
                          className={cn(
                            'rounded-md py-1 text-xs font-semibold uppercase transition-colors',
                            cloud.fontScale === sz
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.appearance.fontFamily}
                    </span>
                    <Select
                      value={cloud.fontFamily}
                      onValueChange={(v) => updateCloud({ fontFamily: v as FontFamilyChoice })}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="system">{t.settings.appearance.fontSystem}</SelectItem>
                        <SelectItem value="sans">{t.settings.appearance.fontSans}</SelectItem>
                        <SelectItem value="mono">{t.settings.appearance.fontMono}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.appearance.borderRadius}
                    </span>
                    <Select
                      value={cloud.borderRadius}
                      onValueChange={(v) =>
                        updateCloud({ borderRadius: v as BorderRadiusChoice })
                      }
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="sharp">{t.settings.appearance.radiusSharp}</SelectItem>
                        <SelectItem value="default">{t.settings.appearance.radiusDefault}</SelectItem>
                        <SelectItem value="soft">{t.settings.appearance.radiusSoft}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-3 sm:col-span-2">
                    <div>
                      <p className="text-xs font-medium text-foreground">
                        {t.settings.appearance.reduceMotion}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {t.settings.appearance.reduceMotionDesc}
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={cloud.reduceMotion}
                      onChange={(v) => updateCloud({ reduceMotion: v })}
                    />
                  </div>
                </div>

                {/* Feature Toggles (Modularity) */}
                <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {t.settings.appearance.modulesTitle}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {t.settings.appearance.modulesDesc}
                    </p>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {(
                      [
                        { id: 'calendar', label: t.nav.calendar },
                        { id: 'pomodoro', label: t.nav.pomodoro },
                        { id: 'habits', label: t.nav.habits },
                        { id: 'matrix', label: t.matrix.title },
                        { id: 'analytics', label: t.nav.analytics },
                      ] as ReadonlyArray<{ id: ToggleableModule; label: string }>
                    ).map((mod) => {
                      const enabled = cloud.enabledModules[mod.id]
                      return (
                        <div
                          key={mod.id}
                          className="flex items-center justify-between rounded-xl border border-border/70 bg-background/50 px-3 py-2"
                        >
                          <span className="text-xs font-medium text-foreground">
                            {mod.label}
                          </span>
                          <ToggleSwitch
                            checked={enabled}
                            onChange={(v) => handleToggleModule(mod.id, v)}
                          />
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* 3. FOCUS & TASKS */}
            {activeTab === 'focus' && (
              <div className="space-y-6">
                <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t.settings.focus.durationsTitle}
                  </h3>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="flex flex-col justify-between gap-1.5">
                      <label className="block text-[11px] leading-snug text-muted-foreground">
                        {t.settings.focus.focusMin}
                      </label>
                      <Input
                        type="number"
                        min={1}
                        max={120}
                        value={cloud.focusDuration}
                        onChange={(e) => {
                          const n = Number(e.target.value)
                          if (!Number.isNaN(n) && n >= 1) {
                            updateCloud({ focusDuration: Math.min(120, Math.round(n)) })
                          }
                        }}
                        className="h-9 text-xs tabular-nums"
                      />
                    </div>

                    <div className="flex flex-col justify-between gap-1.5">
                      <label className="block text-[11px] leading-snug text-muted-foreground">
                        {t.settings.focus.shortBreakMin}
                      </label>
                      <Input
                        type="number"
                        min={1}
                        max={60}
                        value={cloud.shortBreakDuration}
                        onChange={(e) => {
                          const n = Number(e.target.value)
                          if (!Number.isNaN(n) && n >= 1) {
                            updateCloud({ shortBreakDuration: Math.min(60, Math.round(n)) })
                          }
                        }}
                        className="h-9 text-xs tabular-nums"
                      />
                    </div>

                    <div className="flex flex-col justify-between gap-1.5">
                      <label className="block text-[11px] leading-snug text-muted-foreground">
                        {t.settings.focus.longBreakMin}
                      </label>
                      <Input
                        type="number"
                        min={1}
                        max={60}
                        value={cloud.longBreakDuration}
                        onChange={(e) => {
                          const n = Number(e.target.value)
                          if (!Number.isNaN(n) && n >= 1) {
                            updateCloud({ longBreakDuration: Math.min(60, Math.round(n)) })
                          }
                        }}
                        className="h-9 text-xs tabular-nums"
                      />
                    </div>

                    <div className="flex flex-col justify-between gap-1.5">
                      <label className="block text-[11px] leading-snug text-muted-foreground">
                        {t.settings.focus.sessionsBeforeLong}
                      </label>
                      <Input
                        type="number"
                        min={1}
                        max={12}
                        value={cloud.sessionsBeforeLongBreak}
                        onChange={(e) => {
                          const n = Number(e.target.value)
                          if (!Number.isNaN(n) && n >= 1) {
                            updateCloud({
                              sessionsBeforeLongBreak: Math.min(12, Math.round(n)),
                            })
                          }
                        }}
                        className="h-9 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                {/* Automation & Sounds */}
                <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t.settings.focus.automationTitle} · {t.settings.focus.soundTitle}
                  </h3>

                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.focus.autoStartBreaks}
                    </span>
                    <ToggleSwitch
                      checked={cloud.autoStartBreaks}
                      onChange={(v) => updateCloud({ autoStartBreaks: v })}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-3">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.focus.autoStartPomodoros}
                    </span>
                    <ToggleSwitch
                      checked={cloud.autoStartPomodoros}
                      onChange={(v) => updateCloud({ autoStartPomodoros: v })}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-3">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.focus.timerSoundEnabled}
                    </span>
                    <ToggleSwitch
                      checked={cloud.timerSoundEnabled}
                      onChange={(v) => updateCloud({ timerSoundEnabled: v })}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3 border-t border-border/60 pt-3">
                    <span className="text-xs text-muted-foreground">
                      {t.settings.focus.timerSoundVolume}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(cloud.timerSoundVolume * 100)}
                      onChange={(e) =>
                        updateCloud({ timerSoundVolume: Number(e.target.value) / 100 })
                      }
                      className="h-1.5 flex-1 cursor-pointer accent-primary"
                    />
                    <span className="w-10 text-right font-mono text-xs tabular-nums text-muted-foreground">
                      {Math.round(cloud.timerSoundVolume * 100)}%
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => ambientAudio.playCompletionChime(cloud.timerSoundVolume)}
                      className="gap-1.5 text-xs"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      {t.settings.focus.previewSound}
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.focus.defaultAmbientNoise}
                    </span>
                    <div className="w-48">
                      <Select
                        value={cloud.defaultAmbientNoise}
                        onValueChange={(v) =>
                          updateCloud({ defaultAmbientNoise: v as AmbientNoiseType })
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ambientOptions.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                {/* Task List Behavior */}
                <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t.settings.focus.taskBehaviorTitle}
                  </h3>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.focus.completedDisplay}
                    </span>
                    <div className="w-64">
                      <Select
                        value={cloud.completedTasksDisplay}
                        onValueChange={(v) =>
                          updateCloud({ completedTasksDisplay: v as CompletedTasksDisplay })
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="bottom">
                            {t.settings.focus.completedBottom}
                          </SelectItem>
                          <SelectItem value="hide">{t.settings.focus.completedHide}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-3">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.focus.showSidebarCounts}
                    </span>
                    <ToggleSwitch
                      checked={cloud.showSidebarCounts}
                      onChange={(v) => updateCloud({ showSidebarCounts: v })}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-3">
                    <div>
                      <p className="text-xs font-medium text-foreground">
                        {t.settings.focus.autoRolloverOverdue}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {t.settings.focus.autoRolloverOverdueDesc}
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={cloud.autoRolloverOverdue}
                      onChange={(v) => {
                        updateCloud({ autoRolloverOverdue: v })
                        if (v) rolloverOverdueTasks()
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 4. NOTIFICATIONS */}
            {activeTab === 'notifications' && (
              <div className="space-y-5">
                <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-foreground">
                        {t.settings.notificationsTab.enableNotifications}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {t.settings.notificationsTab.enableNotificationsDesc}
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={cloud.notificationsEnabled}
                      onChange={(v) => updateCloud({ notificationsEnabled: v })}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.notificationsTab.defaultReminder}
                    </span>
                    <div className="w-48">
                      <Select
                        value={String(cloud.defaultReminderOffsetMin)}
                        onValueChange={(v) =>
                          updateCloud({
                            defaultReminderOffsetMin: Number(v) as ReminderOffsetMin,
                          })
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="0">
                            {t.settings.notificationsTab.remAtTime}
                          </SelectItem>
                          <SelectItem value="5">{t.settings.notificationsTab.rem5m}</SelectItem>
                          <SelectItem value="15">{t.settings.notificationsTab.rem15m}</SelectItem>
                          <SelectItem value="30">{t.settings.notificationsTab.rem30m}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2.5 border-t border-border/60 pt-3">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium text-foreground">
                          {t.settings.notificationsTab.morningDigest}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {t.settings.notificationsTab.morningDigestDesc}
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={cloud.morningDigestEnabled}
                        onChange={(v) => updateCloud({ morningDigestEnabled: v })}
                      />
                    </div>

                    {cloud.morningDigestEnabled && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs text-muted-foreground">
                          {t.settings.notificationsTab.digestTime}
                        </span>
                        <input
                          type="time"
                          value={cloud.morningDigestTime}
                          onChange={(e) =>
                            updateCloud({ morningDigestTime: e.target.value || '09:00' })
                          }
                          className="h-8 rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-foreground">
                        {t.settings.notificationsTab.quietHoursTitle}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {t.settings.notificationsTab.quietHoursDesc}
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={cloud.quietHoursEnabled}
                      onChange={(v) => updateCloud({ quietHoursEnabled: v })}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <span className="text-[11px] text-muted-foreground">
                        {t.settings.notificationsTab.quietStart}
                      </span>
                      <input
                        type="time"
                        value={cloud.quietHoursStart}
                        disabled={!cloud.quietHoursEnabled}
                        onChange={(e) =>
                          updateCloud({ quietHoursStart: e.target.value || '23:00' })
                        }
                        className="h-8 w-full rounded-md border border-input bg-card px-2.5 text-xs text-foreground disabled:opacity-50"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[11px] text-muted-foreground">
                        {t.settings.notificationsTab.quietEnd}
                      </span>
                      <input
                        type="time"
                        value={cloud.quietHoursEnd}
                        disabled={!cloud.quietHoursEnabled}
                        onChange={(e) =>
                          updateCloud({ quietHoursEnd: e.target.value || '08:00' })
                        }
                        className="h-8 w-full rounded-md border border-input bg-card px-2.5 text-xs text-foreground disabled:opacity-50"
                      />
                    </div>
                  </div>
                </div>

                {/* Test Notification Button */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/60 p-4">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleTestNotification()}
                    className="gap-2 text-xs"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    {t.settings.notificationsTab.testNotificationBtn}
                  </Button>
                  {notifFeedback && (
                    <span className="text-xs font-medium text-emerald-500">
                      {notifFeedback}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* 5. SHORTCUTS */}
            {activeTab === 'shortcuts' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    {t.settings.shortcutsTab.shortcutsDesc}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      resetShortcuts()
                      setShortcutConflict(null)
                    }}
                    className="gap-1.5 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t.settings.shortcutsTab.resetDefaults}
                  </Button>
                </div>

                {shortcutConflict && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-400">
                    {shortcutConflict}
                  </div>
                )}

                <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card/60 p-4">
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      {t.settings.shortcutsTab.vimModeTitle}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {t.settings.shortcutsTab.vimModeDesc}
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={cloud.vimModeEnabled}
                    onChange={(v) => updateCloud({ vimModeEnabled: v })}
                  />
                </div>

                {shortcutGroups.map((group) => (
                  <div
                    key={group.title}
                    className="space-y-2 rounded-2xl border border-border bg-card/60 p-4"
                  >
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {group.title}
                    </h3>
                    <div className="divide-y divide-border/60">
                      {group.items.map((item) => {
                        const isRecording = recordingAction === item.id
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between py-2 first:pt-1 last:pb-0"
                          >
                            <span className="text-xs text-foreground">{item.label}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setShortcutConflict(null)
                                setRecordingAction(isRecording ? null : item.id)
                              }}
                              className={cn(
                                'rounded-lg border px-2.5 py-1 font-mono text-xs transition-colors',
                                isRecording
                                  ? 'border-primary bg-primary/15 text-primary'
                                  : 'border-border bg-background/70 text-foreground hover:border-primary/50'
                              )}
                            >
                              {isRecording
                                ? t.settings.shortcutsTab.pressKeys
                                : cloud.shortcuts[item.id]}
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* 6. DESKTOP & SYSTEM (Desktop Tauri ONLY) */}
            {activeTab === 'desktop' && desktopRuntime && (
              <div className="space-y-5">
                <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {t.settings.desktopTab.desktopTitle}
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      {t.settings.desktopTab.desktopDesc}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-3">
                    <div>
                      <p className="text-xs font-medium text-foreground">
                        {t.settings.desktopTab.autostart}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {t.settings.desktopTab.autostartDesc}
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={local.autostartEnabled}
                      onChange={(next) => {
                        void setDesktopAutostart(next).then((actual) => {
                          updateLocal({ autostartEnabled: actual })
                        })
                      }}
                    />
                  </div>

                  {/* Close button behavior */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.desktopTab.closeBehavior}
                    </span>
                    <div className="w-56">
                      <Select
                        value={local.closeBehavior}
                        onValueChange={(val) => {
                          const mode = val as 'tray' | 'quit'
                          updateLocal({ closeBehavior: mode })
                          void setDesktopCloseToTray(mode === 'tray')
                        }}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="tray">
                            {t.settings.desktopTab.closeToTray}
                          </SelectItem>
                          <SelectItem value="quit">
                            {t.settings.desktopTab.closeQuit}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-3">
                    <div>
                      <p className="text-xs font-medium text-foreground">
                        {t.settings.desktopTab.startMinimized}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {t.settings.desktopTab.startMinimizedDesc}
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={local.startMinimizedToTray}
                      onChange={(next) => {
                        updateLocal({ startMinimizedToTray: next })
                        void setDesktopStartMinimized(next)
                      }}
                    />
                  </div>

                  {/* Global Quick Add Hotkey */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
                    <div>
                      <p className="text-xs font-medium text-foreground">
                        {t.settings.desktopTab.globalShortcut}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {t.settings.desktopTab.globalShortcutDesc}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDesktopFeedback(null)
                        setRecordingGlobalHotkey((prev) => !prev)
                      }}
                      className={cn(
                        'rounded-lg border px-3 py-1.5 font-mono text-xs transition-colors',
                        recordingGlobalHotkey
                          ? 'border-primary bg-primary/15 text-primary'
                          : 'border-border bg-background/70 text-foreground hover:border-primary/50'
                      )}
                    >
                      {recordingGlobalHotkey
                        ? t.settings.shortcutsTab.pressKeys
                        : local.globalQuickAddShortcut}
                    </button>
                  </div>

                  {desktopFeedback && (
                    <p className="text-xs text-primary">{desktopFeedback}</p>
                  )}

                  <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-3">
                    <div>
                      <p className="text-xs font-medium text-foreground">
                        {t.settings.desktopTab.alwaysOnTop}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {t.settings.desktopTab.alwaysOnTopDesc}
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={local.alwaysOnTop}
                      onChange={(next) => {
                        updateLocal({ alwaysOnTop: next })
                        void setDesktopAlwaysOnTop(next)
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 7. DATA, SYNC & ACCOUNT */}
            {activeTab === 'data' && (
              <div className="space-y-5">
                {/* Live Sync Status */}
                <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {t.settings.dataTab.syncSectionTitle}
                    </h3>
                    {user && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => void syncEngine.syncNow()}
                        disabled={syncStatus === 'syncing'}
                        className="gap-1.5 text-xs"
                      >
                        <RefreshCw
                          className={cn(
                            'h-3.5 w-3.5',
                            syncStatus === 'syncing' && 'animate-spin'
                          )}
                        />
                        {t.settings.dataTab.syncNowBtn}
                      </Button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-xl border border-border/70 bg-background/50 p-2.5">
                      <span className="text-[10.5px] text-muted-foreground">
                        {t.settings.dataTab.statusLabel}
                      </span>
                      <p className="mt-0.5 font-semibold text-foreground">
                        {!user
                          ? t.sync.local
                          : syncStatus === 'syncing'
                            ? t.sync.syncing
                            : syncStatus === 'offline'
                              ? t.sync.offline
                              : syncStatus === 'error'
                                ? t.sync.error
                                : t.sync.synced}
                      </p>
                    </div>

                    <div className="rounded-xl border border-border/70 bg-background/50 p-2.5">
                      <span className="text-[10.5px] text-muted-foreground">
                        {t.settings.dataTab.lastSyncLabel}
                      </span>
                      <p className="mt-0.5 truncate font-semibold text-foreground">
                        {lastSyncedAt
                          ? new Date(lastSyncedAt).toLocaleTimeString(locale, {
                              hour: '2-digit',
                              minute: '2-digit',
                              hour12: cloud.timeFormat === '12h',
                            })
                          : t.sync.neverSynced}
                      </p>
                    </div>

                    <div className="rounded-xl border border-border/70 bg-background/50 p-2.5">
                      <span className="text-[10.5px] text-muted-foreground">
                        {t.settings.dataTab.queueLabel}
                      </span>
                      <p className="mt-0.5 font-semibold tabular-nums text-foreground">
                        {pendingCount}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Account & Profile */}
                <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t.settings.dataTab.profileTitle}
                  </h3>

                  {user ? (
                    <div className="space-y-3">
                      <p className="text-xs text-muted-foreground">{user.email}</p>

                      <form onSubmit={(e) => void handleSaveDisplayName(e)} className="flex gap-2">
                        <Input
                          value={effectiveDisplayName}
                          onChange={(e) => setDisplayNameDraft(e.target.value)}
                          placeholder={t.settings.dataTab.displayNamePlaceholder}
                          className="h-8 text-xs"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          variant="secondary"
                          disabled={profileBusy}
                          className="shrink-0 text-xs"
                        >
                          {profileBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          {t.settings.dataTab.saveProfileBtn}
                        </Button>
                      </form>

                      <form onSubmit={(e) => void handleUpdatePassword(e)} className="flex gap-2">
                        <Input
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder={t.settings.dataTab.newPasswordPlaceholder}
                          className="h-8 text-xs"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          variant="secondary"
                          disabled={profileBusy || newPassword.length < 6}
                          className="shrink-0 text-xs"
                        >
                          {t.settings.dataTab.updatePasswordBtn}
                        </Button>
                      </form>

                      {profileMessage && (
                        <p className="text-xs font-medium text-primary">{profileMessage}</p>
                      )}

                      <div className="pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void syncEngine.signOut()}
                          className="text-xs text-destructive hover:text-destructive"
                        >
                          {t.sync.signOut}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setOpen(false)
                        setShowAuthModal(true)
                      }}
                      className="text-xs"
                    >
                      {t.settings.dataTab.connectAccountBtn}
                    </Button>
                  )}
                </div>

                {/* Backups & Portability */}
                <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {t.settings.dataTab.backupsTitle}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {t.settings.dataTab.backupsDesc}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={exportFullJsonBackup}
                      className="gap-1.5 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {t.settings.dataTab.exportJson}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={exportTasksMarkdown}
                      className="gap-1.5 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {t.settings.dataTab.exportMd}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={exportTasksCsv}
                      className="gap-1.5 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {t.settings.dataTab.exportCsv}
                    </Button>
                  </div>

                  <div className="space-y-2.5 border-t border-border/60 pt-3">
                    <span className="block text-xs font-medium text-foreground">
                      {t.settings.dataTab.importJsonTitle}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <Select
                        value={importMode}
                        onValueChange={(v) => setImportMode(v as 'merge' | 'replace')}
                      >
                        <SelectTrigger className="h-8 w-52 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="merge">
                            {t.settings.dataTab.importModeMerge}
                          </SelectItem>
                          <SelectItem value="replace">
                            {t.settings.dataTab.importModeReplace}
                          </SelectItem>
                        </SelectContent>
                      </Select>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="application/json,.json"
                        onChange={handleImportFile}
                        className="hidden"
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        className="gap-1.5 text-xs"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {t.settings.dataTab.importSelectFile}
                      </Button>
                    </div>

                    {backupMessage && (
                      <p className="text-xs font-medium text-primary">{backupMessage}</p>
                    )}
                  </div>
                </div>

                {/* Maintenance & Factory Reset */}
                <div className="space-y-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-destructive">
                    {t.settings.dataTab.dangerZoneTitle}
                  </h3>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        void clearSyncQueue().then(() => {
                          useSyncStore.getState().setPendingCount(0)
                          setBackupMessage(t.settings.dataTab.clearCacheDone)
                        })
                      }}
                      className="text-xs"
                    >
                      {t.settings.dataTab.clearCacheBtn}
                    </Button>

                    {!confirmingFactoryReset ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setConfirmingFullWipe(false)
                          setConfirmingFactoryReset(true)
                        }}
                        className="text-xs text-destructive hover:text-destructive"
                      >
                        {t.settings.dataTab.resetFactoryBtn}
                      </Button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-destructive">
                          {t.settings.dataTab.confirmResetFactory}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            resetFactorySettings()
                            setConfirmingFactoryReset(false)
                          }}
                          className="text-xs"
                        >
                          {t.common.confirm}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setConfirmingFactoryReset(false)}
                          className="text-xs"
                        >
                          {t.common.cancel}
                        </Button>
                      </div>
                    )}

                    {!confirmingFullWipe ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={() => {
                          setConfirmingFactoryReset(false)
                          setConfirmingFullWipe(true)
                        }}
                        className="text-xs"
                      >
                        {t.settings.dataTab.wipeWorkspaceBtn}
                      </Button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-destructive">
                          {t.settings.dataTab.confirmWipeWorkspace}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            void syncEngine.wipeLocalWorkspace().then(() => {
                              setConfirmingFullWipe(false)
                              setBackupMessage(t.settings.dataTab.wipeWorkspaceDone)
                            })
                          }}
                          className="text-xs"
                        >
                          {t.common.confirm}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setConfirmingFullWipe(false)}
                          className="text-xs"
                        >
                          {t.common.cancel}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 8. ABOUT */}
            {activeTab === 'about' && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-border bg-card/60 p-5">
                  <div className="flex items-center gap-3">
                    <BrandLogo size="md" />
                    <div>
                      <h2 className="text-base font-semibold tracking-tight text-foreground">
                        tmsg
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        {t.settings.aboutTab.aboutDesc}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 divide-y divide-border/60 text-xs">
                    <div className="flex items-center justify-between py-2.5">
                      <span className="text-muted-foreground">
                        {t.settings.aboutTab.versionLabel}
                      </span>
                      <span className="font-mono font-semibold text-foreground">
                        v{APP_VERSION}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <span className="text-muted-foreground">
                        {t.settings.aboutTab.platformLabel}
                      </span>
                      <span className="font-medium text-foreground">{platformLabel}</span>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <span className="text-muted-foreground">
                        {t.settings.aboutTab.storageLabel}
                      </span>
                      <span className="font-medium text-foreground">
                        IndexedDB + Supabase Realtime
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-2.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="default"
                      disabled={manualUpdateStatus === 'checking'}
                      onClick={() => void checkForUpdates({ manual: true })}
                      className="gap-1.5 text-xs"
                    >
                      <RefreshCw
                        className={cn(
                          'h-3.5 w-3.5',
                          manualUpdateStatus === 'checking' && 'animate-spin'
                        )}
                      />
                      {manualUpdateStatus === 'checking'
                        ? t.updates.checking
                        : t.updates.checkBtn}
                    </Button>

                    <a
                      href={releaseUrl || 'https://github.com/saidglyv/tmsg/releases'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {t.settings.aboutTab.githubReleasesBtn}
                    </a>

                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => void handleCopyDiagnostics()}
                      className="gap-1.5 text-xs"
                    >
                      {copiedDiag ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedDiag
                        ? t.settings.aboutTab.diagnosticsCopied
                        : t.settings.aboutTab.copyDiagnosticsBtn}
                    </Button>
                  </div>

                  {manualUpdateStatus !== 'idle' && manualUpdateStatus !== 'checking' && (
                    <div className="mt-3 rounded-xl border border-border/70 bg-background/60 px-3 py-2 text-xs">
                      {manualUpdateStatus === 'available' && availableVersion ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-primary">
                            {t.updates.availableBanner.replace('{version}', availableVersion)}
                          </span>
                          <a
                            href={releaseUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-primary underline underline-offset-2"
                          >
                            {t.updates.downloadBtn}
                          </a>
                        </div>
                      ) : manualUpdateStatus === 'up_to_date' ? (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {t.updates.upToDate} (v{APP_VERSION})
                        </span>
                      ) : (
                        <span className="text-muted-foreground">{t.updates.checkFailed}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
