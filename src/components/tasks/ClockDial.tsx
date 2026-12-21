import { useCallback, useRef, useState, useImperativeHandle, type Ref } from 'react'
import { useTranslation } from '@/i18n/useTranslation'
import { isTwelveHourClock, minutesToTimeString, timeStringToMinutes } from '@/lib/date-utils'
import { clockMinutes } from '@/lib/wheel'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { NumberWheel } from '../ui/NumberWheel'

export function ClockDial({ value, ref }: { value: string; ref: Ref<() => string> }) {
  const { m } = useTranslation()
  const twelve = isTwelveHourClock(useSettingsStore((s) => s.cloud.timeFormat))
  const time = timeStringToMinutes(value) ?? 540
  const h = Math.floor(time / 60)
  const initial = twelve ? h % 12 || 12 : h
  const [period, changePeriod] = useState<0 | 1>(h >= 12 ? 1 : 0)
  const hour = useRef(initial)
  const minute = useRef(time % 60)
  const changeHour = useCallback((v: number) => {
    hour.current = v
  }, [])
  const changeMinute = useCallback((v: number) => {
    minute.current = v
  }, [])
  useImperativeHandle(
    ref,
    () => () =>
      minutesToTimeString(clockMinutes(hour.current, minute.current, twelve ? period : undefined)),
    [twelve, period]
  )
  return (
    <div className="time-wheels">
      <NumberWheel
        label={m('hoursWheel')}
        digits={2}
        min={twelve ? 1 : 0}
        max={twelve ? 12 : 23}
        initial={initial}
        onTick={changeHour}
      />
      <span>:</span>
      <NumberWheel
        label={m('minutesWheel')}
        digits={2}
        min={0}
        max={59}
        initial={time % 60}
        onTick={changeMinute}
      />
      {twelve && (
        <div className="grid">
          {([0, 1] as const).map((i) => (
            <button
              type="button"
              key={i}
              className="pill"
              aria-pressed={period === i}
              onClick={() => changePeriod(i)}
            >
              {i ? 'PM' : 'AM'}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
