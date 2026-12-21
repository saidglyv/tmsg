import { useSettingsStore } from '@/stores/useSettingsStore'
import { useConfirmation } from '@/lib/confirmation'
import { habitGroups, type HabitSeed } from './HabitDialog'
import { getContrastForeground } from '@/lib/theme-engine'
import { useBackLayer } from '@/lib/layers'
import { triggerHaptic } from '@/lib/haptics'
import { PhonePage } from '../layout/PhonePage'
import { WeekStrip } from '../ui/DateField'
import { useIsMobileViewport } from '../ui/responsive-modal'
import { ChartPie, Archive, SlidersHorizontal } from 'lucide-react'
import { DateField } from '@/components/ui/DateField'
import { playTone } from '@/lib/signals'
import { ShareText } from '@/components/ui/DeviceActions'
import { useTodayISO } from '@/hooks/useTodayISO'
import { useUiStore } from '@/stores/useUiStore'
import { mobile, useMobile, configure } from '@/stores/mobile'
import { DayButtons } from '@/components/tasks/TaskExtras'
import { scheduled, streak as scheduledStreak } from '@/lib/organizer'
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
import { formatDateISO, formatDateByPattern, formatHumanDate } from '@/lib/date-utils'
import {
  getBestStreak,
  getCompletionRatio,
  getLastNDaysISO,
  isHabitCompletedOnDate,
} from '@/lib/habit-utils'
import { cn } from '@/lib/utils'
import { useHabitsStore } from '@/stores/useHabitsStore'
import type { Habit } from '@/types'

