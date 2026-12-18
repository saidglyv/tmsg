import { ArrowUpRight, X } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { useUpdateStore } from '@/lib/update-checker'

export function UpdateBanner() {
  const { t } = useTranslation()
  const availableVersion = useUpdateStore((s) => s.availableVersion)
  const releaseUrl = useUpdateStore((s) => s.releaseUrl)
  const bannerDismissed = useUpdateStore((s) => s.bannerDismissed)
  const dismissBanner = useUpdateStore((s) => s.dismissBanner)

  if (!availableVersion || bannerDismissed) return null

  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-primary/25 bg-primary/8 px-4 py-1.5 text-xs text-foreground">
      <span className="truncate font-medium">
        {t.updates.availableBanner.replace('{version}', availableVersion)}
      </span>
      <div className="flex shrink-0 items-center gap-2">
        <a
          href={releaseUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <span>{t.updates.downloadBtn}</span>
          <ArrowUpRight className="h-3 w-3" />
        </a>
        <button
          type="button"
          onClick={dismissBanner}
          aria-label={t.common.close}
          className="rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}
