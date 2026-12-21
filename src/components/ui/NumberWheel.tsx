import { memo, useLayoutEffect, useRef } from 'react'
import { triggerHaptic } from '@/lib/haptics'
import { rowHeight, wheelValue } from '@/lib/wheel'
import { useShouldReduceMotion } from '@/lib/use-reduced-motion'

interface Props {
  initial: number
  min: number
  max: number
  label: string
  digits?: number
  onTick: (value: number) => void
}

// The compositor owns inertia and snap. Only the previous and current marks change on a tick.
// Callers collect the draft in refs so neither the rows nor the form render while scrolling.
export const NumberWheel = memo(function NumberWheel({
  initial,
  min,
  max,
  label,
  digits = 1,
  onTick,
}: Props) {
  const list = useRef<HTMLDivElement>(null)
  const current = useRef(initial)
  const reduce = useShouldReduceMotion()
  useLayoutEffect(() => {
    const el = list.current!
    const old = el.querySelector('[data-center]')
    old?.removeAttribute('data-center')
    el.children[initial - min]?.setAttribute('data-center', '')
    el.setAttribute('aria-valuenow', String(initial))
    current.current = initial
    el.scrollTop = (initial - min) * rowHeight
    const select = () => {
      const next = wheelValue(el.scrollTop, min, max)
      if (current.current === next) return
      el.children[current.current - min]?.removeAttribute('data-center')
      el.children[next - min]?.setAttribute('data-center', '')
      el.setAttribute('aria-valuenow', String(next))
      current.current = next
      onTick(next)
      triggerHaptic(5)
    }
    el.addEventListener('scroll', select, { passive: true })
    return () => el.removeEventListener('scroll', select)
  }, [initial, min, max, onTick])
  function move(value: number) {
    const top = (Math.min(max, Math.max(min, value)) - min) * rowHeight
    list.current?.scrollTo({ top, behavior: reduce ? 'instant' : 'smooth' })
  }
  return (
    <div className="wheel-track">
      <div
        role="spinbutton"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={initial}
        className="number-wheel"
        style={{ '--step': rowHeight + 'px' } as React.CSSProperties}
        ref={list}
        onKeyDown={(e) => {
          const keys: Record<string, number> = {
            ArrowUp: current.current + 1,
            ArrowDown: current.current - 1,
            Home: min,
            End: max,
          }
          if (Object.hasOwn(keys, e.key)) {
            e.preventDefault()
            move(keys[e.key])
          }
        }}
      >
        {Array.from({ length: max - min + 1 }, (_, i) => (
          <div
            aria-hidden="true"
            key={i + min}
            data-center={i + min === initial ? '' : undefined}
            onClick={() => move(i + min)}
          >
            {String(i + min).padStart(digits, '0')}
          </div>
        ))}
      </div>
    </div>
  )
})