export function HabitsView() {
  const { t, language, m } = useTranslation()
  const ask = useConfirmation()
  const prefs = useMobile()
  const phone = useIsMobileViewport()
  const [gallery, showGallery] = useState(false)
  const [group, chooseGroup] = useState('suggested')
  const [seed, seedForm] = useState<HabitSeed>()
  const [stats, seeStats] = useState(false)
  const [archive, seeArchive] = useState(false)
  useBackLayer(phone && stats, () => seeStats(false))
  useBackLayer(phone && archive, () => seeArchive(false))
  const [day, chooseDay] = useState('')
  const [onlyToday, filterToday] = useState(false)
  const habits = useHabitsStore((s) => s.habits)
  const incrementHabitLog = useHabitsStore((s) => s.incrementHabitLog)
  const decrementHabitLog = useHabitsStore((s) => s.decrementHabitLog)
  const toggleHabitDate = useHabitsStore((s) => s.toggleHabitDate)
  const deleteHabit = useHabitsStore((s) => s.deleteHabit)
  const hasHydrated = useHabitsStore((s) => s.hasHydrated)
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null)

  const todayISO = useTodayISO()
  const selected = day || todayISO
  const [period, setPeriod] = useState(30)
  const [sortDone, sort] = useState(false)
  const last30Days = useMemo(() => getLastNDaysISO(30, selected), [selected])

  const sortedHabits = useMemo(
    () =>
      habits
        .filter(
          (h) =>
            !!prefs.habits[h.id]?.archived === archive &&
            (!onlyToday || scheduled(prefs.habits[h.id]?.days, selected))
        )
        .sort(
          (a, b) =>
            (prefs.habits[a.id]?.section ?? '').localeCompare(prefs.habits[b.id]?.section ?? '') ||
            (sortDone
              ? Number(isHabitCompletedOnDate(a, selected)) -
                Number(isHabitCompletedOnDate(b, selected))
              : 0) ||
            a.order - b.order
        ),
    [habits, prefs, archive, onlyToday, selected, sortDone]
  )

  const summary = useMemo(() => {
    let completedToday = 0
    let topStreak = 0
    let totalChecks30 = 0,
      totalPossible = 0

    for (const habit of sortedHabits) {
      if (isHabitCompletedOnDate(habit, selected)) {
        completedToday += 1
      }
      const streak = scheduledStreak(habit, prefs.habits[habit.id]?.days, selected)
      if (streak > topStreak) topStreak = streak

      for (const dateISO of last30Days) {
        if (
          dateISO < formatDateISO(new Date(habit.created_at)) ||
          !scheduled(prefs.habits[habit.id]?.days, dateISO)
        )
          continue
        totalPossible++
        if (isHabitCompletedOnDate(habit, dateISO)) {
          totalChecks30 += 1
        }
      }
    }

    const rate30 = totalPossible > 0 ? Math.round((totalChecks30 / totalPossible) * 100) : 0

    return { completedToday, topStreak, rate30 }
  }, [sortedHabits, selected, last30Days, prefs])

  const openCreate = () => {
    seedForm(undefined)
    if (phone) {
      showGallery(true)
      return
    }
    setEditingHabit(null)
    setDialogOpen(true)
  }

  const openEdit = (habit: Habit) => {
    seedForm(undefined)
    setEditingHabit(habit)
    setDialogOpen(true)
  }

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col bg-background">
      {phone ? (
        <>
          <header className="phone-head">
            <h1>{archive ? m('archive') : m('habitName')}</h1>
            <button aria-label={t.nav.analytics} onClick={() => seeStats(!stats)}>
              <ChartPie />
            </button>
            <button
              aria-label={m('archive')}
              aria-pressed={archive}
              onClick={() => seeArchive(!archive)}
            >
              <Archive />
            </button>
            <button
              aria-label={t.common.today}
              aria-pressed={onlyToday}
              onClick={() => filterToday(!onlyToday)}
            >
              <SlidersHorizontal />
            </button>
          </header>
          <WeekStrip value={selected} change={chooseDay} />
          <button className="phone-fab" aria-label={t.habits.newHabit} onClick={openCreate}>
            <Plus />
          </button>
          <PhonePage open={gallery} title={m('gallery')} close={() => showGallery(false)}>
            <div className="gallery-cats">
              {(['suggested', 'life', 'health', 'sport', 'mind'] as const).map((id) => (
                <button key={id} aria-pressed={group === id} onClick={() => chooseGroup(id)}>
                  {m(id)}
                </button>
              ))}
            </div>
            <div className="phone-scroll">
              {habitGroups.map(
                ([area, items]) =>
                  (group === 'suggested' || area === group) &&
                  items.map(([name, icon, goal]) => {
                    const Icon = HABIT_ICONS[icon]
                    return (
                      <button
                        className="gallery-item"
                        key={icon}
                        onClick={() => {
                          seedForm({ name: m(name), icon, goal, group: m(area) })
                          setEditingHabit(null)
                          setDialogOpen(true)
                        }}
                      >
                        <Icon />
                        <span>
                          <strong>{m(name)}</strong>
                          <small>
                            {m(area)} · {t.habits.dailyGoalLabel} {goal}
                          </small>
                        </span>
                        <Plus />
                      </button>
                    )
                  })
              )}
            </div>
            <button
              className="gallery-create"
              onClick={() => {
                seedForm(undefined)
                setEditingHabit(null)
                setDialogOpen(true)
              }}
            >
              {m('newHabit')}
            </button>
          </PhonePage>
        </>
      ) : (
        <>
          <header className="flex h-[52px] shrink-0 items-center justify-between border-b border-border/80 px-4 sm:px-5">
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
          <div className="prefs flex gap-2 px-4 pt-3">
            <button
              aria-pressed={!archive && !onlyToday}
              className="pill"
              onClick={() => {
                seeArchive(false)
                filterToday(false)
              }}
            >
              {m('active')}
            </button>
            <button
              className="pill"
              aria-pressed={onlyToday}
              onClick={() => {
                chooseDay('')
                seeArchive(false)
                filterToday(true)
              }}
            >
              {t.common.today}
            </button>
            <button
              className="pill"
              aria-pressed={archive}
              onClick={() => {
                seeArchive(true)
                filterToday(false)
              }}
            >
              {m('archive')}
            </button>
          </div>
        </>
      )}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto max-w-4xl space-y-5">
          {(!phone || stats) && (
            <>
              <div className="prefs space-y-2">
                <div className="hidden md:grid grid-cols-7 gap-1">
                  {getLastNDaysISO(7, todayISO).map((date) => (
                    <button
                      key={date}
                      title={date}
                      aria-pressed={selected === date}
                      className="pill !px-1"
                      onClick={() => chooseDay(date === todayISO ? '' : date)}
                    >
                      {date.slice(-2)}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1">
                  <button className="pill" aria-pressed={sortDone} onClick={() => sort(!sortDone)}>
                    {m('sort')} · {t.nav.completed}
                  </button>
                  {[7, 30].map((n) => (
                    <button
                      key={n}
                      className="pill"
                      aria-pressed={period === n}
                      onClick={() => setPeriod(n)}
                    >
                      {n} {t.common.daysShort}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-2xl border border-border bg-card p-3.5 shadow-xs sm:p-4">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span>
                      {selected === todayISO
                        ? t.habits.todayCard
                        : formatHumanDate(selected, language)}
                    </span>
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
            </>
          )}
          {!hasHydrated ? (
            <HabitsSkeleton />
          ) : sortedHabits.length === 0 ? (
            <div className="habit-empty rounded-2xl border border-border/80 bg-card/50">
              <EmptyState
                variant="habits"
                title={phone ? m('freeDay') : t.habits.emptyTitle}
                description={phone ? m('smallSteps') : t.habits.emptyHint}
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
              {sortedHabits.map((habit, index) => {
                const IconComp = HABIT_ICONS[habit.icon]
                const data = prefs.habits[habit.id] ?? {}
                const change = (v: typeof data) =>
                  configure({
                    habits: {
                      ...mobile().habits,
                      [habit.id]: { ...mobile().habits[habit.id], ...v },
                    },
                  })
                const logDate = day || todayISO
                const entry = data.journal?.[logDate] ?? { note: '', mood: 3 }
                const write = (patch: Partial<typeof entry>) => {
                  const journal = mobile().habits[habit.id]?.journal
                  change({
                    journal: {
                      ...journal,
                      [logDate]: { ...(journal?.[logDate] ?? entry), ...patch },
                    },
                  })
                }
                const todayCount = habit.logs[selected] ?? 0
                const doneToday = todayCount >= habit.daily_goal
                const streak = scheduledStreak(habit, prefs.habits[habit.id]?.days, selected)
                const bestStreak = getBestStreak(habit, data.days)
                const todayPct = Math.min(
                  100,
                  Math.round((todayCount / Math.max(1, habit.daily_goal)) * 100)
                )
                const eligible = last30Days.filter(
                  (date) =>
                    date >= formatDateISO(new Date(habit.created_at)) && scheduled(data.days, date)
                )
                const doneIn30 = eligible.filter((d) => isHabitCompletedOnDate(habit, d)).length

                return (
                  <div
                    key={habit.id}
                    className="habit-card rounded-2xl border border-border bg-card p-4 shadow-xs transition-colors hover:border-border/90"
                  >
                    {data.section &&
                      (!index ||
                        prefs.habits[sortedHabits[index - 1].id]?.section !== data.section) && (
                        <h3 className="mb-3 text-sm font-semibold text-primary">{data.section}</h3>
                      )}
                    <details className="prefs">
                      <summary>
                        {m('journal')} · {m('days')}
                      </summary>
                      <DayButtons
                        days={data.days ?? [0, 1, 2, 3, 4, 5, 6]}
                        change={(days) => change({ days: days.length ? days : undefined })}
                      />
                      <label className="pref-row">
                        {m('date')}
                        <DateField
                          type="date"
                          max={todayISO}
                          value={logDate}
                          onChange={(e) => chooseDay(e.target.value)}
                        />
                      </label>
                      <label className="pref-row">
                        {m('tone')}
                        <select
                          value={data.tone ?? prefs.tone}
                          onChange={(e) => {
                            change({ tone: +e.target.value })
                            playTone(+e.target.value)
                          }}
                        >
                          {[0, 1, 2, 3, 4].map((n) => (
                            <option key={n} value={n}>
                              {n ? '♪ ' + n : t.common.none}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="pref-row">
                        {m('mood')} · {entry.mood}
                        <input
                          type="range"
                          min={1}
                          max={5}
                          value={entry.mood}
                          onChange={(e) => write({ mood: +e.target.value })}
                        />
                      </label>
                      <textarea
                        className="mt-2 w-full"
                        placeholder={m('notes')}
                        maxLength={4096}
                        value={entry.note}
                        onChange={(e) => write({ note: e.target.value })}
                      />
                      <button className="pill mb-3" onClick={() => change({ archived: !archive })}>
                        {archive ? m('restore') : m('archive')}
                      </button>
                    </details>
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
                              {data.subtitle && (
                                <small className="block font-normal text-muted-foreground">
                                  {data.subtitle}
                                </small>
                              )}
                            </h3>
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/12 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-amber-400">
                              <Flame className="h-3 w-3" />
                              {streak} {t.common.daysShort}
                            </span>
                          </div>

                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-xs text-muted-foreground">
                            <span className="tabular-nums">
                              {t.habits.goalPrefix}: {todayCount} / {habit.daily_goal} {habit.unit}
                            </span>
                            <span>·</span>
                            <span>
                              {t.habits.recordPrefix}: {bestStreak} {t.common.daysShort}
                            </span>
                            <span className="hidden sm:inline">·</span>
                            <span className="hidden sm:inline">
                              {doneIn30}/{eligible.length} {t.common.daysShort}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {habit.daily_goal > 1 && todayCount > 0 && (
                          <button
                            type="button"
                            onClick={() => decrementHabitLog(habit.id, selected)}
                            aria-label={t.common.decrement}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic()
                            incrementHabitLog(habit.id, selected)
                            if (!doneToday && todayCount + 1 === habit.daily_goal)
                              playTone(data.tone ?? prefs.tone)
                          }}
                          aria-label={habit.name}
                          aria-pressed={doneToday}
                          data-checkin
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
                            <Button variant="ghost" size="icon-sm" aria-label={t.nav.more}>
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
                              onClick={async () => {
                                if (
                                  !useSettingsStore.getState().cloud.confirmBeforeDelete ||
                                  (await ask(t.common.delete, habit.name))
                                )
                                  deleteHabit(habit.id)
                              }}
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
                          className="h-full origin-left rounded-full transition-transform duration-200"
                          style={{
                            transform: `scaleX(${todayPct / 100})`,
                            backgroundColor: habit.color,
                          }}
                        />
                      </div>
                    )}

                    <div className="habit-history mt-3.5 space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>{period === 30 ? t.habits.activity30Days : t.calendar.week}</span>
                        <span>
                          {last30Days.at(-period)} →{' '}
                          {selected === todayISO ? t.common.today : selected}
                        </span>
                        <ShareText
                          text={
                            habit.name +
                            '\n' +
                            last30Days
                              .slice(-period)
                              .map(
                                (date) =>
                                  date + ' · ' + (habit.logs[date] ?? 0) + ' / ' + habit.daily_goal
                              )
                              .join('\n')
                          }
                        />
                      </div>

                      <div
                        ref={(node) => {
                          if (phone && node && node.dataset.end !== selected) {
                            node.dataset.end = selected
                            node.scrollLeft = node.scrollWidth
                          }
                        }}
                        className={
                          phone
                            ? 'habit-days'
                            : period === 7
                              ? 'grid grid-cols-7 gap-1'
                              : 'grid grid-cols-15 gap-1 sm:grid-cols-30'
                        }
                      >
                        {last30Days.slice(-period).map((dateISO) => {
                          const ratio = getCompletionRatio(habit, dateISO)
                          const count = habit.logs[dateISO] ?? 0
                          const isCurrent = dateISO === selected

                          let bgStyle: React.CSSProperties | undefined
                          if (ratio >= 1) {
                            bgStyle = {
                              backgroundColor: habit.color,
                              color: getContrastForeground(habit.color),
                            }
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
                              aria-pressed={ratio >= 1}
                              aria-current={isCurrent ? 'date' : undefined}
                              type="button"
                              onClick={() => toggleHabitDate(habit.id, dateISO)}
                              title={`${formatHumanDate(dateISO, language)} (${formatDateByPattern(dateISO)}): ${count}/${habit.daily_goal} ${habit.unit}`}
                              aria-label={`${habit.name} ${dateISO}`}
                              style={bgStyle}
                              className={cn(
                                !phone &&
                                  'aspect-square w-full rounded-[4px] transition-transform hover:scale-110',
                                ratio === 0 && 'bg-muted/80 hover:bg-muted',
                                !phone &&
                                  isCurrent &&
                                  'ring-1 ring-foreground/60 ring-offset-1 ring-offset-card'
                              )}
                            >
                              {phone && Number(dateISO.slice(-2))}
                            </button>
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
        onSaved={() => {
          if (!editingHabit) {
            showGallery(false)
            seeArchive(false)
            filterToday(false)
          }
        }}
        seed={seed}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        habit={editingHabit}
      />
    </section>
  )
}
