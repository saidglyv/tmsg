import { useMobile } from '@/stores/mobile'
import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { Pause, Play, Timer, Volume2 } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { getPomodoroModeLabels } from '@/lib/constants'
import { formatTimerClock } from '@/lib/date-utils'
import { cn } from '@/lib/utils'
import { useFocusStore } from '@/stores/useFocusStore'

interface MiniTimerIndicatorProps {
  compact?: boolean
  className?: string
  onOpenPomodoro?: () => void
}

export function MiniTimerIndicator({
  compact = false,
  className,
  onOpenPomodoro,
}: MiniTimerIndicatorProps) {
  const { t } = useTranslation()
  const mode = useFocusStore((s) => s.mode)
  const durations = useFocusStore((s) => s.durations)
  const remainingSeconds = useFocusStore((s) => s.remainingSeconds)
  const strict = useMobile().strict
  const isRunning = useFocusStore((s) => s.isRunning)
  const linkedTaskId = useFocusStore((s) => s.linkedTaskId)
  const noisePlaying = useFocusStore((s) => s.noisePlaying)
  const toggleTimer = useFocusStore((s) => s.toggleTimer)

  const tasks = useTaskStore((s) => s.tasks)
  const setActiveSection = useUiStore((s) => s.setActiveSection)

  const fullDurationSec = durations[mode] * 60
  const isModified = remainingSeconds !== fullDurationSec
  const isActive = isRunning || isModified || noisePlaying

  if (!isActive) return null

  const linkedTask = linkedTaskId ? (tasks.find((item) => item.id === linkedTaskId) ?? null) : null
  const modeLabels = getPomodoroModeLabels(mode, t)
  const progress =
    fullDurationSec > 0
      ? Math.max(0, Math.min(100, ((fullDurationSec - remainingSeconds) / fullDurationSec) * 100))
      : 0

  const handleOpen = () => {
    setActiveSection('pomodoro')
    onOpenPomodoro?.()
  }

  if (compact) {
    return (
      <div
        className={cn(
          'flex items-center justify-between gap-2 border-b border-border bg-card/95 px-3 py-1.5 backdrop-blur-md',
          className
        )}
      >
        <button
          type="button"
          onClick={handleOpen}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span
            className={cn(
              'h-2 w-2 shrink-0 rounded-full',
              isRunning ? 'animate-pulse bg-primary' : 'bg-muted-foreground'
            )}
          />
          <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
            {formatTimerClock(remainingSeconds)}
          </span>
          <span className="truncate text-[11px] text-muted-foreground">
            {linkedTask ? linkedTask.title : modeLabels.shortLabel}
          </span>
          {noisePlaying && <Volume2 className="h-3 w-3 shrink-0 text-primary" />}
        </button>

        <button
          type="button"
          disabled={strict && isRunning}
          onClick={toggleTimer}
          aria-label={isRunning ? t.pomodoro.pause : t.pomodoro.start}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary hover:bg-primary/25"
        >
          {isRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
        </button>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border border-primary/30 bg-primary/8 transition-colors',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 px-2.5 py-2">
        <button
          type="button"
          onClick={handleOpen}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <Timer className="h-3.5 w-3.5" />
            {isRunning && (
              <span className="absolute -right-0.5 -top-0.5 h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                {formatTimerClock(remainingSeconds)}
              </span>
              <span className="text-[10px] text-muted-foreground">{modeLabels.shortLabel}</span>
              {noisePlaying && <Volume2 className="h-3 w-3 text-primary" />}
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {linkedTask ? linkedTask.title : t.pomodoro.goToFocus}
            </p>
          </div>
        </button>

        <button
          type="button"
          disabled={strict && isRunning}
          onClick={toggleTimer}
          aria-label={isRunning ? t.pomodoro.pause : t.pomodoro.start}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs transition-colors hover:bg-primary/90"
        >
          {isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>
      </div>

      <div className="h-0.5 w-full bg-primary/15">
        <div
          className="h-full bg-primary transition-all duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  )
}
