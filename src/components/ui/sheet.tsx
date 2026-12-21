import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { useTranslation } from '@/i18n/useTranslation'
import { triggerHaptic } from '@/lib/haptics'
import { cn } from '@/lib/utils'

import { DialogRoot } from './layer-root'
const Sheet = DialogRoot
const SheetTrigger = DialogPrimitive.Trigger
const SheetClose = DialogPrimitive.Close
const SheetPortal = DialogPrimitive.Portal

const SheetOverlay = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      'tmsg-overlay-anim fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]',
      className
    )}
    {...props}
  />
))
SheetOverlay.displayName = DialogPrimitive.Overlay.displayName

interface SheetContentProps extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  side?: 'left' | 'right' | 'bottom'
  showHandle?: boolean
  onSwipeClose?: () => void
}

const SheetContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  SheetContentProps
>(({ side = 'right', showHandle = false, onSwipeClose, className, children, ...props }, ref) => {
  const { t } = useTranslation()
  const dragOffsetY = React.useRef(0)
  const startYRef = React.useRef<number | null>(null)
  const closeBtnRef = React.useRef<HTMLButtonElement | null>(null)

  const handleTouchStart = (e: React.TouchEvent) => {
    if (side !== 'bottom') return
    startYRef.current = e.touches[0]?.clientY ?? null
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    if (side !== 'bottom' || startYRef.current === null) return
    const currentY = e.touches[0]?.clientY ?? startYRef.current
    const delta = currentY - startYRef.current
    if (delta > 0 || dragOffsetY.current) {
      if (delta > 72 && dragOffsetY.current <= 72) triggerHaptic()
      dragOffsetY.current = Math.max(0, delta)
      const panel = e.currentTarget.parentElement!
      panel.style.transition = 'none'
      panel.style.transform = 'translate3d(0,' + dragOffsetY.current + 'px,0)'
    }
  }

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (side !== 'bottom' || startYRef.current === null) return
    const shouldClose = dragOffsetY.current > 72 && e.type !== 'touchcancel'
    const panel = e.currentTarget.parentElement!
    panel.style.transition = 'transform var(--travel)'
    panel.style.transform = ''
    startYRef.current = null
    dragOffsetY.current = 0
    if (shouldClose) {
      if (onSwipeClose) {
        onSwipeClose()
      } else {
        closeBtnRef.current?.click()
      }
    }
  }

  return (
    <SheetPortal>
      <SheetOverlay />
      <DialogPrimitive.Content
        ref={ref}
        onOpenAutoFocus={(event) => {
          if (side === 'bottom' && !className?.includes('quick-panel')) {
            event.preventDefault()
            ;(event.currentTarget as HTMLElement).focus({ preventScroll: true })
          }
        }}
        className={cn(
          'fixed z-50 flex flex-col bg-card text-card-foreground shadow-2xl outline-none',
          side === 'left' &&
            'tmsg-sheet-left safe-area-top safe-area-bottom inset-y-0 left-0 h-full w-[280px] max-w-[85vw] border-r border-border',
          side === 'right' &&
            'tmsg-sheet-right safe-area-top safe-area-bottom inset-y-0 right-0 h-full w-full max-w-md border-l border-border',
          side === 'bottom' &&
            'tmsg-sheet-bottom safe-area-bottom inset-x-0 bottom-0 max-h-[92dvh] rounded-t-2xl border-t border-border',
          className
        )}
        {...props}
      >
        <DialogPrimitive.Close ref={closeBtnRef} className="sr-only" tabIndex={-1}>
          {t.common.close}
        </DialogPrimitive.Close>
        {side === 'bottom' && showHandle && (
          <div
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
            className="flex shrink-0 touch-none items-center justify-center py-3"
          >
            <div className="h-1 w-10 rounded-full bg-muted-foreground/35" />
          </div>
        )}
        {children}
      </DialogPrimitive.Content>
    </SheetPortal>
  )
})
SheetContent.displayName = DialogPrimitive.Content.displayName

const SheetTitle = DialogPrimitive.Title
const SheetDescription = DialogPrimitive.Description

export { Sheet, SheetTrigger, SheetClose, SheetContent, SheetTitle, SheetDescription }
