import { X } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { useEffect, useState, type ReactNode } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'

interface ResponsiveModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
  desktopClassName?: string
  mobileHeader?: ReactNode
  centered?: boolean
}

export function useIsMobileViewport(maxWidthPx = 767): boolean {
  const query = `(max-width: ${maxWidthPx}px)`
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    return window.matchMedia(query).matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia(query)
    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [query])

  return matches
}

export function ResponsiveModal({
  open,
  onOpenChange,
  title,
  description,
  children,
  desktopClassName,
  mobileHeader,
  centered,
}: ResponsiveModalProps) {
  const isMobile = useIsMobileViewport()
  const { t } = useTranslation()

  if (isMobile && centered) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="phone-dialog"
          hideClose
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            ;(e.currentTarget as HTMLElement).focus({ preventScroll: true })
          }}
        >
          <DialogTitle>{title}</DialogTitle>
          {children}
        </DialogContent>
      </Dialog>
    )
  }
  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          {...(!description ? { 'aria-describedby': undefined } : {})}
          showHandle
          onSwipeClose={() => onOpenChange(false)}
          className="phone-modal max-h-[88dvh] overflow-y-auto px-4 pb-6 pt-1"
        >
          <div className={mobileHeader ? 'sr-only' : 'modal-heading'}>
            {!mobileHeader && (
              <button type="button" aria-label={t.common.close} onClick={() => onOpenChange(false)}>
                <X size={20} />
              </button>
            )}
            <SheetTitle className="text-base font-semibold text-foreground">{title}</SheetTitle>
            {description && (
              <SheetDescription className="text-xs text-muted-foreground">
                {description}
              </SheetDescription>
            )}
          </div>
          {mobileHeader}
          {children}
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        {...(!description ? { 'aria-describedby': undefined } : {})}
        className={cn('sm:max-w-md', desktopClassName)}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}
