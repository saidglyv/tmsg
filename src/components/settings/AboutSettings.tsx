import { Disclosure } from '@/components/ui/fields'
import { useMemo, useState } from 'react'
import { Check, Copy, ExternalLink, RefreshCw } from 'lucide-react'
import { AppLogo } from '@/components/ui/AppLogo'
import { Button } from '@/components/ui/button'
import { useTranslation } from '@/i18n/useTranslation'
import { detectRuntimePlatform } from '@/lib/tauri-runtime'
import { APP_VERSION, useUpdateStore } from '@/lib/update-checker'
import { cn } from '@/lib/utils'
import { useFocusStore } from '@/stores/useFocusStore'
import { useHabitsStore } from '@/stores/useHabitsStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useSyncStore } from '@/stores/useSyncStore'
import { useTaskStore } from '@/stores/useTaskStore'

export function AboutSettings() {
  const { t, m } = useTranslation()
  const cloud = useSettingsStore((s) => s.cloud)
  const projects = useTaskStore((s) => s.projects)
  const tasks = useTaskStore((s) => s.tasks)
  const habits = useHabitsStore((s) => s.habits)
  const focusSessions = useFocusStore((s) => s.focus_sessions)
  const syncStatus = useSyncStore((s) => s.status)
  const pendingCount = useSyncStore((s) => s.pendingCount)
  const [copiedDiag, setCopiedDiag] = useState(false)

  const manualUpdateStatus = useUpdateStore((s) => s.manualStatus)
  const availableVersion = useUpdateStore((s) => s.availableVersion)
  const releaseUrl = useUpdateStore((s) => s.releaseUrl)
  const checkForUpdates = useUpdateStore((s) => s.checkForUpdates)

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

  return (
    <div className="space-y-5">
      <Disclosure className="prefs card-stack" title={<>{m('assist')}</>}>
        <p className="mb-2">{m('tip')}</p>
        <p className="mb-2">{t.tasks.quickAddPlaceholder}</p>
        <p className="mb-2">{m('hidden')}</p>
        <p>{m('help')}</p>
      </Disclosure>
      <div className="rounded-2xl border border-border bg-card/60 p-5">
        <div className="flex items-center gap-3">
          <AppLogo size="md" />
          <div>
            <h2 className="text-base font-semibold tracking-tight text-foreground">tmsg</h2>
            <p className="text-xs text-muted-foreground">{t.settings.aboutTab.aboutDesc}</p>
          </div>
        </div>

        <div className="mt-5 divide-y divide-border/60 text-xs">
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted-foreground">{t.settings.aboutTab.versionLabel}</span>
            <span className="font-mono font-semibold text-foreground">v{APP_VERSION}</span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted-foreground">{t.settings.aboutTab.platformLabel}</span>
            <span className="font-medium text-foreground">{platformLabel}</span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-muted-foreground">{t.settings.aboutTab.storageLabel}</span>
            <span className="font-medium text-foreground">IndexedDB + Supabase Realtime</span>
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
              className={cn('h-3.5 w-3.5', manualUpdateStatus === 'checking' && 'animate-spin')}
            />
            {manualUpdateStatus === 'checking' ? t.updates.checking : t.updates.checkBtn}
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
  )
}
