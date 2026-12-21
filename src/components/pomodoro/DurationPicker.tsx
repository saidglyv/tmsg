import { useState, useEffect, useCallback, useRef } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { NumberWheel } from '../ui/NumberWheel'
import { Plus } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog'
import { useTranslation } from '@/i18n/useTranslation'
import { triggerHaptic } from '@/lib/haptics'

function Minutes({
  initial,
  max,
  commit,
  cancel,
}: {
  initial: number
  max: number
  commit: (n: number) => void
  cancel: () => void
}) {
  const { t } = useTranslation()
  const value = useRef(initial)
  const tick = useCallback((v: number) => {
    value.current = v
  }, [])
  return (
    <>
      <NumberWheel
        label={t.pomodoro.durationsBtn}
        min={1}
        max={max}
        initial={initial}
        onTick={tick}
      />
      <div className="flex justify-end gap-6 text-primary">
        <button onClick={cancel}>{t.common.cancel}</button>
        <button onClick={() => commit(value.current)}>OK</button>
      </div>
    </>
  )
}

export function DurationPicker({
  clock,
  initial,
  max,
  update,
}: {
  clock: string
  initial: number
  max: number
  update: (n: number) => void
}) {
  const { t, m } = useTranslation()
  const [popup, show] = useState<'presets' | 'wheel' | null>(null)
  const [notice, notify] = useState('')
  const pending = useRef<number | undefined>(undefined)
  const clear = () => window.clearTimeout(pending.current)
  useEffect(() => clear, [])
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => notify(''), 1600)
      return () => clearTimeout(timer)
    }
  }, [notice])
  const commit = (n: number) => {
    update(n)
    triggerHaptic()
    show(null)
    notify(n + ' ' + t.common.minutesShort)
  }
  return (
    <>
      <button
        className="clock-face"
        onPointerDown={(e) => {
          if (!e.isPrimary) return
          clear()
          pending.current = window.setTimeout(() => {
            triggerHaptic()
            show('wheel')
          }, 480)
        }}
        onPointerUp={clear}
        onPointerLeave={clear}
        onPointerCancel={clear}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => show((current) => current ?? 'presets')}
      >
        {clock}
      </button>
      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.2 }}
            role="status"
            className="minute-notice"
          >
            {notice}
          </motion.div>
        )}
      </AnimatePresence>
      <Dialog
        open={!!popup}
        onOpenChange={(v) => {
          if (!v) show(null)
        }}
      >
        <DialogContent
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            ;(e.currentTarget as HTMLElement).focus({ preventScroll: true })
          }}
          hideClose
          aria-describedby={undefined}
          className="time-popup"
        >
          <DialogTitle className={popup === 'wheel' ? 'text-center' : 'sr-only'}>
            {t.pomodoro.durationsBtn} · {t.common.minutesShort}
          </DialogTitle>
          {popup === 'presets' ? (
            <>
              <div className="preset-grid">
                {[15, 25, 40, 60]
                  .filter((n) => n <= max)
                  .map((n) => (
                    <button aria-pressed={initial === n} key={n} onClick={() => commit(n)}>
                      {n}:00
                    </button>
                  ))}
                <button aria-label={t.common.add} onClick={() => show('wheel')}>
                  <Plus />
                </button>
              </div>
              <p className="text-xs text-muted-foreground">{m('holdTime')}</p>
            </>
          ) : (
            <Minutes initial={initial} max={max} commit={commit} cancel={() => show(null)} />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
