import { useMemo } from 'react'
import { Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useTranslation } from '@/i18n/useTranslation'
import { ambientAudio } from '@/lib/ambient-audio'
import { getAmbientNoiseOptions } from '@/lib/constants'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type { AmbientNoiseType, CompletedTasksDisplay } from '@/types'
import { ToggleSwitch, NumberSettingField } from './SettingsFields'

export function FocusSettings() {
  const { t } = useTranslation()
  const cloud = useSettingsStore((s) => s.cloud)
  const updateCloud = useSettingsStore((s) => s.updateCloudSettings)
  const rolloverOverdueTasks = useTaskStore((s) => s.rolloverOverdueTasks)
  const ambientOptions = useMemo(() => getAmbientNoiseOptions(t), [t])

  return (
    <div className="space-y-6">
      <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t.settings.focus.durationsTitle}
        </h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <NumberSettingField
            label={t.settings.focus.focusMin}
            value={cloud.focusDuration}
            max={120}
            onChange={(value) => updateCloud({ focusDuration: value })}
          />
          <NumberSettingField
            label={t.settings.focus.shortBreakMin}
            value={cloud.shortBreakDuration}
            max={60}
            onChange={(value) => updateCloud({ shortBreakDuration: value })}
          />
          <NumberSettingField
            label={t.settings.focus.longBreakMin}
            value={cloud.longBreakDuration}
            max={60}
            onChange={(value) => updateCloud({ longBreakDuration: value })}
          />
          <NumberSettingField
            label={t.settings.focus.sessionsBeforeLong}
            value={cloud.sessionsBeforeLongBreak}
            max={12}
            onChange={(value) => updateCloud({ sessionsBeforeLongBreak: value })}
          />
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
  )
}
