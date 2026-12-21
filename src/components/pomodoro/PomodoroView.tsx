import { Disclosure } from '@/components/ui/fields'
import { DurationPicker } from './DurationPicker'
import { PhonePage } from '../layout/PhonePage'
import { ResponsiveModal, useIsMobileViewport } from '../ui/responsive-modal'
import {
  ChartPie,
  ChevronRight,
  ChevronDown,
  EllipsisVertical,
  Plus,
  Music,
  Square,
} from 'lucide-react'
import { TimerTools } from './TimerTools'
import { FocusReport } from './FocusReport'
import { TimerPresets, FocusEntry } from './FocusEntry'
import { isTwelveHourClock } from '@/lib/date-utils'
import { useTodayISO } from '@/hooks/useTodayISO'
import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { useMobile, configure } from '@/stores/mobile'
import { StopWatch } from './StopWatch'
import { Switches } from '@/components/settings/MobileSettings'
import { useMemo, useState } from 'react'
import {
  Check,
  Clock,
  Flame,
  Link2,
  Menu,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  SkipForward,
  SlidersHorizontal,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useTranslation } from '@/i18n/useTranslation'
import {
  AMBIENT_NOISE_ICONS,
  POMODORO_MODE_STYLE,
  getAmbientNoiseOptions,
  getPomodoroModeLabels,
} from '@/lib/constants'
import {
  addDaysISO,
  formatDateByPattern,
  formatDuration,
  formatShortWeekdayAndDay,
  formatTimerClock,
} from '@/lib/date-utils'
import { cn } from '@/lib/utils'
import { useFocusStore } from '@/stores/useFocusStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { PomodoroMode } from '@/types'

