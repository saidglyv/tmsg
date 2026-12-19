import { useState } from 'react'
import { Bell } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useTranslation } from '@/i18n/useTranslation'
import { sendTestNotification } from '@/lib/notifications'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { ReminderOffsetMin } from '@/types'
import { ToggleSwitch } from './SettingsFields'

export function NotificationsSettings() {
  const { t } = useTranslation()
  const cloud = useSettingsStore((s) => s.cloud)
  const updateCloud = useSettingsStore((s) => s.updateCloudSettings)
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null)

  const handleTestNotification = async () => {
    const sent = await sendTestNotification()
    setNotifFeedback(
      sent
        ? t.notifications.testSentFeedback
        : t.notifications.testFallbackFeedback
    )
    window.setTimeout(() => setNotifFeedback(null), 4000)
  }

  return (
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
  )
}
