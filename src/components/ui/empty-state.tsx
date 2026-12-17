import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type EmptyStateVariant =
  | 'tasks'
  | 'completed'
  | 'habits'
  | 'search'
  | 'detail'
  | 'focus'

interface EmptyStateProps {
  variant: EmptyStateVariant
  title: string
  description?: string
  actions?: ReactNode
  compact?: boolean
  className?: string
}

function EmptyIllustration({ variant }: { variant: EmptyStateVariant }) {
  switch (variant) {
    case 'tasks':
      return (
        <svg
          viewBox="0 0 96 72"
          fill="none"
          aria-hidden="true"
          className="h-16 w-22 text-muted-foreground"
        >
          <rect
            x="14"
            y="10"
            width="68"
            height="52"
            rx="8"
            className="fill-card stroke-border"
            strokeWidth="1.5"
          />
          <rect
            x="23"
            y="21"
            width="10"
            height="10"
            rx="3"
            style={{ stroke: 'var(--primary)' }}
            strokeWidth="1.5"
          />
          <path
            d="M25.5 26L27.5 28L31 24"
            style={{ stroke: 'var(--primary)' }}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="39"
            y1="26"
            x2="69"
            y2="26"
            className="stroke-muted-foreground/45"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <rect
            x="23"
            y="39"
            width="10"
            height="10"
            rx="3"
            className="stroke-border"
            strokeWidth="1.5"
          />
          <line
            x1="39"
            y1="44"
            x2="60"
            y2="44"
            className="stroke-muted-foreground/30"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      )

    case 'completed':
      return (
        <svg
          viewBox="0 0 96 72"
          fill="none"
          aria-hidden="true"
          className="h-16 w-22 text-muted-foreground"
        >
          <rect
            x="18"
            y="12"
            width="60"
            height="48"
            rx="8"
            className="fill-card stroke-border"
            strokeWidth="1.5"
          />
          <circle
            cx="48"
            cy="36"
            r="13"
            style={{ stroke: 'var(--primary)' }}
            strokeOpacity="0.55"
            strokeWidth="1.5"
          />
          <path
            d="M42.5 36.2L46.3 40L54 32.2"
            style={{ stroke: 'var(--primary)' }}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )

    case 'habits':
      return (
        <svg
          viewBox="0 0 96 72"
          fill="none"
          aria-hidden="true"
          className="h-16 w-22 text-muted-foreground"
        >
          <rect
            x="14"
            y="12"
            width="68"
            height="48"
            rx="8"
            className="fill-card stroke-border"
            strokeWidth="1.5"
          />
          {[0, 1, 2, 3, 4].map((col) =>
            [0, 1, 2].map((row) => {
              const highlighted = (col === 1 && row === 1) || (col === 2 && row <= 1) || (col === 3 && row === 0)
              return (
                <rect
                  key={`${col}-${row}`}
                  x={24 + col * 10}
                  y={21 + row * 10}
                  width="6.5"
                  height="6.5"
                  rx="1.75"
                  style={highlighted ? { fill: 'var(--primary)', opacity: 0.75 } : undefined}
                  className={cn(!highlighted && 'fill-muted')}
                />
              )
            })
          )}
        </svg>
      )

    case 'search':
      return (
        <svg
          viewBox="0 0 96 72"
          fill="none"
          aria-hidden="true"
          className="h-14 w-20 text-muted-foreground"
        >
          <rect
            x="16"
            y="14"
            width="64"
            height="44"
            rx="8"
            className="fill-card stroke-border"
            strokeWidth="1.5"
          />
          <circle
            cx="45"
            cy="34"
            r="9.5"
            style={{ stroke: 'var(--primary)' }}
            strokeWidth="1.6"
          />
          <line
            x1="52"
            y1="41"
            x2="59"
            y2="48"
            style={{ stroke: 'var(--primary)' }}
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      )

    case 'focus':
      return (
        <svg
          viewBox="0 0 96 72"
          fill="none"
          aria-hidden="true"
          className="h-14 w-20 text-muted-foreground"
        >
          <circle
            cx="48"
            cy="36"
            r="20"
            className="fill-card stroke-border"
            strokeWidth="1.5"
          />
          <path
            d="M48 22A14 14 0 0 1 62 36"
            style={{ stroke: 'var(--primary)' }}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="48"
            y1="28"
            x2="48"
            y2="36"
            className="stroke-foreground/70"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <line
            x1="48"
            y1="36"
            x2="54"
            y2="39"
            className="stroke-foreground/70"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      )

    case 'detail':
    default:
      return (
        <svg
          viewBox="0 0 96 72"
          fill="none"
          aria-hidden="true"
          className="h-15 w-20 text-muted-foreground"
        >
          <rect
            x="18"
            y="11"
            width="60"
            height="50"
            rx="8"
            className="fill-background/70 stroke-border"
            strokeWidth="1.5"
          />
          <line
            x1="28"
            y1="24"
            x2="54"
            y2="24"
            className="stroke-muted-foreground/45"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="28"
            y1="34"
            x2="68"
            y2="34"
            className="stroke-muted-foreground/25"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <line
            x1="28"
            y1="42"
            x2="62"
            y2="42"
            className="stroke-muted-foreground/25"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <rect
            x="28"
            y="49"
            width="16"
            height="4"
            rx="2"
            style={{ fill: 'var(--primary)', opacity: 0.55 }}
          />
        </svg>
      )
  }
}

export function EmptyState({
  variant,
  title,
  description,
  actions,
  compact = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center select-none',
        compact ? 'py-9 px-4' : 'py-14 px-6',
        className
      )}
    >
      <div className="mb-3">
        <EmptyIllustration variant={variant} />
      </div>
      <p className="text-[13.5px] font-medium tracking-tight text-foreground/90">
        {title}
      </p>
      {description && (
        <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
      {actions && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {actions}
        </div>
      )}
    </div>
  )
}