export function PomodoroView() {
  const phone = useIsMobileViewport()
  const [panel, show] = useState('')
  const [reportOpen, seeReport] = useState(false)
  const started = useFocusStore((s) => s.sessionStartedAt)
  const note = useFocusStore((s) => s.sessionNote)
  const todayISO = useTodayISO()
  const { t, language, locale, m } = useTranslation()
  const prefs = useMobile()
  const watchStart = useFocusStore((s) => s.watchStart)
  const [watch, showWatch] = useState(!!watchStart)
  const mode = useFocusStore((s) => s.mode)
  const durations = useFocusStore((s) => s.durations)
  const remainingSeconds = useFocusStore((s) => s.remainingSeconds)
  const isRunning = useFocusStore((s) => s.isRunning)
  const completedFocusCount = useFocusStore((s) => s.completedFocusCount)
  const linkedTaskId = useFocusStore((s) => s.linkedTaskId)
  const noiseType = useFocusStore((s) => s.noiseType)
  const noiseVolume = useFocusStore((s) => s.noiseVolume)
  const noisePlaying = useFocusStore((s) => s.noisePlaying)
  const focusSessions = useFocusStore((s) => s.focus_sessions)

  const setMode = useFocusStore((s) => s.setMode)
  const setDuration = useFocusStore((s) => s.setDuration)
  const toggleTimer = useFocusStore((s) => s.toggleTimer)
  const resetTimer = useFocusStore((s) => s.resetTimer)
  const completeCurrentSession = useFocusStore((s) => s.completeCurrentSession)
  const setLinkedTaskId = useFocusStore((s) => s.setLinkedTaskId)
  const setNoiseType = useFocusStore((s) => s.setNoiseType)
  const setNoiseVolume = useFocusStore((s) => s.setNoiseVolume)
  const toggleNoisePlaying = useFocusStore((s) => s.toggleNoisePlaying)
  const deleteSession = useFocusStore((s) => s.deleteSession)

  const tasks = useTaskStore((s) => s.tasks)
  const toggleTaskComplete = useTaskStore((s) => s.toggleTaskComplete)
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen)

  const sessionsBeforeLong = useSettingsStore((s) => s.cloud.sessionsBeforeLongBreak)
  const timeFormat = useSettingsStore((s) => s.cloud.timeFormat)
  const openSettings = useSettingsStore((s) => s.openSettings)

  const [showSettings, setShowSettings] = useState(false)

  const ambientOptions = useMemo(() => getAmbientNoiseOptions(t), [t])

  const [query, search] = useState('')
  const [onlyToday, todayOnly] = useState(false)
  const activeTasks = useMemo(
    () =>
      tasks
        .filter(
          (item) =>
            !item.is_completed &&
            !prefs.tasks[item.id]?.skip &&
            !prefs.tasks[item.id]?.note &&
            (!onlyToday || item.due_date === todayISO) &&
            item.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
        )
        .sort((a, b) => a.order - b.order),
    [tasks, prefs, onlyToday, todayISO, query]
  )

  const linkedTask = useMemo(
    () => (linkedTaskId ? (tasks.find((item) => item.id === linkedTaskId) ?? null) : null),
    [tasks, linkedTaskId]
  )

  const totalSeconds = useFocusStore((s) => s.sessionSeconds) ?? durations[mode] * 60
  const progress =
    totalSeconds > 0
      ? Math.max(0, Math.min(1, (totalSeconds - remainingSeconds) / totalSeconds))
      : 0

  const radius = 104
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference * (1 - progress)
  const modeStyle = POMODORO_MODE_STYLE[mode]
  const modeLabels = getPomodoroModeLabels(mode, t)

  const currentCycleIndex = (completedFocusCount % Math.max(1, sessionsBeforeLong)) + 1

  const stats = useMemo(() => {
    const today = todayISO
    const weekStart = addDaysISO(-6)

    let totalMinutes = 0
    let totalCount = 0
    let todayMinutes = 0
    let todayCount = 0
    let weekMinutes = 0
    let weekCount = 0

    const byDate: Record<string, number> = {}

    for (const s of focusSessions) {
      if (s.mode !== 'focus') continue
      totalMinutes += s.duration_min
      totalCount++
      byDate[s.date] = (byDate[s.date] ?? 0) + s.duration_min
      if (s.date === today) {
        todayMinutes += s.duration_min
        todayCount += 1
      }
      if (s.date >= weekStart && s.date <= today) {
        weekMinutes += s.duration_min
        weekCount += 1
      }
    }

    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const dateISO = addDaysISO(i - 6)
      const info = formatShortWeekdayAndDay(dateISO, language)
      return {
        dateISO,
        label: info.weekday,
        minutes: byDate[dateISO] ?? 0,
        isToday: dateISO === today,
      }
    })

    const maxDayMinutes = Math.max(25, ...last7Days.map((d) => d.minutes))

    return {
      totalMinutes,
      totalCount,
      todayMinutes,
      todayCount,
      weekMinutes,
      weekCount,
      last7Days,
      maxDayMinutes,
    }
  }, [focusSessions, language, todayISO])

  const formatSessionTime = (iso: string): string => {
    const date = new Date(iso)
    if (Number.isNaN(date.getTime())) return ''
    try {
      return date.toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: isTwelveHourClock(timeFormat),
      })
    } catch {
      return ''
    }
  }

  const soundPanel = (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Volume2 className="h-4 w-4 text-primary" />
            {t.pomodoro.ambientTitle}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{t.pomodoro.ambientSubtitle}</p>
        </div>

        <Button
          variant={noisePlaying ? 'default' : 'secondary'}
          size="sm"
          onClick={toggleNoisePlaying}
          className="text-xs"
        >
          {noisePlaying ? t.pomodoro.stopSound : t.pomodoro.startSound}
        </Button>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {ambientOptions.map((opt) => {
          const Icon = AMBIENT_NOISE_ICONS[opt.value]
          const selected =
            opt.value === 'off'
              ? !noisePlaying || noiseType === 'off'
              : noisePlaying && noiseType === opt.value
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setNoiseType(opt.value)}
              className={cn(
                'flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-colors',
                selected
                  ? 'border-primary bg-primary/12 text-foreground'
                  : 'border-border/80 bg-background/40 text-muted-foreground hover:bg-accent hover:text-foreground'
              )}
            >
              <Icon className={cn('h-4 w-4', selected && 'text-primary')} />
              <span className="text-xs font-medium leading-tight text-foreground">{opt.label}</span>
              <span className="text-[10px] leading-tight text-muted-foreground">
                {opt.description}
              </span>
            </button>
          )
        })}
      </div>

      <div className="mt-4 flex items-center gap-3">
        <VolumeX className="h-3.5 w-3.5 text-muted-foreground" />
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(noiseVolume * 100)}
          onChange={(e) => setNoiseVolume(Number(e.target.value) / 100)}
          aria-label={t.pomodoro.volume}
          className="h-1.5 flex-1 cursor-pointer accent-primary"
        />
        <Volume2 className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="w-9 text-right font-mono text-xs tabular-nums text-muted-foreground">
          {Math.round(noiseVolume * 100)}%
        </span>
      </div>
    </div>
  )
  const reportPanel = (
    <div className="space-y-5">
      {phone ? (
        <>
          <div className="report-summary">
            {(
              [
                [t.common.today, 'Pomo', stats.todayCount],
                [
                  t.common.today,
                  t.tasks.duration,
                  formatDuration(stats.todayMinutes, language) || '0 ' + t.common.minutesShort,
                ],
                [m('total'), 'Pomo', stats.totalCount],
                [
                  m('total'),
                  t.tasks.duration,
                  formatDuration(stats.totalMinutes, language) || '0 ' + t.common.minutesShort,
                ],
              ] as const
            ).map(([period, metric, value]) => (
              <div key={period + metric}>
                <strong>
                  {period} · {metric}
                </strong>
                <p>{value}</p>
              </div>
            ))}
          </div>
          <div className="card-stack">
            <button
              className="flex w-full items-center justify-between font-semibold"
              onClick={() => show('entry')}
            >
              {t.pomodoro.logTitle}
              <Plus className="text-primary" />
            </button>
            {focusSessions
              .filter((s) => s.date === todayISO && s.mode === 'focus')
              .slice(0, 3)
              .map((s) => (
                <div key={s.id} className="pref-row">
                  <span>{s.task_title || t.pomodoro.freeFocus}</span>
                  {formatDuration(s.duration_min, language)}
                </div>
              ))}
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              <span>{t.pomodoro.statsToday}</span>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-foreground">
              {stats.todayMinutes > 0
                ? formatDuration(stats.todayMinutes, language)
                : `0 ${t.common.minutesShort}`}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {stats.todayCount} {t.pomodoro.focusSessionsUnit}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5 text-primary" />
              <span>{t.pomodoro.stats7Days}</span>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-foreground">
              {stats.weekMinutes > 0
                ? formatDuration(stats.weekMinutes, language)
                : `0 ${t.common.minutesShort}`}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {stats.weekCount} {t.pomodoro.weekSessionsUnit}
            </p>
          </div>
        </div>
      )}

      <FocusReport />
      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t.pomodoro.chartTitle}
        </h3>
        <div className="mt-4 grid h-28 grid-cols-7 items-end gap-2">
          {stats.last7Days.map((day) => {
            const pct =
              day.minutes > 0
                ? Math.max(12, Math.round((day.minutes / stats.maxDayMinutes) * 100))
                : 4
            return (
              <div
                key={day.dateISO}
                title={`${formatDateByPattern(day.dateISO)}: ${day.minutes} ${t.common.minutesShort}`}
                className="flex h-full flex-col items-center justify-end gap-1.5"
              >
                <span className="text-[10px] tabular-nums text-muted-foreground">
                  {day.minutes > 0 ? `${day.minutes}${t.common.minutesShort}` : ''}
                </span>
                <div className="flex w-full flex-1 items-end justify-center">
                  <div
                    style={{ height: `${pct}%` }}
                    className={cn(
                      'w-full max-w-[24px] rounded-t-md transition-all',
                      day.minutes === 0
                        ? 'bg-muted/70'
                        : day.isToday
                          ? 'bg-primary'
                          : 'bg-primary/55'
                    )}
                  />
                </div>
                <span
                  className={cn(
                    'text-xs',
                    day.isToday ? 'font-semibold text-foreground' : 'text-muted-foreground'
                  )}
                >
                  {day.label}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t.pomodoro.logTitle}
          </h3>
          <span className="text-[11px] tabular-nums text-muted-foreground">
            {focusSessions.length}
          </span>
        </div>

        {!phone && <FocusEntry />}
        {focusSessions.length === 0 ? (
          <EmptyState
            variant="focus"
            compact
            title={t.pomodoro.emptyLogTitle}
            description={t.pomodoro.emptyLogHint}
            actions={
              !isRunning ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={(isRunning && prefs.strict) || !!watchStart}
                  onClick={toggleTimer}
                  className="h-7 gap-1.5 text-xs"
                >
                  <Play className="h-3 w-3 text-primary" />
                  {t.pomodoro.start}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="mt-3 max-h-[290px] space-y-1.5 overflow-y-auto pr-1">
            {focusSessions.map((session) => (
              <div
                key={session.id}
                className="group flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/40 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-foreground">
                    {session.task_title ?? t.pomodoro.freeFocus}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {session.date === todayISO ? t.common.today : formatDateByPattern(session.date)}{' '}
                    · {formatSessionTime(session.completed_at)}
                  </p>
                  <Disclosure
                    className="prefs"
                    title={
                      <>
                        {m('rating')} · {prefs.sessions[session.id]?.rating || '—'}/5
                      </>
                    }
                  >
                    <input
                      type="range"
                      min={0}
                      max={5}
                      aria-label={m('rating')}
                      value={prefs.sessions[session.id]?.rating ?? 0}
                      onChange={(e) =>
                        configure({
                          sessions: {
                            ...prefs.sessions,
                            [session.id]: {
                              note: prefs.sessions[session.id]?.note ?? '',
                              rating: +e.target.value,
                            },
                          },
                        })
                      }
                    />
                    <textarea
                      className="w-full"
                      maxLength={4096}
                      placeholder={m('notes')}
                      value={prefs.sessions[session.id]?.note ?? ''}
                      onChange={(e) =>
                        configure({
                          sessions: {
                            ...prefs.sessions,
                            [session.id]: {
                              rating: prefs.sessions[session.id]?.rating ?? 0,
                              note: e.target.value,
                            },
                          },
                        })
                      }
                    />
                  </Disclosure>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="rounded-md bg-primary/15 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-primary">
                    +{session.duration_min} {t.common.minutesShort}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteSession(session.id)}
                    aria-label={t.common.delete}
                    className="rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
  if (phone) {
    const active = !watch && !!(isRunning || started)
    const stop = () => {
      if (mode === 'focus' && remainingSeconds <= totalSeconds - 60)
        completeCurrentSession(linkedTask?.title ?? null, true)
      else resetTimer()
    }
    const clock = formatTimerClock(remainingSeconds)
    return (
      <section className="focus-screen" data-active={active}>
        <header className="phone-head">
          {active ? (
            <button
              aria-label={t.common.back}
              onClick={() => useUiStore.getState().setActiveSection('tasks')}
            >
              <ChevronDown />
            </button>
          ) : (
            <div className="phone-segments">
              <button
                disabled={!!watchStart}
                aria-pressed={!watch}
                onClick={() => showWatch(false)}
              >
                Pomo
              </button>
              <button disabled={!!started} aria-pressed={watch} onClick={() => showWatch(true)}>
                {m('stopwatch')}
              </button>
            </div>
          )}
          <div className="flex-1" />
          <div className="focus-tools">
            <TimerTools watch={watch} compact />
          </div>
          {!active && (
            <>
              <button aria-label={t.nav.analytics} onClick={() => seeReport(true)}>
                <ChartPie />
              </button>
              <button aria-label={t.common.add} onClick={() => show('entry')}>
                <Plus />
              </button>
            </>
          )}
          <button aria-label={t.nav.more} onClick={() => show('more')}>
            <EllipsisVertical />
          </button>
        </header>
        <div className="focus-body">
          <button className="focus-link" onClick={() => show('tasks')}>
            <span>{linkedTask?.title ?? modeLabels.label}</span>
            <ChevronRight size={17} />
          </button>
          {watch ? (
            <StopWatch />
          ) : (
            <>
              <div className="focus-ring">
                <svg viewBox="0 0 264 264" aria-hidden="true">
                  <circle
                    cx="132"
                    cy="132"
                    r="130"
                    fill="none"
                    stroke="var(--card)"
                    strokeWidth="3"
                  />
                  {active && (
                    <circle
                      cx="132"
                      cy="132"
                      r="130"
                      fill="none"
                      stroke="var(--primary)"
                      strokeWidth="3"
                      pathLength="1"
                      strokeDasharray="1"
                      strokeDashoffset={1 - progress}
                      transform="rotate(-90 132 132)"
                      strokeLinecap="round"
                    />
                  )}
                </svg>
                {active ? (
                  <span>{clock}</span>
                ) : (
                  <DurationPicker
                    clock={clock}
                    initial={durations[mode]}
                    max={mode === 'focus' ? 120 : 60}
                    update={(n) => setDuration(mode, n)}
                  />
                )}
              </div>
              <div key={String(active)} className="focus-actions">
                {active && (
                  <button
                    aria-label={t.pomodoro.ambientTitle}
                    aria-pressed={noisePlaying}
                    onClick={() => show('sound')}
                  >
                    <Music />
                  </button>
                )}
                <button
                  className="focus-start"
                  disabled={(isRunning && prefs.strict) || !!watchStart}
                  aria-label={isRunning ? t.pomodoro.pause : t.pomodoro.start}
                  onClick={toggleTimer}
                >
                  {active ? (
                    isRunning ? (
                      <Pause fill="currentColor" />
                    ) : (
                      <Play fill="currentColor" />
                    )
                  ) : (
                    t.pomodoro.start
                  )}
                </button>
                {active && (
                  <button
                    aria-label={t.pomodoro.resetTimer}
                    disabled={isRunning && prefs.strict}
                    onClick={stop}
                  >
                    <Square size={17} fill="currentColor" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
        {active && mode === 'focus' && (
          <button className="note-link" onClick={() => show('note')}>
            {note || m('focusNote')}
          </button>
        )}
        <PhonePage open={reportOpen} title={m('focusStats')} close={() => seeReport(false)}>
          <div className="phone-scroll focus-report">{reportPanel}</div>
        </PhonePage>
        <ResponsiveModal
          open={!!panel}
          onOpenChange={(v) => {
            if (!v) show('')
          }}
          title={
            panel === 'tasks'
              ? t.pomodoro.linkedTask
              : panel === 'sound'
                ? t.pomodoro.ambientTitle
                : panel === 'note'
                  ? m('focusNote')
                  : t.pomodoro.title
          }
        >
          {panel === 'tasks' && (
            <div className="prefs focus-tasks">
              <input
                className="w-full"
                placeholder={t.common.search}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <button className="pref-row w-full" onClick={() => todayOnly(!onlyToday)}>
                {t.common.today} {onlyToday ? '✓' : ''}
              </button>
              <button
                className="pref-row w-full"
                onClick={() => {
                  setLinkedTaskId(null)
                  show('')
                }}
              >
                {t.pomodoro.freeFocus}
              </button>
              {activeTasks.map((item) => (
                <button
                  key={item.id}
                  className="pref-row w-full"
                  onClick={() => {
                    setLinkedTaskId(item.id)
                    show('')
                  }}
                >
                  {item.title}
                </button>
              ))}
            </div>
          )}
          {panel === 'note' && (
            <textarea
              autoFocus
              className="min-h-32 w-full"
              maxLength={4096}
              value={note ?? ''}
              onChange={(e) => useFocusStore.setState({ sessionNote: e.target.value })}
            />
          )}
          {panel === 'sound' && soundPanel}
          {panel === 'entry' && (
            <>
              <FocusEntry expanded />
              <TimerPresets />
            </>
          )}
          {panel === 'more' && (
            <div className="prefs">
              <Switches
                items={[
                  ['strict', m('strict')],
                  ['floating', m('floating')],
                ]}
              />
              {(['focus', 'short_break', 'long_break'] as const).map((key) => (
                <button
                  key={key}
                  disabled={active}
                  className="pref-row w-full"
                  onClick={() => {
                    setMode(key)
                    show('')
                  }}
                >
                  {getPomodoroModeLabels(key, t).label}
                  <span>{durations[key]}:00</span>
                </button>
              ))}
              <TimerTools watch={watch} optionsOnly />
              <button className="pref-row w-full" onClick={() => show('sound')}>
                {t.pomodoro.ambientTitle}
              </button>
              <button
                className="pref-row w-full"
                onClick={() => {
                  show('')
                  openSettings('focus')
                }}
              >
                {t.settings.tabs.focus}
              </button>
            </div>
          )}
        </ResponsiveModal>
      </section>
    )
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
            aria-label={t.common.menu}
          >
            <Menu className="h-5 w-5" />
          </Button>
          <Timer className="h-4.5 w-4.5 text-primary" />
          <h1 className="text-[15px] font-semibold tracking-tight text-foreground sm:text-base">
            {t.pomodoro.title}
          </h1>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant={showSettings ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setShowSettings((prev) => !prev)}
            className="gap-1.5 text-xs"
          >
            <Settings2 className="h-3.5 w-3.5" />
            {t.pomodoro.durationsBtn}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => openSettings('focus')}
            title={t.nav.settings}
            aria-label={t.nav.settings}
          >
            <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
          </Button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1.18fr_0.82fr]">
          {/* Left Column: Timer + Ambient Sound */}
          <div className="space-y-5">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-6">
              <div className="prefs mb-4">
                <div className="flex gap-2">
                  <button
                    className="pill"
                    disabled={!!watchStart}
                    aria-pressed={!watch}
                    onClick={() => showWatch(false)}
                  >
                    {t.nav.pomodoro}
                  </button>
                  <button
                    className="pill"
                    disabled={isRunning}
                    aria-pressed={watch}
                    onClick={() => showWatch(true)}
                  >
                    {m('stopwatch')}
                  </button>
                </div>
                <TimerTools watch={watch} />
                <Switches items={[['strict', m('strict')]]} />
              </div>
              {!watch && <TimerPresets />}
              {watch ? (
                <StopWatch />
              ) : (
                <>
                  <div className="mx-auto grid max-w-md grid-cols-3 gap-1 rounded-xl border border-border bg-background/70 p-1">
                    {(['focus', 'short_break', 'long_break'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={isRunning && prefs.strict}
                        onClick={() => setMode(m)}
                        className={cn(
                          'rounded-lg px-2 py-1.5 text-xs font-medium transition-colors',
                          mode === m
                            ? 'bg-primary text-primary-foreground shadow-xs'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {getPomodoroModeLabels(m, t).shortLabel} ({durations[m]}
                        {t.common.minutesShort})
                      </button>
                    ))}
                  </div>

                  {/* Duration Settings Drawer */}
                  {showSettings && (
                    <div className="mx-auto mt-4 grid max-w-md grid-cols-3 gap-2.5 rounded-xl border border-border/80 bg-background/60 p-3">
                      {(
                        [
                          { key: 'focus', label: t.settings.focus.focusMin, max: 120 },
                          { key: 'short_break', label: t.settings.focus.shortBreakMin, max: 30 },
                          { key: 'long_break', label: t.settings.focus.longBreakMin, max: 60 },
                        ] as ReadonlyArray<{ key: PomodoroMode; label: string; max: number }>
                      ).map((item) => (
                        <div key={item.key} className="space-y-1">
                          <label
                            htmlFor={`pomo-dur-${item.key}`}
                            className="block truncate text-[11px] text-muted-foreground"
                          >
                            {item.label}
                          </label>
                          <input
                            id={`pomo-dur-${item.key}`}
                            type="number"
                            min={1}
                            max={item.max}
                            value={durations[item.key]}
                            onChange={(e) => {
                              const n = Number(e.target.value)
                              if (!Number.isNaN(n) && n >= 1) {
                                setDuration(item.key, n)
                              }
                            }}
                            className="h-8 w-full rounded-md border border-input bg-card px-2 text-xs font-medium tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-ring/50"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Circular Progress Ring */}
                  <div className="my-6 flex flex-col items-center justify-center">
                    <div className="relative flex h-60 w-60 items-center justify-center">
                      <svg className="h-full w-full -rotate-90" viewBox="0 0 240 240">
                        <circle
                          cx="120"
                          cy="120"
                          r={radius}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="8"
                          className="text-muted/60"
                        />
                        <circle
                          cx="120"
                          cy="120"
                          r={radius}
                          fill="none"
                          stroke={modeStyle.ringColor}
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeDasharray={circumference}
                          strokeDashoffset={strokeDashoffset}
                          className="transition-[stroke-dashoffset] duration-500 ease-out"
                        />
                      </svg>

                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span
                          className={cn(
                            'text-xs font-semibold uppercase tracking-widest',
                            modeStyle.accentClass
                          )}
                        >
                          {modeLabels.label}
                        </span>
                        <span className="mt-1 font-mono text-5xl font-bold tracking-tight tabular-nums text-foreground">
                          {formatTimerClock(remainingSeconds)}
                        </span>
                        <span className="mt-1 text-[11px] font-medium text-muted-foreground">
                          {t.pomodoro.sessionOf
                            .replace('{current}', String(currentCycleIndex))
                            .replace('{total}', String(sessionsBeforeLong))}
                        </span>
                        <span className="mt-1 max-w-[165px] truncate text-xs text-muted-foreground">
                          {linkedTask ? linkedTask.title : t.pomodoro.noLinkedTask}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center gap-3">
                      <Button
                        variant="outline"
                        size="icon"
                        disabled={isRunning && prefs.strict}
                        onClick={resetTimer}
                        title={t.pomodoro.resetTimer}
                        aria-label={t.pomodoro.resetTimer}
                        className="h-10 w-10 rounded-full"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </Button>

                      <Button
                        size="lg"
                        disabled={(isRunning && prefs.strict) || !!watchStart}
                        onClick={toggleTimer}
                        className="h-11 min-w-[144px] rounded-full text-sm font-semibold shadow-sm"
                      >
                        {isRunning ? (
                          <>
                            <Pause className="h-4 w-4" />
                            {t.pomodoro.pause}
                          </>
                        ) : (
                          <>
                            <Play className="h-4 w-4" />
                            {t.pomodoro.start}
                          </>
                        )}
                      </Button>

                      <Button
                        variant="outline"
                        size="icon"
                        disabled={isRunning && prefs.strict}
                        onClick={() => completeCurrentSession(linkedTask?.title ?? null, true)}
                        title={t.pomodoro.skipStage}
                        aria-label={t.pomodoro.skipStage}
                        className="h-10 w-10 rounded-full"
                      >
                        <SkipForward className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </>
              )}

              {/* Task Binding */}
              <div className="mx-auto max-w-md space-y-2 border-t border-border/70 pt-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Link2 className="h-3.5 w-3.5" />
                    {t.pomodoro.linkedTask}
                    {linkedTask && linkedTask.focused_minutes > 0 && (
                      <span className="rounded bg-primary/15 px-1.5 py-0.2 text-xs font-semibold text-primary">
                        {formatDuration(linkedTask.focused_minutes, language)}
                      </span>
                    )}
                  </span>
                  {linkedTask && !linkedTask.is_completed && (
                    <button
                      type="button"
                      onClick={() => toggleTaskComplete(linkedTask.id)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-emerald-400 transition-colors hover:bg-emerald-500/15"
                    >
                      <Check className="h-3 w-3" />
                      {t.pomodoro.markDone}
                    </button>
                  )}
                </div>

                <div className="prefs mb-2 flex gap-2">
                  <input
                    className="flex-1"
                    type="search"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                    placeholder={t.nav.searchPlaceholder}
                  />
                  <button
                    className="pill"
                    aria-pressed={onlyToday}
                    onClick={() => todayOnly(!onlyToday)}
                  >
                    {t.common.today}
                  </button>
                </div>
                <Select
                  value={linkedTaskId ?? '__none__'}
                  onValueChange={(val) => setLinkedTaskId(val === '__none__' ? null : val)}
                >
                  <SelectTrigger className="h-9 bg-background/60 text-xs">
                    <SelectValue placeholder={t.pomodoro.selectTaskPlaceholder} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">{t.pomodoro.freeFocus}</SelectItem>
                    {linkedTask && !activeTasks.includes(linkedTask) && (
                      <SelectItem value={linkedTask.id}>{linkedTask.title}</SelectItem>
                    )}
                    {activeTasks.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.title}
                        {item.focused_minutes > 0
                          ? ` (${formatDuration(item.focused_minutes, language)})`
                          : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Ambient Sound Generator (Web Audio API — Off, Rain, Brown, White, Muffled Café) */}
            {soundPanel}
          </div>

          {/* Right Column: Stats + Focus Sessions Log */}
          {reportPanel}
        </div>
      </div>
    </section>
  )
}
