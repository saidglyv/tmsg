import { createFileBackup, restoreFileBackup } from '../attachment-backup'
import { readFiles, saveFiles } from '../idb-storage'
import { previewOccurrences } from '../calendar-preview'
import 'fake-indexeddb/auto'
import { fromVcards } from '../birthdays'
import { focusReport, focusRange } from '../focus-report'
import { asDeviceEvent, deviceReminders } from '../device-agenda'
import { describe, expect, it, vi } from 'vitest'
import { createInitialData } from '@/stores/seed-tasks'
import {
  createDefaultCloudSettings,
  sanitizeCloudSettings,
  useSettingsStore,
} from '@/stores/useSettingsStore'
import { subscribeAndroidSnapshot } from '../android'
import { taskOptions } from '@/stores/mobile'
import { useTaskStore } from '@/stores/useTaskStore'
import { useUndoStore } from '@/stores/useUndoStore'
import { parseSmartTaskInput } from '@/lib/smart-parser'
import { mergeOrganizer, readMobile, arrangeTabs, isShown } from '@/lib/mobile-model'
import { nextCustom, eventDistance, scheduled, streak, templateFrom, report } from '@/lib/organizer'
import { eventAlarms, digestsForDay, reminderTimes } from '@/lib/signals'
import { applyAppearanceToDocument } from '@/lib/theme-engine'
import { getWeekDatesISO } from '@/lib/date-utils'
import { getBestStreak } from '@/lib/habit-utils'
import { calendarUrl, feedChanges } from '@/lib/calendar-feeds'
import {
  fromToDo,
  eventsInRange,
  fromCalendar,
  parseTasksCsv,
  toCalendar,
} from '@/lib/calendar-files'
import { formatTasksCsv } from '@/lib/backup-utils'
import { selectTaskView } from '@/lib/task-domain'
import { idbStorage } from '@/lib/idb-storage'
import { mobileText, mobileKeys } from '@/i18n/mobile'
import { SUPPORTED_LANGUAGES } from '@/i18n'
import { quadrantFor, moveToQuadrant } from '@/lib/eisenhower'

