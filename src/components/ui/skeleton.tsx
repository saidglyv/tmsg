import { useTranslation } from '@/i18n/useTranslation'
import { cn } from '@/lib/utils'

interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string
}

export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn('tmsg-shimmer rounded-md bg-muted/75', className)}
      {...props}
    />
  )
}

export function TaskListSkeleton({ rows = 5 }: { rows?: number }) {
  const { t } = useTranslation()
  return (
    <div className="space-y-2 py-1" role="status" aria-label={t.common.loadingTasks}>
      {Array.from({ length: rows }, (_, idx) => (
        <div
          key={idx}
          className="flex items-start gap-3 rounded-xl border border-border/60 bg-card/50 px-3.5 py-3"
        >
          <Skeleton className="mt-0.5 h-[18px] w-[18px] shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center justify-between gap-4">
              <Skeleton
                className={cn(
                  'h-3.5',
                  idx % 3 === 0 ? 'w-3/5' : idx % 3 === 1 ? 'w-2/5' : 'w-1/2'
                )}
              />
              <Skeleton className="h-4 w-8 rounded" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-3 w-16 rounded" />
              <Skeleton className="h-3 w-12 rounded" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function KanbanSkeleton() {
  const { t } = useTranslation()
  return (
    <div className="flex h-full gap-3 overflow-hidden pb-2" role="status" aria-label={t.common.loadingBoard}>
      {Array.from({ length: 3 }, (_, col) => (
        <div
          key={col}
          className="flex min-w-[260px] flex-1 flex-col rounded-xl border border-border/70 bg-muted/25 p-2.5"
        >
          <div className="mb-3 flex items-center justify-between px-1.5 py-1">
            <div className="flex items-center gap-2">
              <Skeleton className="h-3.5 w-3.5 rounded-full" />
              <Skeleton className="h-3.5 w-20" />
            </div>
            <Skeleton className="h-4 w-6 rounded-full" />
          </div>
          <div className="space-y-2">
            {Array.from({ length: col === 0 ? 3 : 2 }, (__, card) => (
              <div
                key={card}
                className="space-y-2.5 rounded-xl border border-border/70 bg-card p-3"
              >
                <Skeleton className="h-3.5 w-4/5" />
                <div className="flex items-center gap-2">
                  <Skeleton className="h-3 w-14" />
                  <Skeleton className="h-3 w-10" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export function HabitsSkeleton() {
  const { t } = useTranslation()
  return (
    <div className="space-y-3" role="status" aria-label={t.common.loadingHabits}>
      {Array.from({ length: 3 }, (_, idx) => (
        <div
          key={idx}
          className="space-y-3.5 rounded-xl border border-border/80 bg-card p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-xl" />
              <div className="space-y-1.5">
                <Skeleton className="h-3.5 w-36" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
            <Skeleton className="h-8 w-20 rounded-lg" />
          </div>
          <Skeleton className="h-3.5 w-full rounded" />
        </div>
      ))}
    </div>
  )
}
