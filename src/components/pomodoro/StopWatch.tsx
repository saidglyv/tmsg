import { Pause, Play, RotateCcw, Check } from 'lucide-react'
import { useState, useEffect } from 'react'
import { useFocusStore } from '@/stores/useFocusStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { useMobile } from '@/stores/mobile'
import { useTranslation } from '@/i18n/useTranslation'
import { createId } from '@/lib/utils'
import { getTodayISO } from '@/lib/date-utils'

export function StopWatch() {
  const { t } = useTranslation()
  const strict = useMobile().strict
  const start = useFocusStore((s) => s.watchStart)
  const elapsed = useFocusStore((s) => s.watchElapsed)
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    if (!start) return
    const timer = setInterval(() => tick(Date.now()), 300)
    return () => clearInterval(timer)
  }, [start])
  const ms = elapsed + (start ? Math.max(0, now - start) : 0)
  const clock = [3600000, 60000, 1000]
    .map((x, i) => String(Math.floor(ms / x) % (i ? 60 : 1000)).padStart(2, '0'))
    .join(':')
  const stop = () => {
    const state = useFocusStore.getState()
    const task = useTaskStore.getState().tasks.find((t) => t.id === state.linkedTaskId)
    const end = new Date(),
      minutes = Math.max(1, Math.round(ms / 60000))
    const session = {
      id: createId(),
      task_id: task?.id ?? null,
      task_title: task?.title ?? null,
      mode: 'focus' as const,
      duration_min: minutes,
      started_at: new Date(+end - ms).toISOString(),
      completed_at: end.toISOString(),
      date: getTodayISO(end),
    }
    state.importFocusSessions([session], 'merge')
    if (task) useTaskStore.getState().addFocusMinutesToTask(task.id, minutes)
    useFocusStore.setState({ watchStart: null, watchElapsed: 0 })
  }
  return (
    <div className="py-5 text-center">
      <p className="my-6 text-4xl font-semibold tabular-nums">{clock}</p>
      <div className="watch-actions">
        <button
          disabled={!!start && strict}
          className="focus-start"
          onClick={() => {
            const time = Date.now()
            tick(time)
            useFocusStore.setState({
              watchStart: start ? null : time,
              watchElapsed: elapsed + (start ? Math.max(0, time - start) : 0),
            })
          }}
        >
          {start ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
          {start ? t.pomodoro.pause : t.pomodoro.start}
        </button>
        <button
          aria-label={t.common.save}
          title={t.common.save}
          disabled={ms < 1000}
          onClick={stop}
        >
          <Check size={21} />
        </button>
        <button
          aria-label={t.common.reset}
          title={t.common.reset}
          disabled={(!start && !elapsed) || (!!start && strict)}
          onClick={() => useFocusStore.setState({ watchStart: null, watchElapsed: 0 })}
        >
          <RotateCcw size={19} />
        </button>
      </div>
    </div>
  )
}
