import { useEffect, useState } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useTranslation } from '@/i18n/useTranslation'
import { keyboardEventToCombo, normalizeCombo } from '@/lib/shortcuts'
import { fetchDesktopStatus, isDesktopTauri, setDesktopAlwaysOnTop, setDesktopAutostart, setDesktopCloseToTray, setDesktopGlobalShortcut, setDesktopStartMinimized } from '@/lib/tauri-runtime'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { ToggleSwitch } from './SettingsFields'

export function DesktopSettings() {
  const { t } = useTranslation()
  const open = useSettingsStore((s) => s.isSettingsOpen)
  const local = useSettingsStore((s) => s.local)
  const updateLocal = useSettingsStore((s) => s.updateLocalSettings)
  const desktopRuntime = isDesktopTauri()
  const [recordingGlobalHotkey, setRecordingGlobalHotkey] = useState(false)
  const [desktopFeedback, setDesktopFeedback] = useState<string | null>(null)

  function applySetting(change: Promise<void>, patch: Parameters<typeof updateLocal>[0]) {
    setDesktopFeedback(null)
    void change.then(() => updateLocal(patch)).catch((error: unknown) => {
      setDesktopFeedback(String(error))
    })
  }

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

  // Capture desktop global hotkey combination
  useEffect(() => {
    if (!open || !recordingGlobalHotkey || !desktopRuntime) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (!useSettingsStore.getState().isSettingsOpen) return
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
  }, [open, recordingGlobalHotkey, desktopRuntime, updateLocal, t.settings.desktopTab])

  return (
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
              setDesktopFeedback(null)
              void setDesktopAutostart(next)
                .then((actual) => updateLocal({ autostartEnabled: actual }))
                .catch((error: unknown) => setDesktopFeedback(String(error)))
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
                applySetting(setDesktopCloseToTray(mode === 'tray'), { closeBehavior: mode })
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
              applySetting(setDesktopStartMinimized(next), { startMinimizedToTray: next })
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
              applySetting(setDesktopAlwaysOnTop(next), { alwaysOnTop: next })
            }}
          />
        </div>

        {desktopFeedback && (
          <p role="status" className="text-xs text-primary">{desktopFeedback}</p>
        )}
      </div>
    </div>
  )
}
