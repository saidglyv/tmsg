import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Expand, Timer } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { useTranslation } from '@/i18n/useTranslation'
import { useFocusStore } from '@/stores/useFocusStore'
import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { useSyncStore } from '@/stores/useSyncStore'
import { configure, mobile, useMobile } from '@/stores/mobile'
import { formatTimerClock } from '@/lib/date-utils'
import { getPomodoroModeLabels } from '@/lib/constants'
import { createId } from '@/lib/utils'
import { useDeviceAppearance } from '@/lib/android'
import { Switches } from '@/components/settings/MobileSettings'

function deviceId() {
  const key = 'tmsg-local-focus-id'
  const id = localStorage.getItem(key) ?? createId()
  localStorage.setItem(key, id)
  return id
}

// Broadcast a deadline on transitions only. The source device owns the session log.
export function useFocusSharing(ready: boolean) {
  const enabled = useMobile().shareTimer
  const owner = useSyncStore((s) => s.user?.id)
  const end = useFocusStore((s) => s.endTimeMs)
  const mode = useFocusStore((s) => s.mode)
  const task = useFocusStore((s) => s.linkedTaskId)
  const hydrated = useFocusStore((s) => s.hasHydrated)
  useEffect(() => {
    if (!owner || !ready || !hydrated) return
    const source = deviceId(),
      snapshot = mobile().liveTimer
    if (enabled && end && end > Date.now()) {
      if (snapshot?.finish !== end || snapshot.task !== task || snapshot.mode !== mode)
        configure({ liveTimer: { source, finish: end, task, mode } })
    } else if (snapshot?.source === source) configure({ liveTimer: undefined })
  }, [enabled, owner, end, task, mode, ready, hydrated])
}
export function FloatingTimer() {
  const { t } = useTranslation()
  const left = useFocusStore((s) => s.remainingSeconds)
  const [size, resize] = useState(() => [innerWidth, innerHeight])
  useEffect(() => {
    const update = () => resize([innerWidth, innerHeight])
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return (
    <motion.button
      key={size.join()}
      drag
      dragMomentum={false}
      dragConstraints={{
        left: Math.min(0, 136 - size[0]),
        right: 0,
        top: 0,
        bottom: Math.max(0, size[1] - 250),
      }}
      onTap={() => useUiStore.getState().setActiveSection('pomodoro')}
      aria-label={t.pomodoro.goToFocus}
      className="fixed right-4 top-24 z-30 flex touch-none items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-semibold tabular-nums text-primary-foreground shadow-lg"
    >
      <Timer size={17} />
      {formatTimerClock(left)}
    </motion.button>
  )
}

export function TimerTools({
  watch,
  compact,
  optionsOnly,
}: {
  watch: boolean
  compact?: boolean
  optionsOnly?: boolean
}) {
  const { t, m } = useTranslation()
  const p = useMobile()
  const sensor = useDeviceAppearance((s) => s.canFlip)
  const user = useSyncStore((s) => s.user)
  const left = useFocusStore((s) => s.remainingSeconds)
  const mode = useFocusStore((s) => s.mode)
  const running = useFocusStore((s) => s.isRunning)
  const start = useFocusStore((s) => s.watchStart)
  const elapsed = useFocusStore((s) => s.watchElapsed)
  const linked = useFocusStore((s) => s.linkedTaskId)
  const tasks = useTaskStore((s) => s.tasks)
  const [full, expand] = useState(false)
  const [now, setNow] = useState(Date.now)
  const [source] = useState(deviceId)
  const incoming =
    user && p.shareTimer && p.liveTimer && p.liveTimer.source !== source ? p.liveTimer : null
  const canFlip = !optionsOnly && !!sensor && p.flip && !running && !start
  useEffect(() => {
    if (!full && !incoming) return
    const tick = window.setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(tick)
  }, [full, incoming])
  useEffect(() => {
    if (!canFlip) return
    const handle = () => {
      const state = useFocusStore.getState()
      if (state.isRunning || state.watchStart || document.hidden) return
      if (watch) useFocusStore.setState({ watchStart: Date.now() })
      else state.startTimer()
    }
    window.addEventListener('tmsg-flip', handle)
    window.TmsgNative?.postMessage('{"op":"flip","enabled":true}')
    return () => {
      window.removeEventListener('tmsg-flip', handle)
      window.TmsgNative?.postMessage('{"op":"flip","enabled":false}')
    }
  }, [canFlip, watch])
  const label = watch ? m('stopwatch') : getPomodoroModeLabels(mode, t).label
  return (
    <>
      {!optionsOnly && (
        <button
          aria-label={m('page')}
          className="pill"
          onClick={() => {
            setNow(Date.now())
            expand(true)
          }}
        >
          <Expand size={16} />
        </button>
      )}
      {!compact && (
        <details className="mt-1 timer-options">
          <summary>{t.nav.settings}</summary>
          {!optionsOnly && <Switches items={[['floating', m('floating')]]} />}
          {sensor && <Switches items={[['flip', m('flip')]]} />}
          {user && <Switches items={[['shareTimer', m('live')]]} />}
          <label className="pref-row">
            {m('restAfter')}
            <select value={p.restAfter} onChange={(e) => configure({ restAfter: +e.target.value })}>
              {[0, 30, 60, 90, 120, 180, 240, 360, 480].map((n) => (
                <option key={n} value={n}>
                  {n ? n + ' ' + t.common.minutesShort : t.common.none}
                </option>
              ))}
            </select>
          </label>
        </details>
      )}
      {!compact && incoming && incoming.finish > now && (
        <p className="mt-2 text-xs">
          {getPomodoroModeLabels(incoming.mode, t).label} ·{' '}
          {tasks.find((x) => x.id === incoming.task)?.title} ·{' '}
          {formatTimerClock(Math.ceil((incoming.finish - now) / 1000))}
        </p>
      )}
      <Dialog open={full} onOpenChange={expand}>
        <DialogContent className="!h-dvh !max-h-dvh !w-screen !max-w-none !rounded-none !border-0 !bg-background">
          <div className="flex flex-col items-center justify-center gap-6 text-center">
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>
              {tasks.find((x) => x.id === linked)?.title ?? t.pomodoro.freeFocus}
            </DialogDescription>
            <div
              className="font-semibold tracking-tight text-primary tabular-nums"
              style={{ fontSize: 'min(17vw,26vh)' }}
            >
              {formatTimerClock(
                watch ? Math.floor((elapsed + (start ? Math.max(0, now - start) : 0)) / 1000) : left
              )}
            </div>
            <button
              className="pill"
              disabled={p.strict && !!(watch ? start : running)}
              onClick={() => {
                if (!watch) useFocusStore.getState().toggleTimer()
                else
                  useFocusStore.setState({
                    watchStart: start ? null : Date.now(),
                    watchElapsed: elapsed + (start ? Date.now() - start : 0),
                  })
              }}
            >
              {(watch ? start : running) ? t.pomodoro.pause : t.pomodoro.start}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
