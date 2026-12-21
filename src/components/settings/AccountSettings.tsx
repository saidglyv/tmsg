import { Score } from '@/components/analytics/Score'
import { useTaskStore } from '@/stores/useTaskStore'
import { useHabitsStore } from '@/stores/useHabitsStore'
import { useFocusStore } from '@/stores/useFocusStore'
import { useTodayISO } from '@/hooks/useTodayISO'
import { isTwelveHourClock } from '@/lib/date-utils'
import { useState } from 'react'
import { Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslation } from '@/i18n/useTranslation'
import { syncEngine } from '@/lib/sync-engine'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useSyncStore } from '@/stores/useSyncStore'

export function AccountSettings() {
  const tasks = useTaskStore((s) => s.tasks)
  const habits = useHabitsStore((s) => s.habits)
  const sessions = useFocusStore((s) => s.focus_sessions)
  const today = useTodayISO()
  const { t, locale } = useTranslation()
  const setOpen = useSettingsStore((s) => s.setSettingsOpen)
  const cloud = useSettingsStore((s) => s.cloud)

  const user = useSyncStore((s) => s.user)
  const syncStatus = useSyncStore((s) => s.status)
  const pendingCount = useSyncStore((s) => s.pendingCount)
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt)
  const setShowAuthModal = useSyncStore((s) => s.setShowAuthModal)

  const [displayNameDraft, setDisplayNameDraft] = useState<string | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [profileMessage, setProfileMessage] = useState<string | null>(null)
  const [profileBusy, setProfileBusy] = useState(false)
  const effectiveDisplayName = displayNameDraft ?? (cloud.displayName || user?.displayName || '')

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

  return (
    <div className="space-y-5">
      <Score tasks={tasks} sessions={sessions} habits={habits} today={today} />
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
              <RefreshCw className={cn('h-3.5 w-3.5', syncStatus === 'syncing' && 'animate-spin')} />
              {t.settings.dataTab.syncNowBtn}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-xl border border-border/70 bg-background/50 p-2.5">
            <span className="text-xs text-muted-foreground">{t.settings.dataTab.statusLabel}</span>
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
            <span className="text-xs text-muted-foreground">{t.settings.dataTab.lastSyncLabel}</span>
            <p className="mt-0.5 truncate font-semibold text-foreground">
              {lastSyncedAt
                ? new Date(lastSyncedAt).toLocaleTimeString(locale, {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: isTwelveHourClock(cloud.timeFormat),
                  })
                : t.sync.neverSynced}
            </p>
          </div>

          <div className="rounded-xl border border-border/70 bg-background/50 p-2.5">
            <span className="text-xs text-muted-foreground">{t.settings.dataTab.queueLabel}</span>
            <p className="mt-0.5 font-semibold tabular-nums text-foreground">{pendingCount}</p>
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

            {profileMessage && <p className="text-xs font-medium text-primary">{profileMessage}</p>}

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
    </div>
  )
}
