import { DateField } from '@/components/ui/DateField'
import { clearFeedChanges, useFeeds } from '@/lib/calendar-feeds'
import { readAgenda, useDeviceAgenda, disableAgenda } from '@/lib/device-agenda'
import { DayButtons } from '@/components/tasks/TaskExtras'
import { Switches } from './MobileSettings'
import { configure } from '@/stores/mobile'
import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { isTwelveHourClock } from '@/lib/date-utils'
import { playTone, reminderTimes } from '@/lib/signals'
import { isTauriRuntime, isAndroidTauri } from '@/lib/tauri-runtime'
import { ensureNotificationPermission } from '@/lib/notifications'
import { useState, useEffect, useMemo } from 'react'
import { Bell } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useTranslation } from '@/i18n/useTranslation'
import { sendTestNotification } from '@/lib/notifications'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { ReminderOffsetMin } from '@/types'
import { ToggleSwitch } from './SettingsFields'

function DeviceCalendar() {
  const { t, m } = useTranslation()
  const { enabled, rows, error, request } = useDeviceAgenda()
  return (
    <section className="prefs card-stack">
      <div className="pref-row">
        {m('deviceAgenda')}
        <ToggleSwitch
          label={m('deviceAgenda')}
          checked={enabled}
          onChange={(on) => (on ? readAgenda(true) : disableAgenda())}
        />
      </div>
      <p className="text-xs text-muted-foreground">{m('deviceHelp')}</p>
      {request ? (
        <progress />
      ) : (
        enabled && (
          <button className="pill" onClick={() => readAgenda(true)}>
            {m('refresh')} · {rows.length}
          </button>
        )
      )}
      {error && (
        <p role="alert">
          {m('permission')} · {t.settings.dataTab.importError}
        </p>
      )}
    </section>
  )
}
function PermissionStatus() {
  const { m } = useTranslation()
  const [allowed, save] = useState<boolean | null>(null)
  useEffect(() => {
    let live = true
    const read = async () => {
      try {
        const ok = isTauriRuntime()
          ? await (await import('@tauri-apps/plugin-notification')).isPermissionGranted()
          : 'Notification' in window && Notification.permission === 'granted'
        if (live) save(ok)
      } catch {
        if (live) save(false)
      }
    }
    void read()
    window.addEventListener('focus', read)
    return () => {
      live = false
      window.removeEventListener('focus', read)
    }
  }, [])
  return (
    <div className="prefs card-stack">
      <div className="pref-row">
        <span className="min-w-0">{m('permission')}</span>
        {allowed ? (
          '✓'
        ) : allowed === false &&
          (isTauriRuntime() ||
            ('Notification' in window && Notification.permission === 'default')) ? (
          <button
            className="pill"
            onClick={async () => save(await ensureNotificationPermission({ promptBrowser: true }))}
          >
            {m('grant')}
          </button>
        ) : (
          '—'
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{m('help')}</p>
    </div>
  )
}
function UpcomingReminders() {
  const changes = useFeeds((s) => s.rows).flatMap((row) =>
    (row.changes ?? []).map((change) => ({ ...change, host: new URL(row.url).hostname }))
  )
  const { m, locale } = useTranslation()
  const cloud = useSettingsStore((s) => s.cloud)
  const tasks = useTaskStore((s) => s.tasks)
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 30000)
    return () => clearInterval(id)
  }, [])
  const rows = useMemo(
    () =>
      tasks
        .flatMap((task) =>
          reminderTimes(task, cloud)
            .filter((at) => at >= now)
            .map((at) => ({ task, at }))
        )
        .sort((a, b) => a.at - b.at),
    [cloud, tasks, now]
  )
  const { t } = useTranslation()
  return (
    <section className="card-stack prefs">
      <details open={!!changes.length}>
        <summary>
          {m('feeds')} · {changes.length}
        </summary>
        {changes.length ? (
          <>
            <button className="pill" onClick={clearFeedChanges}>
              {t.common.clear}
            </button>
            {changes.map(({ item, removed, host }, i) => (
              <div className="pref-row" key={i}>
                <span className={removed ? 'line-through opacity-70' : 'text-primary'}>
                  {removed ? '−' : '+'} {item.title}
                </span>
                <small className="text-right">
                  {item.date} {item.time}
                  <br />
                  {host}
                </small>
              </div>
            ))}
          </>
        ) : (
          <p className="py-2 text-xs text-muted-foreground">{m('empty')}</p>
        )}
      </details>
      <div className="flex items-center gap-2 font-semibold">
        <Bell size={16} className="text-primary" />
        {m('reminders')} · {rows.length}
      </div>
      {!rows.length && <p className="mt-3 text-xs text-muted-foreground">{m('empty')}</p>}
      <div className="max-h-52 overflow-auto">
        {rows.map(({ task, at }) => (
          <button
            key={task.id + '-' + at}
            className="pref-row w-full text-left"
            onClick={() => {
              const ui = useUiStore.getState()
              useSettingsStore.getState().setSettingsOpen(false)
              ui.setActiveView({ type: 'smart', id: 'all' })
              ui.selectTask(task.id)
            }}
          >
            <span className="truncate">{task.title}</span>
            <time
              className="shrink-0 text-xs text-muted-foreground"
              dateTime={new Date(at).toISOString()}
            >
              {new Date(at).toLocaleString(locale, {
                day: 'numeric',
                month: 'short',
                hour: 'numeric',
                minute: '2-digit',
                hour12: isTwelveHourClock(cloud.timeFormat),
              })}
            </time>
          </button>
        ))}
      </div>
    </section>
  )
}
export function NotificationsSettings() {
  const { t, m } = useTranslation()
  const cloud = useSettingsStore((s) => s.cloud)
  const updateCloud = useSettingsStore((s) => s.updateCloudSettings)
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null)

  const p = cloud.mobile
  const [slot, setSlot] = useState('18:00')
  const handleTestNotification = async () => {
    const sent = await sendTestNotification()
    setNotifFeedback(sent ? t.notifications.testSentFeedback : t.notifications.testFallbackFeedback)
    window.setTimeout(() => setNotifFeedback(null), 4000)
  }

  return (
    <div className="space-y-5">
      <UpcomingReminders />
      <PermissionStatus />
      {window.TmsgNative && <DeviceCalendar />}
      <div className="prefs card-stack">
        <Switches items={[['buzz', m('buzz')]]} />
        <Switches
          items={[
            ['privacy', m('privacy')],
            ['insist', m('insist')],
            ['urgentAlarm', m('urgentAlarm')],
          ]}
        />
        {(isAndroidTauri() || window.TmsgNative) && (
          <>
            <Switches
              items={[
                ['alarmBuzz', m('alarmBuzz')],
                ['persist', m('persist')],
                ['popup', m('popup')],
                ['actionDone', t.tasks.markComplete],
                ['actionLater', m('later')],
              ]}
            />
            <div className="my-2 rounded-xl bg-background p-3 text-xs">
              <strong>tmsg · {m('preview')}</strong>
              <p>{p.privacy ? t.notifications.taskReminderTitle : t.onboarding.examples[0]}</p>
              <div className="mt-2 flex gap-3 text-primary">
                {p.actionDone && <span>{t.tasks.markComplete}</span>}
                {p.actionLater && (
                  <span>
                    {m('later')} · 10 {t.common.minutesShort}
                  </span>
                )}
              </div>
            </div>
          </>
        )}
        {(isAndroidTauri() || window.TmsgNative) && (
          <label className="pref-row">
            {m('sticky')}
            <ToggleSwitch
              label={m('sticky')}
              checked={cloud.mobile.sticky}
              onChange={async (sticky) => {
                if (!sticky || (await ensureNotificationPermission())) configure({ sticky })
                else setNotifFeedback(t.notifications.testFallbackFeedback)
              }}
            />
          </label>
        )}
        <label className="pref-row">
          P1 · {m('sound')}
          <select
            value={p.alarmHigh ?? ''}
            onChange={(e) => {
              configure({ alarmHigh: e.target.value === '' ? undefined : +e.target.value })
              playTone(e.target.value === '' ? p.alarm : +e.target.value)
            }}
          >
            <option value="">—</option>
            {[0, 1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n ? '♪ ' + n : t.common.none}
              </option>
            ))}
          </select>
        </label>
        {(['tone', 'alarm'] as const).map((k) => (
          <label className="pref-row" key={k}>
            {m(k === 'alarm' ? 'sound' : 'tone')}
            <select
              value={cloud.mobile[k]}
              onChange={(e) => {
                configure({ [k]: +e.target.value })
                playTone(+e.target.value)
              }}
            >
              {[0, 1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n ? '♪ ' + n : t.common.none}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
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
            label={t.settings.notificationsTab.enableNotifications}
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
                <SelectItem value="0">{t.settings.notificationsTab.remAtTime}</SelectItem>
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
              label={t.settings.notificationsTab.morningDigest}
              checked={cloud.morningDigestEnabled}
              onChange={(v) => updateCloud({ morningDigestEnabled: v })}
            />
          </div>

          {cloud.morningDigestEnabled && (
            <div className="prefs space-y-2">
              <DayButtons days={p.digestDays} change={(digestDays) => configure({ digestDays })} />
              <Switches
                items={[
                  ['overdue', m('overdue')],
                  ['untimed', m('untimed')],
                ]}
              />
              {p.digestTimes.map((time) => (
                <button
                  className="pill"
                  key={time}
                  onClick={() =>
                    configure({ digestTimes: p.digestTimes.filter((t) => t !== time) })
                  }
                >
                  {time} ×
                </button>
              ))}
              <div className="pref-row">
                <DateField
                  type="time"
                  aria-label={m('dates')}
                  value={slot}
                  onChange={(e) => setSlot(e.target.value)}
                />
                <button
                  disabled={
                    !slot ||
                    slot === cloud.morningDigestTime ||
                    p.digestTimes.includes(slot) ||
                    p.digestTimes.length >= 5
                  }
                  onClick={() => configure({ digestTimes: [...p.digestTimes, slot] })}
                >
                  + {t.common.add}
                </button>
              </div>
            </div>
          )}
          {cloud.morningDigestEnabled && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">
                {t.settings.notificationsTab.digestTime}
              </span>
              <DateField
                type="time"
                value={cloud.morningDigestTime}
                onChange={(e) => updateCloud({ morningDigestTime: e.target.value || '09:00' })}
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
            label={t.settings.notificationsTab.quietHoursTitle}
            checked={cloud.quietHoursEnabled}
            onChange={(v) => updateCloud({ quietHoursEnabled: v })}
          />
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <div className="space-y-1">
            <span className="text-[11px] text-muted-foreground">
              {t.settings.notificationsTab.quietStart}
            </span>
            <DateField
              type="time"
              value={cloud.quietHoursStart}
              disabled={!cloud.quietHoursEnabled}
              onChange={(e) => updateCloud({ quietHoursStart: e.target.value || '23:00' })}
              className="h-8 w-full rounded-md border border-input bg-card px-2.5 text-xs text-foreground disabled:opacity-50"
            />
          </div>
          <div className="space-y-1">
            <span className="text-[11px] text-muted-foreground">
              {t.settings.notificationsTab.quietEnd}
            </span>
            <DateField
              type="time"
              value={cloud.quietHoursEnd}
              disabled={!cloud.quietHoursEnabled}
              onChange={(e) => updateCloud({ quietHoursEnd: e.target.value || '08:00' })}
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
          <span className="text-xs font-medium text-emerald-500">{notifFeedback}</span>
        )}
      </div>
    </div>
  )
}