vi.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }))
const cloud = createDefaultCloudSettings('en')
const date = '2026-12-19'
const task = {
  ...createInitialData().tasks[0],
  id: 'x',
  title: 'A, B',
  project_id: null,
  priority: 3 as const,
  tags: ['home'],
  due_date: date,
  due_time: '00:04',
  duration_min: 30,
  is_completed: false,
  completed_at: null,
  recurrence: 'weekly' as const,
}
describe('1.1 data and user preferences', () => {
  it('refreshes Android widgets for changed data but not settings navigation', () => {
    const previous = useSettingsStore.getState()
    const refresh = vi.fn()
    const stop = subscribeAndroidSnapshot(refresh)
    try {
      previous.openSettings('appearance')
      previous.setActiveTab('general')
      previous.setSettingsOpen(false)
      expect(refresh).not.toHaveBeenCalled()
      useSettingsStore.setState({
        cloud: { ...previous.cloud, notificationsEnabled: !previous.cloud.notificationsEnabled },
      })
      expect(refresh).toHaveBeenCalledTimes(1)
    } finally {
      stop()
      useSettingsStore.setState(previous, true)
    }
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('keeps existing settings and sanitizes new fields independently', () => {
    const old = sanitizeCloudSettings({
      fontScale: 'lg',
      language: 'ru',
      enabledModules: { habits: false },
    })
    expect(old.mobile).toEqual(cloud.mobile)
    const next = sanitizeCloudSettings(
      { mobile: { ...old.mobile, font: 21, limit: 22, order: ['tasks', 'tasks'] } },
      old
    )
    expect(next.mobile.font).toBe(21)
    expect(next.mobile.limit).toBe(5)
    expect(next.mobile.order).toEqual(cloud.mobile.order)
    expect(next.enabledModules.habits).toBe(false)
    expect(next.language).toBe('ru')
  })
  it('hydrates a version 1.1 task store without trash and restores a deleted item after reloading', async () => {
    await useTaskStore.persist.rehydrate()
    await idbStorage.setItem(
      'tmsg-tasks-v1',
      JSON.stringify({ version: 0, state: { tasks: [task], projects: [] } })
    )
    await useTaskStore.persist.rehydrate()
    expect(useTaskStore.getState().tasks[0].title).toBe(task.title)
    useTaskStore.getState().deleteTask(task.id)
    await useTaskStore.persist.rehydrate()
    expect(useTaskStore.getState().trash).toHaveLength(1)
    useTaskStore.getState().recover('x')
    expect(useTaskStore.getState().tasks[0]).toMatchObject({ id: 'x', title: 'A, B' })
    useTaskStore.getState().bulkDeleteTasks(['x'])
    useUndoStore.getState().triggerUndo()
    expect(useTaskStore.getState().trash).toHaveLength(0)
    useTaskStore.getState().bulkDeleteTasks(['x'])
    useTaskStore.getState().purge('x')
    useUndoStore.getState().triggerUndo()
    expect(useTaskStore.getState().tasks).toHaveLength(0)
  })
  it('does not complete notes or spawn repeats from them during bulk edits', () => {
    const store = useTaskStore.getState()
    const item = store.addTask({ title: 'Keep', due_date: date, recurrence: 'weekly' })
    const other = store.addTask({ title: 'Finish' })
    taskOptions(item.id, { note: true })
    store.bulkCompleteTasks([item.id, other.id])
    store.toggleTaskComplete(item.id)
    expect(
      useTaskStore
        .getState()
        .tasks.filter((x) => x.title === 'Keep')
        .map((x) => x.status)
    ).toEqual(['todo'])
    expect(useTaskStore.getState().tasks.find((x) => x.id === other.id)?.status).toBe('done')
  })
  it('uses translated controls in all supported languages', () => {
    for (const lang of SUPPORTED_LANGUAGES)
      for (const key of mobileKeys)
        expect(mobileText(lang.code)(key).trim(), lang.code + ' ' + key).toBeTruthy()
  })
})
it('keeps tasks available, reserves a slot for overflow and respects disabled modules', () => {
  const p = readMobile({ limit: 3, hidden: ['tasks', 'settings'], order: ['calendar', 'tasks'] })
  const { primary, overflow } = arrangeTabs(p, { habits: false })
  expect(primary).toEqual(['calendar', 'tasks'])
  expect(overflow).not.toContain('habits')
  expect(overflow).not.toContain('settings')
  expect(isShown('auto', 0)).toBe(false)
  expect(isShown('auto', 1)).toBe(true)
})
it('recognizes a mixed title, preserves URL and honors independent detection controls', () => {
  const raw = 'Прочесть завтра at 6pm #книги https://example.org/tomorrow?q=!2'
  const parsed = parseSmartTaskInput(raw, [], new Date(2026, 11, 19), 'ru', {
    ...cloud.mobile,
    keepDate: true,
  })
  expect(parsed).toMatchObject({
    due_date: '2026-12-20',
    due_time: '18:00',
    tags: ['книги'],
    urls: ['https://example.org/tomorrow?q=!2'],
  })
  expect(parsed.title).toContain('завтра')
  expect(
    parseSmartTaskInput(raw, [], new Date(), 'ru', {
      ...cloud.mobile,
      dateParsing: false,
      tagParsing: false,
    }).title
  ).toBe(raw)
})
it('keeps skipped and completed items out of tomorrow counts and supports tags and saved filters', () => {
  const p = readMobile({
    tasks: { x: { skip: true }, y: { note: true } },
    filters: [{ id: 'f', title: 'F', priority: 2, project: '', tag: 'home' }],
  })
  const tasks = [
    task,
    { ...task, id: 'y', due_date: '2026-12-20' },
    { ...task, id: 'z', is_completed: true },
  ]
  const result = selectTaskView(tasks, { type: 'smart', id: 'tomorrow' }, date, p)
  expect(result.counts).toMatchObject({ skip: 1, tomorrow: 1, all: 1, notes: 1, completed: 1 })
  expect(
    selectTaskView(tasks, { type: 'filter', id: 'f' }, date, p).activeTasks.map((x) => x.id)
  ).toEqual(['y'])
  expect(selectTaskView(tasks, { type: 'tag', id: 'home' }, date, p).activeTasks).toEqual(
    result.activeTasks
  )
})
it('uses weekday sets and stops at an inclusive last date', () => {
  expect(nextCustom(task, { weekdays: [1, 4], interval: 2 }, date)).toBe('2026-12-28')
  expect(nextCustom(task, { weekdays: [1], until: '2026-12-20' }, date)).toBeNull()
  expect(
    nextCustom({ ...task, recurrence: 'monthly', due_date: '2028-01-31' }, { interval: 1 }, date)
  ).toBe('2028-02-29')
})
it('schedules distinct reminders across midnight and observes quiet hours', () => {
  const settings = { ...cloud, mobile: readMobile({ tasks: { x: { reminders: [5, 5, 0] } } }) }
  expect(reminderTimes(task, settings).map((t) => new Date(t).getDate())).toEqual([18, 19])
  expect(reminderTimes(task, { ...settings, quietHoursEnabled: true })).toEqual([])
  expect(reminderTimes(task, { ...settings, mobile: { ...settings.mobile, zone: 'UTC' } })[1]).toBe(
    Date.parse(date + 'T00:04:00Z')
  )
})
it('honors a per-task second reminder over the global setting', () => {
  const times = (global: boolean, local?: boolean) =>
    reminderTimes(task, {
      ...cloud,
      mobile: readMobile({ insist: global, tasks: { x: { insist: local, reminders: [0] } } }),
    })
  expect(times(true, false)).toHaveLength(1)
  expect(times(false, true)[1] - times(false, true)[0]).toBe(300000)
  expect(times(true)).toHaveLength(2)
})
it('repeats P1 alerts without duplicate times or extra alerts for normal priorities', () => {
  const settings = {
    ...cloud,
    mobile: readMobile({ urgentAlarm: true, tasks: { x: { reminders: [0, 5] } } }),
  }
  const times = reminderTimes(task, settings)
  expect(times.map((x) => (x - times[0]) / 60000)).toEqual([0, 1, 3, 5, 6, 8, 10, 15])
  expect(reminderTimes({ ...task, priority: 1 }, settings)).toHaveLength(2)
  expect(reminderTimes(task, { ...settings, notificationsEnabled: false })).toHaveLength(0)
})
it('keeps calendar all-day dates in UTC and device alerts private', () => {
  const item = asDeviceEvent({
    key: 'demo',
    at: Date.UTC(2026, 11, 20),
    title: 'Personal',
    allDay: true,
  })
  expect(item.date).toBe('2026-12-20')
  expect(
    deviceReminders([item], { ...cloud, mobile: readMobile({ privacy: true, allDay: '09:30' }) }, 0)
  ).toMatchObject([{ title: 'tmsg', at: +new Date('2026-12-20T09:30') }])
  expect(deviceReminders([item], { ...cloud, notificationsEnabled: false }, 0)).toHaveLength(0)
})
it('imports folded names and yearless birthdays without contact data or duplicates', () => {
  const raw =
    'BEGIN:VCARD\r\nFN:Jane\r\n  Doe\r\nBDAY;VALUE=date:--0229\r\nTEL:5551234\r\nEND:VCARD\r\n'
  const items = fromVcards(raw + raw, [])
  expect(items).toHaveLength(1)
  expect(items[0]).toMatchObject({
    title: 'Jane Doe',
    kind: 'birthday',
    unknownYear: true,
    repeat: 'yearly',
  })
  expect(JSON.stringify(items)).not.toContain('5551234')
  expect(fromVcards(raw, items)).toEqual([])
})
it('previews future repeats within their range without mutating tasks or shifting month ends', () => {
  const source = { ...task, due_date: '2026-01-31', recurrence: 'monthly' as const }
  const p = readMobile({ tasks: { x: { until: '2026-04-20' } } })
  expect([...previewOccurrences([source], p, '2026-02-01', '2026-06-30').keys()]).toEqual([
    '2026-02-28',
    '2026-03-31',
  ])
  expect(source.due_date).toBe('2026-01-31')
  expect(
    previewOccurrences(
      [source],
      readMobile({ tasks: { x: { fromDone: true } } }),
      date,
      '2027-01-31'
    ).size
  ).toBe(0)
})
it('restores an attachment byte for byte and rejects an orphan before writing anything', async () => {
  const row = useTaskStore.getState().addTask({ title: 'Portable' })
  const original = new Blob([Uint8Array.of(0, 255, 128, 1)], { type: 'image/png' })
  await saveFiles('local', row.id, [{ name: 'имя.png', blob: original }])
  const saved = await createFileBackup()
  await saveFiles('local', row.id, [])
  const bad = JSON.parse(saved)
  bad.attachments.push({ ...bad.attachments[0], id: 'not-a-task' })
  expect(await restoreFileBackup(JSON.stringify(bad), 'merge')).toBe(false)
  expect(await readFiles('local', row.id)).toHaveLength(0)
  expect(await restoreFileBackup(saved, 'merge')).toBe(true)
  expect(await restoreFileBackup(saved, 'merge')).toBe(true)
  const result = await readFiles('local', row.id)
  expect(result).toHaveLength(1)
  expect(new Uint8Array(await result[0].blob.arrayBuffer())).toEqual(Uint8Array.of(0, 255, 128, 1))
})
it('imports Todoist sections, notes and times and Graph To Do tasks with categories', () => {
  const csv =
    'TYPE,CONTENT,PRIORITY,DATE,DURATION\nsection,Errands,,,\ntask,Train,1,2026-12-21 09:30,45\nnote,Platform 2,,,'
  expect(parseTasksCsv(csv, [])).toMatchObject([
    {
      title: 'Train',
      tags: ['Errands'],
      priority: 3,
      due_time: '09:30',
      duration_min: 45,
      description_md: 'Platform 2',
    },
  ])
  const graph = {
    value: [
      {
        title: 'Meeting',
        importance: 'high',
        categories: ['Team'],
        body: { content: 'Week 2' },
        status: 'inProgress',
        dueDateTime: { dateTime: '2026-12-20T10:00:00.0000000' },
      },
    ],
  }
  expect(fromToDo(JSON.stringify(graph))).toMatchObject([
    {
      title: 'Meeting',
      priority: 3,
      status: 'in_progress',
      description_md: 'Week 2',
      due_time: '10:00',
      tags: ['Team'],
    },
  ])
  expect(() => fromToDo('{"tasks":[]}')).toThrow()
})
it('reports changes on subscribed calendars without reporting simple reordering', () => {
  const a = { date, time: '11:00', title: 'A' },
    b = { ...a, title: 'B' },
    c = { ...a, time: '12:00' }
  expect(feedChanges([a, b], [b, a])).toEqual([])
  expect(feedChanges([a, b], [b, c])).toEqual([
    { item: c, removed: false },
    { item: a, removed: true },
  ])
})
it('builds templates with clean checklists and no task activity history', () => {
  const template = templateFrom(
    { ...task, subtasks: [{ id: 's', title: 'Part', is_completed: true }] },
    { note: true, skip: true, history: [] }
  )
  expect(template.subtasks).toEqual(['Part'])
  expect(template.options).toMatchObject({ note: true, skip: false })
  expect(template.options.history).toBeUndefined()
})
it('counts calendar days, clamps yearly anniversaries and returns to leap day', () => {
  const event = {
    id: 'a',
    title: 'Event',
    date: '2024-02-29',
    repeat: 'yearly' as const,
    pin: false,
    anniversary: true,
  }
  expect(eventDistance(event, '2027-02-27')).toEqual({ days: 1, occurrence: '2027-02-28' })
  expect(eventDistance(event, '2028-02-29').days).toBe(0)
  expect(eventDistance({ ...event, repeat: 'none' }, '2024-03-01').days).toBe(-1)
})
it('skips rest days when counting habit streaks and never counts partial goals', () => {
  const h = {
    id: 'h',
    name: 'Read',
    icon: 'book-open' as const,
    color: '#000000',
    daily_goal: 2,
    unit: '',
    order: 0,
    created_at: '',
    logs: { '2026-12-18': 2, '2026-12-21': 2, '2026-12-17': 1 },
  }
  expect(scheduled([1, 5], date)).toBe(false)
  expect(getBestStreak(h, [1, 4, 5])).toEqual(2)
  expect(streak(h, [1, 4, 5], '2026-12-21')).toBe(2)
  expect(report([], [], [h], date).score).toBe(10)
})
it('uses a calendar year across leap day and counts only focus sessions within both bounds', () => {
  expect(focusRange('2024-02-29', 'year')).toEqual({ start: '2023-03-01', end: '2024-02-29' })
  const s = {
    mode: 'focus' as const,
    duration_min: 24,
    task_id: task.id,
    task_title: task.title,
    date,
    id: 'a',
    started_at: date + 'T11:00:00',
    completed_at: date + 'T11:24:00',
  }
  const summary = focusReport(
    [
      s,
      { ...s, mode: 'short_break' },
      { ...s, id: 'b', date: '2026-12-18' },
      { ...s, id: 'c', duration_min: 18, task_id: null, date: '2026-12-16' },
    ],
    [{ ...task, project_id: 'P' }],
    '2026-12-16',
    date
  )!
  expect(summary.ranking).toEqual([
    ['P', 48],
    ['', 18],
  ])
  expect(summary.hours[11]).toEqual(66)
  expect(summary.average).toEqual(16.5)
  expect(summary.bars.map((d) => d.minutes)).toEqual([18, 0, 24, 24])
  expect(focusReport([s], [], date, '2026-12-18')).toBeNull()
  expect(focusReport([s], [], date, date)?.total).toBe(24)
})
it('reports actual completions for the last seven days', () => {
  const r = report(
    [{ ...task, is_completed: true, completed_at: date + 'T12:00:00' }],
    [],
    [],
    date
  )
  expect(r.week).toHaveLength(7)
  expect(r.week[6].done).toBe(1)
  expect(r.badges[0]).toBe(true)
})
it('moves to the intended quadrant with non-default priority boundaries', () => {
  const rules = { urgency: 5, importance: 3 }
  for (const id of ['q1', 'q2', 'q3', 'q4'] as const)
    expect(quadrantFor(moveToQuadrant(task, id, date, rules), date, rules)).toBe(id)
})
it('round trips Unicode, line breaks, timed and all-day events through iCalendar', () => {
  const rows = fromCalendar(
    toCalendar([
      { ...task, description_md: 'План\nA; B' },
      { ...task, id: 'two', due_time: null },
    ])
  )
  expect(rows[0]).toMatchObject({
    title: task.title,
    due_time: '00:04',
    due_date: date,
    duration_min: 30,
    description_md: 'План\nA; B',
    recurrence: 'weekly',
  })
  expect(rows[1]).toMatchObject({ due_time: null, due_date: date })
})
it('reads an exported CSV with embedded punctuation and rejects unknown formats', () => {
  expect(parseTasksCsv(formatTasksCsv([task], []), [])[0]).toMatchObject({
    title: 'A, B',
    priority: 3,
    tags: ['home'],
    due_date: date,
  })
  expect(() => parseTasksCsv('unrelated\na', [])).toThrow()
})

it('lists personal assignments only while they remain open', () => {
  const p = readMobile({ tasks: { x: { assigned: true } } })
  const { activeTasks, counts } = selectTaskView(
    [task, { ...task, id: 'no' }],
    { type: 'smart', id: 'assigned' },
    date,
    p
  )
  expect(counts.assigned).toBe(1)
  expect(activeTasks.map((t) => t.id)).toEqual(['x'])
})
it('expands a public calendar within a bounded interval, skipping exclusions', () => {
  expect(calendarUrl('webcal://calendar.google.com/a.ics')).toBe(
    'https://calendar.google.com/a.ics'
  )
  for (const bad of [
    'http://calendar.google.com/a',
    'https://calendar.google.com.example.com',
    'https://u@calendar.google.com',
  ])
    expect(() => calendarUrl(bad)).toThrow()
  const raw = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    'SUMMARY:Weekly',
    'UID:1',
    'DTSTART;VALUE=DATE:20261219',
    'RRULE:FREQ=WEEKLY;COUNT=4',
    'EXDATE;VALUE=DATE:20261226',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
  expect(eventsInRange(raw, date, '2027-01-08').map((x) => x.date)).toEqual([date, '2027-01-02'])
})

it('uses the chosen first weekday and preserves 1.1 font presets until a slider value is set', () => {
  expect(getWeekDatesISO(date, 'wednesday')[0]).toBe('2026-12-16')
  const root = {
    dataset: {},
    classList: { toggle: vi.fn() },
    style: { setProperty: vi.fn(), fontSize: '' },
  }
  vi.stubGlobal('document', { documentElement: root, querySelector: () => null })
  try {
    applyAppearanceToDocument({ ...cloud, fontScale: 'sm' })
    expect(root.style.fontSize).toBe('14.5px')
    applyAppearanceToDocument({
      ...cloud,
      themeMode: 'amoled',
      mobile: readMobile({ font: 18.5, strike: false }),
    })
    expect(root.style.fontSize).toBe('18.5px')
    expect(root.dataset).toMatchObject({ strike: 'false' })
    expect(root.classList.toggle).toHaveBeenCalledWith('amoled', true)
  } finally {
    vi.unstubAllGlobals()
  }
})

it('computes weekday summaries without counting skipped, overdue or untimed tasks twice', () => {
  const settings = {
    ...cloud,
    morningDigestEnabled: true,
    morningDigestTime: '09:00',
    mobile: readMobile({
      digestDays: [6],
      digestTimes: ['09:00', '18:00'],
      overdue: false,
      untimed: false,
      tasks: { skip: { skip: true } },
    }),
  }
  const tasks = [
    task,
    { ...task, id: 'skip' },
    { ...task, due_date: '2026-12-18' },
    { ...task, due_time: null },
  ]
  expect(digestsForDay(tasks, settings, date).map((x) => x.count)).toEqual([1, 1])
  expect(digestsForDay(tasks, settings, '2026-12-20')).toEqual([])
  expect(
    reminderTimes(task, { ...settings, mobile: { ...settings.mobile, insist: true } })
  ).toHaveLength(2)
})

it('schedules countdown alerts on the correct local dates, including the next year', () => {
  const mobile = readMobile({
    events: [
      {
        title: 'Party',
        id: 'p',
        date: '2022-01-01',
        pin: false,
        repeat: 'yearly',
        anniversary: true,
        alerts: [0, 1],
      },
    ],
  })
  expect(eventAlarms({ ...cloud, mobile }, '2026-12-31')[0].title).toContain('2027-01-01')
  expect(eventAlarms({ ...cloud, mobile }, '2027-01-02')).toHaveLength(0)
})

it('merges mobile documents by ID and retains unrelated data across backup imports', () => {
  const initial = readMobile({
    tasks: { a: { note: true } },
    habits: { h: { archived: true } },
    filters: [{ id: 'x', title: 'first', priority: 0, project: '', tag: '' }],
  })
  const second = readMobile({
    tasks: { b: { assigned: true } },
    filters: [{ id: 'x', title: 'second', priority: 1, project: '', tag: '' }],
  })
  const result = mergeOrganizer(initial, second)
  expect(result.tasks).toMatchObject({ a: { note: true }, b: { assigned: true } })
  expect(result.habits.h.archived).toBe(true)
  expect(result.filters.map((x) => x.title)).toEqual(['second'])
})

it('keeps the WebView and system bar theme aligned with the mobile preview', () => {
  const postMessage = vi.fn()
  const root = { dataset: {}, classList: { toggle: vi.fn() }, style: { setProperty: vi.fn() } }
  vi.stubGlobal('document', { documentElement: root, querySelector: () => null })
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }), TmsgNative: { postMessage } })
  try {
    for (const themeMode of ['light', 'dark', 'amoled', 'system'] as const) {
      applyAppearanceToDocument({ ...cloud, themeMode })
      expect(JSON.parse(postMessage.mock.lastCall![0])).toEqual({
        op: 'surface',
        mode: themeMode === 'system' ? 'dark' : themeMode,
      })
    }
    expect(root.style.setProperty).toHaveBeenCalledWith('--primary', '#4772fa')
  } finally {
    vi.unstubAllGlobals()
  }
})
