import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslation } from '@/i18n/useTranslation'
import { keyboardEventToCombo, normalizeCombo } from '@/lib/shortcuts'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { ShortcutActionId } from '@/types'
import { ToggleSwitch } from './SettingsFields'

export function ShortcutSettings() {
  const { t } = useTranslation()
  const open = useSettingsStore((s) => s.isSettingsOpen)
  const cloud = useSettingsStore((s) => s.cloud)
  const updateCloud = useSettingsStore((s) => s.updateCloudSettings)
  const setShortcut = useSettingsStore((s) => s.setShortcut)
  const resetShortcuts = useSettingsStore((s) => s.resetShortcuts)
  const [recordingAction, setRecordingAction] = useState<ShortcutActionId | null>(null)
  const [shortcutConflict, setShortcutConflict] = useState<string | null>(null)

  // Capture app shortcut key combination
  useEffect(() => {
    if (!open || !recordingAction) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (!useSettingsStore.getState().isSettingsOpen) return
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
  }, [open, recordingAction, cloud.shortcuts, setShortcut, t.settings.shortcutsTab.conflictWarning])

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
  )
}
