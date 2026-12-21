import { receiveAgenda, useDeviceAgenda, readAgenda, deviceReminders } from './device-agenda'
import { create } from 'zustand'
import { useEffect } from 'react'
import { getDictionary } from '@/i18n'
import { mobileText } from '@/i18n/mobile'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useFocusStore } from '@/stores/useFocusStore'
import { quadrantFor } from './eisenhower'
import { useTaskStore } from '@/stores/useTaskStore'
import { useHabitsStore } from '@/stores/useHabitsStore'
import { useUiStore } from '@/stores/useUiStore'
import { addDaysISO, getTodayISO } from './date-utils'
import { eventDistance, scheduled } from './organizer'
import { eventAlarms, digestsForDay, reminderTimes } from './signals'

export const useDeviceAppearance = create<{
  accent?: string
  icon?: string
  pinnable?: boolean
  speech?: boolean
  secure?: boolean
  locked?: boolean
  canFlip?: boolean
  calendarView?: 'month' | 'week' | 'timeline'
}>(() => ({}))

declare global {
  interface Window {
    TmsgNative?: {
      postMessage: (data: string) => void
      onmessage: ((event: MessageEvent<string>) => void) | null
    }
  }
}

export function widgetData() {
  const { language, mobile: p } = useSettingsStore.getState().cloud
  const t = getDictionary(language),
    m = mobileText(language),
    today = getTodayISO()
  const all = useTaskStore.getState().tasks.filter((t) => !p.tasks[t.id]?.skip && !p.tasks[t.id]?.note)
  const tasks = all.filter((t) => !t.is_completed)
  const sessions = useFocusStore
    .getState()
    .focus_sessions.filter((s) => s.mode === 'focus' && s.date === today)
  const focusMinutes = sessions.reduce((n, s) => n + s.duration_min, 0)
  const grid = ['q1', 'q2', 'q3', 'q4'].map(
    (q) => tasks.filter((x) => quadrantFor(x, today, p) === q).length
  )
  const agenda = tasks
    .filter((t) => t.due_date && t.due_date >= today && t.due_date <= addDaysISO(6))
    .sort((a, b) => (a.due_date! + (a.due_time ?? '')).localeCompare(b.due_date! + (b.due_time ?? '')))
  const habits = useHabitsStore.getState().habits.filter((h) => !p.habits[h.id]?.archived)
  const heat = habits
    .slice(0, 4)
    .map(
      (h) =>
        h.name +
        '  ' +
        Array.from({ length: 7 }, (_, i) =>
          (h.logs[addDaysISO(i - 6)] ?? 0) >= h.daily_goal ? '■' : '·'
        ).join(' ')
    )
    .join('\n')
  const plans = tasks
    .filter((x) => !x.due_date || x.due_date <= today)
    .sort(
      (a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || b.priority - a.priority
    )
  const projects = useTaskStore.getState().projects
  const project = projects.find((x) => x.id === p.widgetList)
  const byTask = new Map(all.map((x) => [x.id, x.project_id]))
  const names = new Map(projects.map((x) => [x.id, x.name]))
  const usage = new Map<string, number>()
  for (const session of sessions) {
    const label = session.task_id
      ? (names.get(byTask.get(session.task_id) ?? '') ?? t.nav.inbox)
      : t.pomodoro.freeFocus
    usage.set(label, (usage.get(label) ?? 0) + session.duration_min)
  }
  const byDay = new Map<string, number>()
  for (const task of tasks)
    if (task.due_date) byDay.set(task.due_date, (byDay.get(task.due_date) ?? 0) + 1)
  const month = today.slice(0, 7)
  const days = new Date(+today.slice(0, 4), +today.slice(5, 7), 0).getDate()
  const daily = habits.filter((h) => scheduled(p.habits[h.id]?.days, today))
  const heatStart = new Date(+today.slice(0, 4), +today.slice(5, 7) - 1, 1)
  const weeks = Array.from({ length: days }, (_, n) => {
    const day = addDaysISO(n, heatStart)
    const eligible = habits.filter(
      (h) => scheduled(p.habits[h.id]?.days, day) && h.created_at.slice(0, 10) <= day
    )
    const done = eligible.filter((h) => (h.logs[day] ?? 0) >= h.daily_goal).length
    const glyph =
      day > today || !eligible.length
        ? '·'
        : ['□', '░', '▒', '▓', '■'][Math.ceil((4 * done) / eligible.length)]
    return glyph + ((n + heatStart.getDay()) % 7 === 6 ? '\n' : ' ')
  }).join('')
  const events = p.events
    .map((e) => ({ ...e, ...eventDistance(e, today) }))
    .sort((a, b) => Number(b.pin) - Number(a.pin) || Math.abs(a.days) - Math.abs(b.days))
  return {
    tasks: [
      t.nav.tasks,
      tasks
        .slice(0, 6)
        .map((x) => '○  ' + x.title)
        .join('\n') || m('empty'),
    ],
    add: [m('quick'), '+ ' + t.nav.newTask + ' · ' + (project?.name ?? t.nav.inbox)],
    startFocus: [
      t.tasks.startFocusOnTask,
      '▶  ' + useFocusStore.getState().durations.focus + ' ' + t.common.minutesShort,
    ],
    focusLists: [
      t.pomodoro.focus + ' · ' + t.nav.projects,
      [...usage]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([label, n]) => label + ' · ' + n + ' ' + t.common.minutesShort)
        .join('\n') || m('empty'),
    ],
    heatmap: [t.nav.habits + ' · ' + month, '  '.repeat(heatStart.getDay()) + weeks],
    dailyHabits: [
      t.nav.habits + ' · ' + t.common.today,
      daily
        .slice(0, 5)
        .map((h) => h.name + ' · ' + (h.logs[today] ?? 0) + ' / ' + h.daily_goal)
        .join('\n') || m('empty'),
    ],
    coach: [
      m('coach'),
      plans
        .slice(0, 4)
        .map((x) => (x.due_date ?? t.calendar.unscheduled) + '  ' + x.title)
        .join('\n') || t.tasks.emptyListTitle,
    ],
    month: [
      m('month') + ' · ' + month,
      Array.from({ length: days }, (_, n) => {
        const d = String(n + 1).padStart(2, '0')
        return d + (byDay.has(month + '-' + d) ? '•' : ' ') + ((n + 1) % 7 ? ' ' : '\n')
      }).join(''),
    ],
    timeline: [
      m('timeline'),
      tasks
        .filter((x) => x.due_date === today && x.due_time)
        .sort((a, b) => a.due_time!.localeCompare(b.due_time!))
        .slice(0, 5)
        .map((x) => x.due_time + ' · ' + x.title)
        .join('\n') || m('empty'),
    ],
    schedule: [
      t.calendar.week,
      Array.from({ length: 7 }, (_, n) => {
        const day = addDaysISO(n)
        return day.slice(5) + ' · ' + (byDay.get(day) ?? 0)
      }).join('\n'),
    ],
    habits: [t.nav.habits, heat || m('empty')],
    countdown: [
      m('countdown'),
      events
        .slice(0, 5)
        .map((x) => x.title + '  ' + x.days + ' ' + t.common.daysShort)
        .join('\n') || m('empty'),
    ],
    pomodoro: [
      t.nav.pomodoro,
      t.common.today + ' · ' + focusMinutes + ' ' + t.common.minutesShort + ' · ' + sessions.length,
    ],
    matrix: [
      t.nav.matrix,
      'I   ' + grid[0] + '      II   ' + grid[1] + '\nIII  ' + grid[2] + '      IV  ' + grid[3],
    ],
    calendar: [
      t.nav.calendar,
      agenda
        .slice(0, 5)
        .map((x) => x.due_date?.slice(5) + '  ' + (x.due_time ?? '') + ' ' + x.title)
        .join('\n') || m('empty'),
    ],
    analytics: [
      t.nav.analytics,
      t.nav.completed +
        ' · ' +
        all.filter((x) => x.is_completed).length +
        '\n' +
        t.nav.tasks +
        ' · ' +
        tasks.length,
    ],
  }
}
function sync(owner: string) {
  const cloud = useSettingsStore.getState().cloud
  const p = cloud.mobile
  const t = getDictionary(cloud.language),
    m = mobileText(cloud.language)
  const tasks = useTaskStore
    .getState()
    .tasks.filter((x) => !x.is_completed && !p.tasks[x.id]?.skip && !p.tasks[x.id]?.note)
  const now = Date.now()
  const alerts = tasks.flatMap((x) =>
    reminderTimes(x, cloud)
      .filter((at) => at > now)
      .map((at) => ({
        id: x.id,
        at,
        title: p.privacy ? t.notifications.taskReminderTitle : x.title,
        tone: x.priority === 3 ? (p.alarmHigh ?? p.alarm) : p.alarm,
      }))
  )
  if (
    cloud.notificationsEnabled &&
    (cloud.morningDigestEnabled || p.events.some((x) => x.alerts?.length))
  ) {
    for (let n = 0; n < 30; n++) {
      const day = addDaysISO(n)
      alerts.push(...eventAlarms(cloud, day).filter((x) => x.at > now))
      for (const { at, count } of digestsForDay(tasks, cloud, day)) {
        if (at > now)
          alerts.push({
            id: 'digest',
            at,
            tone: p.alarm,
            title: t.notifications.morningDigestBody.replace('{count}', String(count)),
          })
      }
    }
  }
  alerts.push(...deviceReminders(useDeviceAgenda.getState().rows, cloud, now))
  const widgets = Object.fromEntries(
    Object.entries(widgetData()).flatMap(([key, [label, body]]) => [
      [key + 'Label', label],
      [key, body],
    ])
  )
  window.TmsgNative?.postMessage(
    JSON.stringify({
      op: 'sync',
      owner,
      alerts,
      privacy: p.privacy,
      redacted: t.notifications.taskReminderTitle,
      ids: tasks.map((x) => x.id),
      enabled: cloud.notificationsEnabled,
      alarmBuzz: p.alarmBuzz,
      popup: p.popup,
      persist: p.persist,
      actionDone: p.actionDone,
      actionLater: p.actionLater,
      badge: tasks.length,
      sticky: p.sticky && cloud.notificationsEnabled,
      quick: t.nav.newTask,
      done: t.tasks.markComplete,
      later: m('later') + ' · 10 ' + t.common.minutesShort,
      alarm: p.alarm,
      reminders: m('reminders'),
      back: p.confirmExit ? m('warn') : '',
      ...widgets,
    })
  )
}
// Publishing a snapshot also reschedules alarms and refreshes Android widgets.
// Opening a settings page or changing a tab must not trigger that work.
export function subscribeAndroidSnapshot(refresh: () => void) {
  const unsubscribe = [
    useDeviceAgenda.subscribe((s, before) => {
      if (s.rows !== before.rows) refresh()
    }),
    useTaskStore.subscribe((s, before) => {
      if (s.tasks !== before.tasks || s.projects !== before.projects) refresh()
    }),
    useSettingsStore.subscribe((s, before) => {
      if (s.cloud !== before.cloud) refresh()
    }),
    useHabitsStore.subscribe((s, before) => {
      if (s.habits !== before.habits) refresh()
    }),
    useFocusStore.subscribe((s, before) => {
      if (s.focus_sessions !== before.focus_sessions || s.durations !== before.durations) refresh()
    }),
  ]
  return () => unsubscribe.forEach((stop) => stop())
}

