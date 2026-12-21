import { useRef, useState } from 'react'
import {
  Bell, Check, Clock3, Cloud, Flame, MousePointer2, Repeat2, Star, Timer, Zap, type LucideIcon,
} from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { cn } from '@/lib/utils'

const slides = ['tasks', 'matrix', 'focus', 'sync'] as const
type Slide = typeof slides[number]

function Badge({ x, y, icon: Icon }: { x: number; y: number; icon: LucideIcon }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(9)`}>
      <rect width="70" height="70" rx="22" y="5" fill="#172556" opacity=".25" />
      <rect width="70" height="70" rx="22" fill="var(--primary)" stroke="white" strokeOpacity=".32" />
      <Icon x="15" y="15" size={40} color="var(--primary-foreground)" strokeWidth={2.25} />
    </g>
  )
}

function Illustration({ slide }: { slide: Slide }) {
  return (
    <svg viewBox="0 0 340 320" className="size-full" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="paper" x2=".4" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor="#e3ebff" />
        </linearGradient>
        <radialGradient id="halo">
          <stop stopColor="var(--primary)" stopOpacity=".34" />
          <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="170" cy="160" r="160" fill="url(#halo)" />
      <g stroke="var(--primary)">
        <circle cx="170" cy="160" r="128" opacity=".18" />
        <circle cx="170" cy="160" r="149" opacity=".3" strokeDasharray="2 7" strokeLinecap="round" />
      </g>
      <circle cx="41" cy="85" r="5" fill="var(--primary)" />
      <circle cx="259" cy="279" r="4" fill="#8b9fff" />
      <path d="M273 25q0 14 14 14-14 0-14 14 0-14-14-14 14 0 14-14" fill="#fbbf56" />
      <path d="M53 220q0 10 10 10-10 0-10 10 0-10-10-10 10 0 10-10" fill="#64daca" />

      {slide === 'tasks' && (
        <>
          <g transform="rotate(-10 170 160)">
            <rect x="75" y="61" width="190" height="220" rx="27" fill="#889ee2" />
            <rect x="75" y="53" width="190" height="220" rx="27" fill="url(#paper)" stroke="white" />
            <rect x="98" y="76" width="84" height="11" rx="5.5" fill="#263768" />
            <rect x="98" y="95" width="49" height="5" rx="2.5" fill="#a9b8e1" />
            {[120, 166, 212].map((y, i) => (
              <g key={y} transform={`translate(90 ${y})`}>
                <rect width="160" height="36" rx="10" fill="white" />
                <rect x="11" y="9" width="18" height="18" rx="6" fill={i === 2 ? 'none' : 'var(--primary)'} stroke={i === 2 ? '#b2c2e1' : 'none'} strokeWidth="2" />
                {i !== 2 && <Check x="13" y="11" size={14} color="var(--primary-foreground)" strokeWidth={3} />}
                <rect x="40" y="15" width={i === 1 ? 66 : 88} height="6" rx="3" fill="#99abd2" />
              </g>
            ))}
          </g>
          <Badge icon={Repeat2} x={231} y={188} />
          <circle cx="76" cy="98" r="26" fill="#ffd885" />
          <Bell x="63" y="85" size={26} color="#66431b" />
        </>
      )}
      {slide === 'matrix' && (
        <>
          <g transform="rotate(-7 170 160)">
            {[
              { Icon: Zap, color: '#ffadad' }, { Icon: Star, color: '#ffda9b' },
              { Icon: Clock3, color: '#98ddcf' }, { Icon: Check, color: '#b3c5ff' },
            ].map(({ Icon, color }, i) => (
              <g key={color} transform={`translate(${65 + (i % 2) * 110} ${55 + Math.floor(i / 2) * 110})`}>
                <rect width="100" height="100" rx="22" fill={color} y="5" />
                <rect width="100" height="100" rx="22" fill="url(#paper)" />
                <circle cx="30" cy="30" r="17" fill={color} />
                <Icon x="20" y="20" size={20} color="#29365d" />
                <path d="M17 63H80M17 78H58" stroke="#a4b4d8" strokeWidth="6" strokeLinecap="round" />
              </g>
            ))}
          </g>
          <Badge icon={MousePointer2} x={148} y={131} />
        </>
      )}
      {slide === 'focus' && (
        <>
          <g transform="rotate(-8 170 160)">
            <rect x="62" y="83" width="216" height="168" rx="24" fill="#8fa6e8" />
            <rect x="62" y="76" width="216" height="168" rx="24" fill="url(#paper)" />
            <path d="M62 100q0-24 24-24h168q24 0 24 24v18H62Z" fill="var(--primary)" />
            <path d="M107 66v25M233 66v25" stroke="#b5cbff" strokeWidth="11" strokeLinecap="round" />
            {Array.from({ length: 21 }, (_, i) => (
              <circle key={i} cx={89 + (i % 7) * 27} cy={145 + Math.floor(i / 7) * 34} r={i === 9 ? 12 : 6} fill={i === 9 ? 'var(--primary)' : '#b2c2e1'} />
            ))}
          </g>
          <Badge icon={Timer} x={223} y={182} />
          <circle cx="82" cy="213" r="26" fill="#ffd18b" />
          <Flame x="67" y="198" size={30} color="#ab5026" />
        </>
      )}
      {slide === 'sync' && (
        <>
          <rect x="43" y="84" width="222" height="146" rx="18" fill="#849fe8" />
          <rect x="43" y="79" width="222" height="146" rx="18" fill="url(#paper)" />
          <path d="M154 225v21m-42 0h84" stroke="#aabae7" strokeWidth="11" strokeLinecap="round" />
          <Cloud x="111" y="105" size={86} color="var(--primary)" fill="var(--primary)" />
          <Check x="137" y="133" size={34} color="var(--primary-foreground)" strokeWidth={3} />
          <g transform="rotate(9 252 200)">
            <rect x="213" y="135" width="79" height="133" rx="15" fill="#354476" />
            <rect x="219" y="141" width="67" height="121" rx="11" fill="url(#paper)" />
            <Check x="233" y="180" size={39} color="var(--primary)" strokeWidth={3} />
          </g>
          <Badge icon={Repeat2} x={64} y={49} />
        </>
      )}
    </svg>
  )
}

export function WelcomeCarousel() {
  const { t } = useTranslation()
  const [index, setIndex] = useState(0)
  const start = useRef(0)
  const current = slides[index]
  const [title, description] = t.onboarding.slides[current]

  function move(delta: number) {
    setIndex((i) => (i + delta + slides.length) % slides.length)
  }

  return (
    <div
      className="flex flex-1 touch-pan-y flex-col items-center justify-center"
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') move(-1)
        if (event.key === 'ArrowRight') move(1)
      }}
    >
      <div
        className="flex w-full flex-col items-center"
        onPointerDown={(event) => {
          start.current = event.clientX
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerUp={(event) => {
          const delta = event.clientX - start.current
          if (Math.abs(delta) > 40) move(delta < 0 ? 1 : -1)
        }}
      >
        <div key={current} className="h-[clamp(8rem,calc(100dvh-25rem),22rem)] max-h-[42dvh] w-full animate-[tmsg-pop-in_260ms_ease-out]">
          <Illustration slide={current} />
        </div>
        <div aria-live="polite" className="mt-[clamp(1rem,4dvh,2.5rem)] min-h-[clamp(6rem,14dvh,7rem)] text-center text-balance">
          <h1 className="text-[clamp(1.25rem,5.7vw,1.625rem)] leading-tight font-bold tracking-tight">{title}</h1>
          <p className="mx-auto mt-2 max-w-[22rem] text-sm leading-normal text-muted-foreground min-[380px]:text-[.94rem]">{description}</p>
        </div>
      </div>
      <div className="flex items-center">
        {slides.map((slide, i) => (
          <button
            key={slide}
            type="button"
            aria-label={t.onboarding.slides[slide][0]}
            aria-pressed={i === index}
            className="grid h-11 w-8 place-items-center rounded-lg"
            onClick={() => setIndex(i)}
          >
            <span className={cn('h-2 rounded-full transition-all', index === i ? 'w-6 bg-primary' : 'w-2 bg-muted-foreground/40')} />
          </button>
        ))}
      </div>
    </div>
  )
}
