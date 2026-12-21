import { isTwelveHourClock } from '@/lib/date-utils'
import {
  AlertCircle,
  CheckCircle2,
  CloudOff,
  LogIn,
  LogOut,
  RefreshCw,
  Settings,
  User,
  WifiOff,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useTranslation } from '@/i18n/useTranslation'
import { syncEngine } from '@/lib/sync-engine'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useSyncStore } from '@/stores/useSyncStore'

interface SyncStatusIndicatorProps {
  onOpenAuth?: () => void
}

export function SyncStatusIndicator({ onOpenAuth }: SyncStatusIndicatorProps) {
  const { t, locale } = useTranslation()
  const user = useSyncStore((s) => s.user)
  const isConfigured = useSyncStore((s) => s.isConfigured)
  const status = useSyncStore((s) => s.status)
  const isOnline = useSyncStore((s) => s.isOnline)
  const pendingCount = useSyncStore((s) => s.pendingCount)
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt)
  const lastError = useSyncStore((s) => s.lastError)
  const setShowAuthModal = useSyncStore((s) => s.setShowAuthModal)

  const displayName = useSettingsStore((s) => s.cloud.displayName)
  const timeFormat = useSettingsStore((s) => s.cloud.timeFormat)
  const openSettings = useSettingsStore((s) => s.openSettings)

  const formatSyncTime = (iso: string | null): string => {
    if (!iso) return t.sync.neverSynced
    try {
      return new Date(iso).toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: isTwelveHourClock(timeFormat),
      })
    } catch {
      return ''
    }
  }

  const handleOpenAuth = () => {
    onOpenAuth?.()
    setShowAuthModal(true)
  }

  const handleManualSync = () => {
    if (!user || !isConfigured) return
    void syncEngine.syncNow()
  }

  const handleSignOut = () => {
    void syncEngine.signOut()
  }

  let label: string
  let tooltip: string
  let dotClass: string
  let textClass: string
  let Icon: typeof CloudOff
  let iconSpin = false

  if (!user) {
    label = t.sync.local
    tooltip = isConfigured ? t.sync.localTooltip : t.sync.noKeysTooltip
    dotClass = 'bg-muted-foreground/60'
    textClass = 'text-muted-foreground'
    Icon = isOnline ? CloudOff : WifiOff
  } else if (status === 'syncing') {
    label = t.sync.syncing
    tooltip = pendingCount > 0 ? `${t.sync.pendingQueue}: ${pendingCount}` : t.sync.syncing
    dotClass = 'bg-primary animate-pulse'
    textClass = 'text-primary'
    Icon = RefreshCw
    iconSpin = true
  } else if (!isOnline || status === 'offline') {
    label = pendingCount > 0 ? `${t.sync.offline} (${pendingCount})` : t.sync.offline
    tooltip = pendingCount > 0 ? `${t.sync.pendingQueue}: ${pendingCount}` : t.sync.offline
    dotClass = 'bg-amber-400'
    textClass = 'text-amber-500 dark:text-amber-400'
    Icon = WifiOff
  } else if (status === 'error') {
    label = pendingCount > 0 ? `${t.sync.error} (${pendingCount})` : t.sync.error
    tooltip = lastError ? `${t.sync.error}: ${lastError}` : t.sync.error
    dotClass = 'bg-destructive'
    textClass = 'text-destructive'
    Icon = AlertCircle
  } else {
    label = t.sync.synced
    tooltip = `${t.sync.updatedAt} ${formatSyncTime(lastSyncedAt)}`
    dotClass = 'bg-emerald-400'
    textClass = 'text-emerald-600 dark:text-emerald-400'
    Icon = CheckCircle2
  }

  return (
    <div className="flex items-center justify-between gap-2 border-t border-sidebar-border px-3 py-2">
      <button
        type="button"
        onClick={user ? handleManualSync : handleOpenAuth}
        title={tooltip}
        className="flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors hover:bg-sidebar-accent"
      >
        <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', dotClass)} />
        <Icon className={cn('h-3.5 w-3.5 shrink-0', textClass, iconSpin && 'animate-spin')} />
        <span className={cn('truncate', textClass)}>{label}</span>
      </button>

      {user ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              title={displayName || user.email}
              aria-label={t.sync.account}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
            >
              <User className="h-3.5 w-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top" className="w-56">
            <div className="px-2 py-1.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                {displayName || t.sync.account}
              </p>
              <p className="truncate text-xs font-medium text-foreground">{user.email}</p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleManualSync}>
              <RefreshCw className="h-3.5 w-3.5" />
              {t.sync.syncNow}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                onOpenAuth?.()
                openSettings('account')
              }}
            >
              <Settings className="h-3.5 w-3.5" />
              {t.nav.settings}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={handleSignOut}
              className="text-destructive focus:text-destructive"
            >
              <LogOut className="h-3.5 w-3.5" />
              {t.sync.signOut}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <button
          type="button"
          onClick={handleOpenAuth}
          title={t.sync.signIn}
          className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
        >
          <LogIn className="h-3 w-3" />
          <span>{t.sync.signIn}</span>
        </button>
      )}
    </div>
  )
}
