import { useUiStore } from '@/stores/useUiStore'
import { AnimatePresence, motion } from 'framer-motion'
import { RotateCcw, X } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { useShouldReduceMotion } from '@/lib/use-reduced-motion'
import { cn } from '@/lib/utils'
import { useUndoStore } from '@/stores/useUndoStore'

export function UndoToast() {
  const { t } = useTranslation()
  const current = useUndoStore((s) => s.current)
  const triggerUndo = useUndoStore((s) => s.triggerUndo)
  const dismissUndo = useUndoStore((s) => s.dismissUndo)
  const hasBulkSelection = useUiStore((s) => s.selectedTaskIds.length > 0)
  const reduceMotion = useShouldReduceMotion()

  const label = current
    ? t.undo[current.messageKey].replace('{count}', String(current.count ?? 1))
    : ''

  return (
    <AnimatePresence>
      {current && (
        <motion.div
          key={current.id}
          role="status"
          aria-live="polite"
          initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
          transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
          className={cn(
            'undo-toast fixed left-1/2 z-[60] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-center justify-between gap-3 overflow-hidden rounded-xl border border-border bg-popover px-3.5 py-2.5 text-xs text-popover-foreground shadow-xl',
            hasBulkSelection ? 'bottom-[138px] md:bottom-20' : 'bottom-[76px] md:bottom-5'
          )}
        >
          <span className="truncate font-medium text-foreground">{label}</span>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => triggerUndo()}
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <RotateCcw className="h-3 w-3" />
              {t.undo.actionUndo}
            </button>
            <button
              type="button"
              onClick={dismissUndo}
              aria-label={t.common.close}
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
