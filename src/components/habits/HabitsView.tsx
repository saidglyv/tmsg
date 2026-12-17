import { useMemo, useState } from 'react'
import {
  Award,
  Check,
  CheckCircle2,
  Flame,
  Menu,
  Minus,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { HabitsSkeleton } from '@/components/ui/skeleton'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { HabitDialog } from '@/components/habits/HabitDialog'
import { useTranslation } from '@/i18n/useTranslation'
import { HABIT_ICONS } from '@/lib/constants'
import { formatDateByPattern, formatHumanDate, getTodayISO } from '@/lib/date-utils'
import {
  getBestStreak,
  getCompletionRatio,
  getCurrentStreak,
  getLastNDaysISO,
  isHabitCompletedOnDate,
} from '@/lib/habit-utils'
import { cn } from '@/lib/utils'
import { useHabitsStore } from '@/stores/useHabitsStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type { Habit } from '@/types'

export function HabitsView() {
  const { t, language } = useTranslation()
  const habits = useHabitsStore((s) => s.habits)
  const incrementHabitLog = useHabitsStore((s) => s.incrementHabitLog)
  const decrementHabitLog = useHabitsStore((s) => s.decrementHabitLog)
  const toggleHabitDate = useHabitsStore((s) => s.toggleHabitDate)
  const deleteHabit = useHabitsStore((s) => s.deleteHabit)
  const hasHydrated = useHabitsStore((s) => s.hasHydrated)
  const setSidebarOpen = useTaskStore((s) => s.setSidebarOpen)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null)

  const todayISO = getTodayISO()
  const last30Days = useMemo(() => getLastNDaysISO(30, todayISO), [todayISO])

  const sortedHabits = useMemo(
    () => [...habits].sort((a, b) => a.order - b.order),
    [habits]
  )

  const summary = useMemo(() => {
    let completedToday = 0
    let topStreak = 0
    let totalChecks30 = 0

    for (const habit of sortedHabits) {
      if (isHabitCompletedOnDate(habit, todayISO)) {
        completedToday += 1
      }
      const streak = getCurrentStreak(habit, todayISO)
      if (streak > topStreak) topStreak = streak

      for (const dateISO of last30Days) {
        if (isHabitCompletedOnDate(habit, dateISO)) {
          totalChecks30 += 1
        }
      }
    }

    const totalPossible = sortedHabits.length * 30
    const rate30 =
      totalPossible > 0 ? Math.round((totalChecks30 / totalPossible) * 100) : 0

    return { completedToday, topStreak, rate30 }
  }, [sortedHabits, todayISO, last30Days])

  const openCreate = () => {
    setEditingHabit(null)
    setDialogOpen(true)
  }

  const openEdit = (habit: Habit) => {
    setEditingHabit(habit)
    setDialogOpen(true)
  }

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col bg-background">
      <header className="flex h-[52px] shrink-0 items-center justify-between border-b border-border/80 px-4 sm:px-5">
        <div className="flex items-center gap-2.5">
          <Button
            variant="ghost"
            size="icon-sm"
            className="md:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label="Menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <Flame className="h-4.5 w-4.5 text-amber-500" />
          <h1 className="text-[15px] font-semibold tracking-tight text-foreground sm:text-base">
            {t.habits.title}
          </h1>
          <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
            {summary.completedToday}/{sortedHabits.length}
          </span>
        </div>

        <Button size="sm" onClick={openCreate} className="gap-1.5 text-xs">
          <Plus className="h-3.5 w-3.5" />
          {t.habits.newHabit}
        </Button>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto max-w-4xl space-y-5">
          {/* Summary Cards */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-border bg-card p-3.5 shadow-xs sm:p-4">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                <span>{t.habits.todayCard}</span>
              </div>
              <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground sm:text-2xl">
                {summary.completedToday} / {sortedHabits.length}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-3.5 shadow-xs sm:p-4">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Flame className="h-3.5 w-3.5 text-amber-400" />
                <span>{t.habits.bestStreakCard}</span>
              </div>
              <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground sm:text-2xl">
                {summary.topStreak} {t.common.daysShort}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-3.5 shadow-xs sm:p-4">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Award className="h-3.5 w-3.5 text-primary" />
                <span>{t.habits.rate30Card}</span>
              </div>
              <p className="mt-1.5 text-xl font-bold tabular-nums text-foreground sm:text-2xl">
                {summary.rate30}%
              </p>
            </div>
          </div>

          {!hasHydrated ? (
            <HabitsSkeleton />
          ) : sortedHabits.length === 0 ? (
            <div className="rounded-2xl border border-border/80 bg-card/50">
              <EmptyState
                variant="habits"
                title={t.habits.emptyTitle}
                description={t.habits.emptyHint}
                actions={
                  <Button size="sm" onClick={openCreate} className="h-8 gap-1.5 text-xs">
                    <Plus className="h-3.5 w-3.5" />
                    {t.habits.createFirstBtn}
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="space-y-3">
              {sortedHabits.map((habit) => {
                const IconComp = HABIT_ICONS[habit.icon]
                const todayCount = habit.logs[todayISO] ?? 0
                const doneToday = todayCount >= habit.daily_goal
                const streak = getCurrentStreak(habit, todayISO)
                const bestStreak = getBestStreak(habit)
                const todayPct = Math.min(
                  100,
                  Math.round((todayCount / Math.max(1, habit.daily_goal)) * 100)
                )
                const doneIn30 = last30Days.filter((d) =>
                  isHabitCompletedOnDate(habit, d)
                ).length

                return (
                  <div
                    key={habit.id}
                    className="rounded-2xl border border-border bg-card p-4 shadow-xs transition-colors hover:border-border/90"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                          style={{
                            backgroundColor: `color-mix(in srgb, ${habit.color} 18%, transparent)`,
                            color: habit.color,
                          }}
                        >
                          <IconComp className="h-5 w-5" />
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-sm font-semibold text-foreground">
                              {habit.name}
                            </h3>
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/12 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-amber-400">
                              <Flame className="h-3 w-3" />
                              {streak} {t.common.daysShort}
                            </span>
                          </div>

                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[11.5px] text-muted-foreground">
                            <span className="tabular-nums">
                              {t.habits.goalPrefix}: {todayCount} / {habit.daily_goal}{' '}
                              {habit.unit}
                            </span>
                            <span>·</span>
                            <span>
                              {t.habits.recordPrefix}: {bestStreak} {t.common.daysShort}
                            </span>
                            <span className="hidden sm:inline">·</span>
                            <span className="hidden sm:inline">
                              {doneIn30}/30 {t.common.daysShort}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {habit.daily_goal > 1 && todayCount > 0 && (
                          <button
                            type="button"
                            onClick={() => decrementHabitLog(habit.id, todayISO)}
                            aria-label="Decrement"
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => incrementHabitLog(habit.id, todayISO)}
                          aria-label={habit.name}
                          style={
                            doneToday
                              ? {
                                  backgroundColor: habit.color,
                                  borderColor: habit.color,
                                }
                              : undefined
                          }
                          className={cn(
                            'inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-all active:scale-95',
                            doneToday
                              ? 'text-white shadow-sm'
                              : 'border-border bg-background/60 text-foreground hover:border-primary/50 hover:bg-accent'
                          )}
                        >
                          {doneToday ? (
                            <>
                              <Check className="h-4 w-4 stroke-[2.75]" />
                              <span className="hidden sm:inline">{t.habits.doneBtn}</span>
                            </>
                          ) : habit.daily_goal === 1 ? (
                            <>
                              <Check className="h-4 w-4 opacity-50" />
                              <span className="hidden sm:inline">{t.habits.completeBtn}</span>
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" />
                              <span className="tabular-nums">
                                +1 ({todayCount}/{habit.daily_goal})
                              </span>
                            </>
                          )}
                        </button>

                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={habit.name}
                            >
                              <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openEdit(habit)}>
                              <Pencil className="h-3.5 w-3.5" />
                              {t.common.edit}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => deleteHabit(habit.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              {t.common.delete}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>

                    {habit.daily_goal > 1 && (
                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${todayPct}%`,
                            backgroundColor: habit.color,
                          }}
                        />
                      </div>
                    )}

                    <div className="mt-3.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                        <span>{t.habits.activity30Days}</span>
                        <span>{t.habits.thirtyDaysAgo}</span>
                      </div>

                      <div className="grid grid-cols-15 gap-1 sm:grid-cols-30">
                        {last30Days.map((dateISO) => {
                          const ratio = getCompletionRatio(habit, dateISO)
                          const count = habit.logs[dateISO] ?? 0
                          const isCurrent = dateISO === todayISO

                          let bgStyle: React.CSSProperties | undefined
                          if (ratio >= 1) {
                            bgStyle = { backgroundColor: habit.color }
                          } else if (ratio > 0) {
                            bgStyle = {
                              backgroundColor: `color-mix(in srgb, ${habit.color} ${Math.max(
                                28,
                                Math.round(ratio * 75)
                              )}%, var(--muted))`,
                            }
                          }

                          return (
                            <button
                              key={dateISO}
                              type="button"
                              onClick={() => toggleHabitDate(habit.id, dateISO)}
                              title={`${formatHumanDate(dateISO, language)} (${formatDateByPattern(dateISO)}): ${count}/${habit.daily_goal} ${habit.unit}`}
                              aria-label={`${habit.name} ${dateISO}`}
                              style={bgStyle}
                              className={cn(
                                'aspect-square w-full rounded-[4px] transition-transform hover:scale-110',
                                ratio === 0 && 'bg-muted/80 hover:bg-muted',
                                isCurrent && 'ring-1 ring-foreground/60 ring-offset-1 ring-offset-card'
                              )}
                            />
                          )
                        })}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      <HabitDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        habit={editingHabit}
      />
    </section>
  )
}