export function useAndroid(owner: string | null, ready: boolean) {
  useEffect(() => {
    const native = window.TmsgNative
    if (!native || !ready) return
    if (!owner) {
      native.postMessage(JSON.stringify({ op: 'sync', owner: '', ids: [], alerts: [] }))
      return
    }
    native.onmessage = ({ data }) => {
      const event = JSON.parse(data)
      if (event.action === 'deviceEvents') {
        if (event.owner === owner) receiveAgenda(event)
        return
      }
      if (event.action === 'voice') {
        window.dispatchEvent(new CustomEvent('tmsg-voice', { detail: event }))
        return
      }
      if (event.action === 'appearance') {
        useDeviceAppearance.setState({
          accent: event.accent,
          icon: event.icon,
          pinnable: event.pinnable,
          speech: event.speech,
          secure: event.secure,
          locked: event.locked,
          canFlip: event.canFlip,
        })
        return
      }
      if (event.owner && event.owner !== owner) return
      const ui = useUiStore.getState()
      useSettingsStore.getState().setSettingsOpen(false)
      if (event.action === 'startFocus') {
        const focus = useFocusStore.getState()
        if (!focus.isRunning && !focus.watchStart) {
          if (focus.mode !== 'focus') focus.setMode('focus')
          focus.startTimer()
        }
        event.action = 'pomodoro'
      }
      if (event.action === 'dailyHabits' || event.action === 'heatmap') event.action = 'habits'
      if (event.action === 'focusLists') event.action = 'pomodoro'
      if (['timeline', 'schedule', 'month'].includes(event.action)) {
        useDeviceAppearance.setState({
          calendarView: event.action === 'schedule' ? 'week' : event.action,
        })
        event.action = 'calendar'
      }
      if (['pomodoro', 'analytics', 'matrix', 'calendar'].includes(event.action)) {
        const id = event.action as 'pomodoro' | 'analytics' | 'matrix' | 'calendar'
        if (!useSettingsStore.getState().cloud.enabledModules[id])
          useSettingsStore.getState().toggleModule(id, true)
        ui.setActiveSection(id)
        return
      }
      if (event.action === 'countdown' || event.action === 'habits') {
        if (event.action === 'habits' && !useSettingsStore.getState().cloud.enabledModules.habits)
          useSettingsStore.getState().toggleModule('habits', true)
        ui.setActiveSection(event.action)
        return
      }
      if (event.action === 'coach') {
        useSettingsStore.getState().openSettings('coach')
        return
      }
      const store = useTaskStore.getState()
      if (event.action === 'done') {
        if (store.tasks.some((x) => x.id === event.id && !x.is_completed))
          store.setTaskStatus(event.id, 'done')
        return
      }
      if (event.action === 'widgetAdd') {
        const project = store.projects.find(
          (x) => x.id === useSettingsStore.getState().cloud.mobile.widgetList
        )
        ui.setActiveView(project ? { type: 'project', id: project.id } : { type: 'smart', id: 'inbox' })
        ui.setMobileQuickAddOpen(true)
        return
      }
      ui.setActiveView({ type: 'smart', id: 'all' })
      ui.selectTask(
        event.action === 'task' && store.tasks.some((x) => x.id === event.id) ? event.id : null
      )
      if (event.action === 'add')
        ui.setMobileQuickAddOpen(true, undefined, typeof event.text === 'string' ? event.text : '')
    }
    const read = () => native.postMessage('{"op":"read"}')
    let timer = 0
    const refresh = () => {
      clearTimeout(timer)
      timer = window.setTimeout(() => sync(owner), 200)
    }
    const unsubscribe = subscribeAndroidSnapshot(refresh)
    window.addEventListener('tmsg-intent', read)
    useDeviceAgenda.setState({
      owner,
      rows: [],
      request: '',
      error: false,
      enabled: localStorage.getItem('tmsg-agenda:' + owner) === 'on',
    })
    let lastAgenda = 0
    const foreground = () => {
      if (useDeviceAgenda.getState().enabled && Date.now() - lastAgenda > 60000) {
        lastAgenda = Date.now()
        readAgenda(false)
      }
      native.postMessage('{"op":"appearance"}')
      refresh()
    }
    window.addEventListener('focus', foreground)
    const agendaTimer = window.setInterval(foreground, 3600000)
    foreground()
    read()
    refresh()
    return () => {
      clearInterval(agendaTimer)
      useDeviceAgenda.setState({ rows: [], enabled: false, owner: '', request: '', error: false })
      native.onmessage = null
      clearTimeout(timer)
      unsubscribe()
      window.removeEventListener('tmsg-intent', read)
      window.removeEventListener('focus', foreground)
    }
  }, [owner, ready])
}
