import { useTodayISO } from '@/hooks/useTodayISO'
import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  Award,
  BarChart3,
  CheckCircle2,
  Flame,
  Menu,
  Timer,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslation } from '@/i18n/useTranslation'
import { PRIORITY_META, getPriorityLabel } from '@/lib/constants'
import {
  addDaysISO,
  formatDateByPattern,
  formatDuration,
  formatShortWeekdayAndDay,
  getStartOfWeekISO,
  parseISODate,
} from '@/lib/date-utils'
import { getBestStreak, isHabitCompletedOnDate } from '@/lib/habit-utils'
import { cn } from '@/lib/utils'
import { useFocusStore } from '@/stores/useFocusStore'
import { useHabitsStore } from '@/stores/useHabitsStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { Priority } from '@/types'

interface DayActivityStats {
  dateISO: string
  tasksCompleted: number
  focusMinutes: number
  habitsCompleted: number
  score: number
}

const HEATMAP_WEEKS = 24

export function AnalyticsView() {
  const { t, language, locale } = useTranslation()
  const tasks = useTaskStore((s) => s.tasks)
  const projects = useTaskStore((s) => s.projects)
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen)
  const focusSessions = useFocusStore((s) => s.focus_sessions)
  const habits = useHabitsStore((s) => s.habits)
  const weekStart = useSettingsStore((s) => s.cloud.weekStart)

  const todayISO = useTodayISO()
  const [hoveredDay, setHoveredDay] = useState<DayActivityStats | null>(null)
  const heatmapScrollRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = heatmapScrollRef.current
    if (el) {
      el.scrollLeft = el.scrollWidth
    }
  }, [])

  const analytics = useMemo(() => {
    const dayMap = new Map<string, DayActivityStats>()

    const ensureDay = (dateISO: string): DayActivityStats => {
      const existing = dayMap.get(dateISO)
      if (existing) return existing
      const fresh: DayActivityStats = {
        dateISO,
        tasksCompleted: 0,
        focusMinutes: 0,
        habitsCompleted: 0,
        score: 0,
      }
      dayMap.set(dateISO, fresh)
      return fresh
    }

    let totalCompletedTasks = 0
    const completedByPriority: Record<Priority, number> = { 0: 0, 1: 0, 2: 0, 3: 0 }
    const tasksByProject = new Map<string, { name: string; color: string; total: number; done: number }>()

    tasksByProject.set('__inbox__', {
      name: t.nav.inbox,
      color: '#38bdf8',
      total: 0,
      done: 0,
    })
    for (const p of projects) {
      tasksByProject.set(p.id, {
        name: p.name,
        color: p.color,
        total: 0,
        done: 0,
      })
    }

    for (const task of tasks) {
      const projKey =
        task.project_id && tasksByProject.has(task.project_id)
          ? task.project_id
          : '__inbox__'
      const bucket = tasksByProject.get(projKey)
      if (bucket) {
        bucket.total += 1
        if (task.is_completed) bucket.done += 1
      }

      if (task.is_completed) {
        totalCompletedTasks += 1
        completedByPriority[task.priority] += 1
        const completedDate = (task.completed_at ?? task.updated_at).slice(0, 10)
        if (/^\d{4}-\d{2}-\d{2}$/.test(completedDate)) {
          const entry = ensureDay(completedDate)
          entry.tasksCompleted += 1
          entry.score += 2
        }
      }
    }

    let totalFocusMinutes = 0
    let totalFocusSessions = 0
    for (const session of focusSessions) {
      if (session.mode !== 'focus') continue
      totalFocusMinutes += session.duration_min
      totalFocusSessions += 1
      const entry = ensureDay(session.date)
      entry.focusMinutes += session.duration_min
      entry.score += Math.max(1, Math.round(session.duration_min / 20))
    }

    // Also include seeded/stored focused_minutes from tasks if higher than logged sessions
    const taskFocusSum = tasks.reduce((acc, item) => acc + (item.focused_minutes ?? 0), 0)
    const displayFocusMinutes = Math.max(totalFocusMinutes, taskFocusSum)

    let bestHabitStreak = 0
    for (const habit of habits) {
      const best = getBestStreak(habit)
      if (best > bestHabitStreak) bestHabitStreak = best

      for (const dateISO of Object.keys(habit.logs)) {
        if (isHabitCompletedOnDate(habit, dateISO)) {
          const entry = ensureDay(dateISO)
          entry.habitsCompleted += 1
          entry.score += 1
        }
      }
    }

    // Calculate consecutive active day streak (today or yesterday backwards)
    let activeStreak = 0
    const baseToday = parseISODate(todayISO) ?? new Date()
    let offset = (dayMap.get(todayISO)?.score ?? 0) > 0 ? 0 : -1
    while (activeStreak < 3650) {
      const checkISO = addDaysISO(offset, baseToday)
      if ((dayMap.get(checkISO)?.score ?? 0) > 0) {
        activeStreak += 1
        offset -= 1
      } else {
        break
      }
    }

    // Build 24-week GitHub-style heatmap grid
    const currentWeekStartISO = getStartOfWeekISO(todayISO, weekStart)
    const currentWeekStartDate = parseISODate(currentWeekStartISO) ?? new Date()
    const firstWeekStartISO = addDaysISO(-(HEATMAP_WEEKS - 1) * 7, currentWeekStartDate)
    const firstWeekStartDate = parseISODate(firstWeekStartISO) ?? new Date()

    const weeks: Array<{
      weekIndex: number
      monthLabel: string | null
      days: Array<{ stats: DayActivityStats; isFuture: boolean }>
    }> = []

    let lastMonth = -1
    for (let w = 0; w < HEATMAP_WEEKS; w += 1) {
      const weekDays: Array<{ stats: DayActivityStats; isFuture: boolean }> = []
      let monthLabel: string | null = null

      for (let d = 0; d < 7; d += 1) {
        const cellISO = addDaysISO(w * 7 + d, firstWeekStartDate)
        const cellDate = parseISODate(cellISO) ?? new Date()
        if (d === 0) {
          const m = cellDate.getMonth()
          if (m !== lastMonth) {
            lastMonth = m
            try {
              monthLabel = new Intl.DateTimeFormat(locale, { month: 'short' }).format(cellDate)
            } catch {
              monthLabel = String(m + 1)
            }
          }
        }
        const stats = dayMap.get(cellISO) ?? {
          dateISO: cellISO,
          tasksCompleted: 0,
          focusMinutes: 0,
          habitsCompleted: 0,
          score: 0,
        }
        weekDays.push({
          stats,
          isFuture: cellISO > todayISO,
        })
      }

      weeks.push({ weekIndex: w, monthLabel, days: weekDays })
    }

    // Weekday row labels (7 rows respecting weekStart)
    const sampleWeekDates = Array.from({ length: 7 }, (_, i) =>
      addDaysISO(i, firstWeekStartDate)
    )
    const weekdayLabels = sampleWeekDates.map(
      (iso) => formatShortWeekdayAndDay(iso, language).weekday
    )

    // Last 14 days trend
    const last14Days = Array.from({ length: 14 }, (_, idx) => {
      const iso = addDaysISO(idx - 13, baseToday)
      const info = formatShortWeekdayAndDay(iso, language)
      const st = dayMap.get(iso) ?? {
        dateISO: iso,
        tasksCompleted: 0,
        focusMinutes: 0,
        habitsCompleted: 0,
        score: 0,
      }
      return {
        ...st,
        shortLabel: `${info.day}`,
        isToday: iso === todayISO,
      }
    })
    const max14Score = Math.max(4, ...last14Days.map((d) => d.score))

    return {
      totalCompletedTasks,
      displayFocusMinutes,
      totalFocusSessions,
      bestHabitStreak,
      activeStreak,
      weeks,
      weekdayLabels,
      last14Days,
      max14Score,
      completedByPriority,
      projectStats: Array.from(tasksByProject.values()).filter((p) => p.total > 0),
    }
  }, [tasks, projects, focusSessions, habits, todayISO, weekStart, locale, language, t.nav.inbox])

  const getIntensityStyle = (score: number): React.CSSProperties | undefined => {
    if (score <= 0) return undefined
    if (score <= 2) {
      return { backgroundColor: 'color-mix(in srgb, var(--primary) 30%, var(--muted))' }
    }
    if (score <= 4) {
      return { backgroundColor: 'color-mix(in srgb, var(--primary) 52%, var(--muted))' }
    }
    if (score <= 7) {
      return { backgroundColor: 'color-mix(in srgb, var(--primary) 76%, var(--muted))' }
    }
    return { backgroundColor: 'var(--primary)' }
  }

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col bg-background">
      <header className="flex min-h-[52px] shrink-0 items-center justify-between border-b border-border/80 px-4 py-2 sm:px-5">
        <div className="flex items-center gap-2.5">
          <Button
            variant="ghost"
            size="icon-sm"
            className="md:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label={t.common.menu}
          >
            <Menu className="h-5 w-5" />
          </Button>
          <BarChart3 className="h-4.5 w-4.5 text-primary" />
          <div>
            <h1 className="text-[15px] font-semibold tracking-tight text-foreground sm:text-base">
              {t.analytics.title}
            </h1>
            <p className="hidden text-[11px] text-muted-foreground sm:block">
              {t.analytics.subtitle}
            </p>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto max-w-5xl space-y-5">
          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                <span>{t.analytics.completedTasksCard}</span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                {analytics.totalCompletedTasks}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Timer className="h-3.5 w-3.5 text-primary" />
                <span>{t.analytics.focusHoursCard}</span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                {analytics.displayFocusMinutes > 0
                  ? formatDuration(analytics.displayFocusMinutes, language)
                  : `0 ${t.common.minutesShort}`}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Flame className="h-3.5 w-3.5 text-amber-400" />
                <span>{t.analytics.bestHabitStreakCard}</span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                {analytics.bestHabitStreak} {t.common.daysShort}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Award className="h-3.5 w-3.5 text-violet-400" />
                <span>{t.analytics.activeStreakCard}</span>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
                {analytics.activeStreak} {t.common.daysShort}
              </p>
            </div>
          </div>

          {/* GitHub-Style Activity Heatmap */}
          <div className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Activity className="h-4 w-4 text-primary" />
                  {t.analytics.heatmapTitle}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t.analytics.heatmapSubtitle}
                </p>
              </div>

              {hoveredDay && (
                <div className="rounded-lg border border-border/80 bg-background/80 px-2.5 py-1 text-[11px] text-foreground">
                  <span className="font-semibold">
                    {formatDateByPattern(hoveredDay.dateISO)}:
                  </span>{' '}
                  {hoveredDay.tasksCompleted} {t.analytics.tasksUnit} ·{' '}
                  {hoveredDay.focusMinutes} {t.common.minutesShort} {t.analytics.focusUnit} ·{' '}
                  {hoveredDay.habitsCompleted} {t.analytics.habitsUnit}
                </div>
              )}
            </div>

            <div ref={heatmapScrollRef} className="mt-4 overflow-x-auto pb-1">
              <div className="inline-flex min-w-full flex-col gap-1">
                {/* Month Headers */}
                <div className="flex items-center gap-1 pl-9 text-[10px] text-muted-foreground">
                  {analytics.weeks.map((week) => (
                    <div key={week.weekIndex} className="w-3.5 shrink-0">
                      {week.monthLabel && (
                        <span className="whitespace-nowrap">{week.monthLabel}</span>
                      )}
                    </div>
                  ))}
                </div>

                {/* Grid with Weekday Labels */}
                <div className="flex items-start gap-1.5">
                  <div className="grid grid-rows-7 gap-1 pr-1 text-[10px] leading-[14px] text-muted-foreground">
                    {analytics.weekdayLabels.map((lbl, idx) => (
                      <span
                        key={idx}
                        className={cn('h-3.5', idx % 2 === 1 && 'opacity-0 sm:opacity-70')}
                      >
                        {lbl}
                      </span>
                    ))}
                  </div>

                  <div className="flex gap-1">
                    {analytics.weeks.map((week) => (
                      <div key={week.weekIndex} className="grid grid-rows-7 gap-1">
                        {week.days.map(({ stats, isFuture }) => (
                          <button
                            key={stats.dateISO}
                            type="button"
                            disabled={isFuture}
                            onMouseEnter={() => setHoveredDay(stats)}
                            onFocus={() => setHoveredDay(stats)}
                            onClick={() => setHoveredDay(stats)}
                            title={`${formatDateByPattern(stats.dateISO)} — ${stats.tasksCompleted} ${t.analytics.tasksUnit}, ${stats.focusMinutes}m ${t.analytics.focusUnit}, ${stats.habitsCompleted} ${t.analytics.habitsUnit}`}
                            style={!isFuture ? getIntensityStyle(stats.score) : undefined}
                            className={cn(
                              'h-3.5 w-3.5 rounded-[3px] transition-transform',
                              isFuture
                                ? 'cursor-default bg-transparent opacity-0'
                                : stats.score === 0
                                  ? 'bg-muted/80 hover:scale-110 hover:ring-1 hover:ring-foreground/40'
                                  : 'hover:scale-110 hover:ring-1 hover:ring-foreground/50',
                              stats.dateISO === todayISO &&
                                'ring-1 ring-foreground/60 ring-offset-1 ring-offset-card'
                            )}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Heatmap Legend */}
            <div className="mt-3 flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
              <span>{t.analytics.less}</span>
              {[0, 2, 4, 6, 9].map((lvl) => (
                <span
                  key={lvl}
                  style={getIntensityStyle(lvl)}
                  className={cn(
                    'h-3 w-3 rounded-[3px]',
                    lvl === 0 && 'bg-muted/80'
                  )}
                />
              ))}
              <span>{t.analytics.more}</span>
            </div>
          </div>

          {/* Bottom Row: 14-day Trend + Breakdown by Priority & Project */}
          <div className="grid gap-4 lg:grid-cols-3">
            {/* 14-Day Activity Chart */}
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs lg:col-span-1">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t.analytics.trend14DaysTitle}
              </h3>

              <div className="mt-4 grid h-32 grid-cols-14 items-end gap-1">
                {analytics.last14Days.map((day) => {
                  const pct =
                    day.score > 0
                      ? Math.max(14, Math.round((day.score / analytics.max14Score) * 100))
                      : 5
                  return (
                    <div
                      key={day.dateISO}
                      title={`${formatDateByPattern(day.dateISO)}: ${day.tasksCompleted} ${t.analytics.tasksUnit}, ${day.focusMinutes}m`}
                      className="flex h-full flex-col items-center justify-end gap-1"
                    >
                      <div className="flex w-full flex-1 items-end justify-center">
                        <div
                          style={{ height: `${pct}%` }}
                          className={cn(
                            'w-full rounded-t transition-all',
                            day.score === 0
                              ? 'bg-muted/70'
                              : day.isToday
                                ? 'bg-primary'
                                : 'bg-primary/60'
                          )}
                        />
                      </div>
                      <span
                        className={cn(
                          'text-[9px] tabular-nums',
                          day.isToday ? 'font-bold text-foreground' : 'text-muted-foreground'
                        )}
                      >
                        {day.shortLabel}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Completed by Priority */}
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t.analytics.byPriorityTitle}
              </h3>

              <div className="mt-4 space-y-2.5">
                {([3, 2, 1, 0] as const).map((p) => {
                  const count = analytics.completedByPriority[p]
                  const pct =
                    analytics.totalCompletedTasks > 0
                      ? Math.round((count / analytics.totalCompletedTasks) * 100)
                      : 0
                  return (
                    <div key={p} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 text-foreground/90">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: PRIORITY_META[p].dotColor }}
                          />
                          {getPriorityLabel(p, t)}
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: PRIORITY_META[p].dotColor,
                          }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Tasks by Project */}
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t.analytics.byProjectTitle}
              </h3>

              {analytics.projectStats.length === 0 ? (
                <p className="mt-6 text-center text-xs text-muted-foreground">
                  {t.analytics.noDataYet}
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {analytics.projectStats.slice(0, 6).map((proj) => {
                    const pct =
                      proj.total > 0 ? Math.round((proj.done / proj.total) * 100) : 0
                    return (
                      <div key={proj.name} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-2 truncate text-foreground/90">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: proj.color }}
                            />
                            <span className="truncate">{proj.name}</span>
                          </span>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {proj.done}/{proj.total}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: proj.color,
                            }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
