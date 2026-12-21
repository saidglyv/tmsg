import { isPlainRecord } from './domain-validators'
import ICAL from 'ical.js'
import Papa from 'papaparse'
import { formatDateISO, parseISODate, timeStringToMinutes } from './date-utils'
import { normalizeRecurrence } from './domain-validators'
import type { CreateTaskInput } from '@/stores/useTaskStore'
import type { Task, Project, Priority } from '@/types'

export function toCalendar(tasks: Task[], now = new Date()) {
  const cal = new ICAL.Component('vcalendar')
  cal.addPropertyWithValue('version', '2.0')
  cal.addPropertyWithValue('prodid', '-//tmsg//Planner//EN')
  for (const t of tasks) {
    if (!t.due_date || !parseISODate(t.due_date)) continue
    const event = new ICAL.Component('vevent')
    const start = ICAL.Time.fromString(t.due_date + (t.due_time ? 'T' + t.due_time + ':00' : ''), null)
    event.addPropertyWithValue('dtstart', start)
    event.addPropertyWithValue('dtstamp', ICAL.Time.fromJSDate(now, true))
    event.addPropertyWithValue('uid', t.id + '@tmsg')
    event.addPropertyWithValue('summary', t.title)
    if (t.description_md) event.addPropertyWithValue('description', t.description_md)
    if (t.duration_min && t.due_time)
      event.addPropertyWithValue('duration', ICAL.Duration.fromSeconds(t.duration_min * 60))
    if (t.recurrence && !t.is_completed)
      event.addPropertyWithValue(
        'rrule',
        ICAL.Recur.fromString(
          'FREQ=' +
            (t.recurrence === 'weekdays' ? 'WEEKLY;BYDAY=MO,TU,WE,TH,FR' : t.recurrence.toUpperCase())
        )
      )
    cal.addSubcomponent(event)
  }
  return cal.toString() + '\r\n'
}

export function fromCalendar(text: string): CreateTaskInput[] {
  const cal = new ICAL.Component(ICAL.parse(text))
  if (cal.name !== 'vcalendar') throw Error('Calendar')
  const tasks: CreateTaskInput[] = []
  for (const component of cal.getAllSubcomponents('vevent')) {
    if (component.getFirstPropertyValue('status') === 'CANCELLED') continue
    const event = new ICAL.Event(component)
    const start = event.startDate
    if (!event.summary?.trim() || !start) continue
    const local = start.toJSDate()
    const date = start.isDate ? start.toString() : formatDateISO(local)
    if (!parseISODate(date)) continue
    const rule = component.getFirstPropertyValue('rrule')?.toString()
    const recurrence =
      rule === 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'
        ? 'weekdays'
        : normalizeRecurrence(rule?.match(/^FREQ=(\w+)$/)?.[1].toLowerCase())
    const duration = start.isDate ? null : event.duration?.toSeconds()
    tasks.push({
      title: event.summary,
      description_md: event.description ?? '',
      due_date: date,
      due_time: start.isDate ? null : local.toTimeString().slice(0, 5),
      duration_min: duration ? Math.max(1, Math.round(duration / 60)) : null,
      recurrence,
    })
  }
  return tasks
}
function externalDate(value: string) {
  const match = value
    .trim()
    .match(/^(\d{4}-\d\d-\d\d)(?:[ T](\d\d:\d\d)(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?)?$/)
  const due_date = match && parseISODate(match[1]) ? match[1] : null
  const due_time = due_date && match?.[2] && timeStringToMinutes(match[2]) !== null ? match[2] : null
  return { due_date, due_time, unparsed: value && !due_date ? value : '' }
}

export function fromToDo(text: string): CreateTaskInput[] {
  const json: unknown = JSON.parse(text)
  const list = Array.isArray(json) ? json : isPlainRecord(json) ? json.value : null
  if (!Array.isArray(list)) throw Error('Microsoft To Do')
  return list.map((item) => {
    if (!isPlainRecord(item) || typeof item.title !== 'string' || !item.title.trim())
      throw Error('todoTask')
    const body =
      isPlainRecord(item.body) && typeof item.body.content === 'string' ? item.body.content : ''
    const date =
      isPlainRecord(item.dueDateTime) && typeof item.dueDateTime.dateTime === 'string'
        ? item.dueDateTime.dateTime
        : ''
    const { due_date, due_time, unparsed } = externalDate(date)
    const tags = Array.isArray(item.categories)
      ? item.categories.filter((x): x is string => typeof x === 'string')
      : []
    const pattern =
      isPlainRecord(item.recurrence) && isPlainRecord(item.recurrence.pattern)
        ? item.recurrence.pattern
        : null
    const recurrence = pattern && pattern.interval === 1 ? normalizeRecurrence(pattern.type) : null
    return {
      title: item.title.trim(),
      tags,
      due_date,
      due_time,
      recurrence,
      description_md: [body, unparsed, pattern && !recurrence ? JSON.stringify(pattern) : '']
        .filter(Boolean)
        .join('\n'),
      status:
        item.status === 'completed' ? 'done' : item.status === 'inProgress' ? 'in_progress' : 'todo',
      priority: item.importance === 'high' ? 3 : item.importance === 'low' ? 1 : 0,
    }
  })
}
function fromTodoist(data: Record<string, string>[]) {
  const result: CreateTaskInput[] = []
  let section = ''
  for (const row of data) {
    if (row.type === 'section') {
      section = row.content.trim()
      continue
    }
    if (row.type === 'note' && result.length) {
      const task = result[result.length - 1]
      task.description_md = [task.description_md, row.content].filter(Boolean).join('\n\n')
      continue
    }
    if (row.type !== 'task' || !row.content?.trim()) continue
    const { due_date, due_time, unparsed } = externalDate(row.date ?? '')
    const duration = Number(row.duration)
    result.push({
      title: row.content.trim(),
      priority: ({ '1': 3, '2': 2, '3': 1, '4': 0 } as Record<string, Priority>)[row.priority] ?? 0,
      description_md: [row.description, unparsed].filter(Boolean).join('\n'),
      tags: section ? [section] : [],
      due_date,
      due_time,
      duration_min: Number.isSafeInteger(duration) && duration > 0 ? duration : null,
    })
  }
  return result
}
export function parseTasksCsv(text: string, projects: Project[]): CreateTaskInput[] {
  const data = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    delimiter: ',',
    transformHeader: (s) => s.trim().toLowerCase(),
  })
  if (data.errors.length) throw Error('CSV')
  if (data.meta.fields?.includes('type') && data.meta.fields.includes('content'))
    return fromTodoist(data.data)
  if (!data.meta.fields?.includes('title')) throw Error('CSV')
  return data.data
    .filter((row) => row.title?.trim())
    .map((row) => {
      const priority = Number(row.priority?.replace(/^P/, ''))
      return {
        title: row.title.replace(/^'(?=[=+@-])/, ''),
        priority: (priority >= 1 && priority <= 4 && Number.isInteger(priority)
          ? 4 - priority
          : 0) as Priority,
        tags: row.tags?.split(';').filter(Boolean) ?? [],
        project_id: projects.find((p) => p.name === row.project)?.id ?? null,
        due_date: parseISODate(row.due_date) ? row.due_date : null,
        due_time: timeStringToMinutes(row.due_time ?? null) !== null ? row.due_time : null,
        duration_min:
          +row.duration_min > 0 && Number.isSafeInteger(+row.duration_min) ? +row.duration_min : null,
        status:
          row.is_completed === 'true' ? 'done' : row.status === 'in_progress' ? 'in_progress' : 'todo',
        recurrence: normalizeRecurrence(row.recurrence),
      }
    })
}

export function eventsInRange(raw: string, startDay: string, endDay: string) {
  const cal = new ICAL.Component(ICAL.parse(raw))
  if (cal.name !== 'vcalendar') throw Error('Calendar')
  const events: { title: string; date: string; time: string }[] = []
  const components = cal.getAllSubcomponents('vevent')
  const exceptions = components
    .filter((c) => c.hasProperty('recurrence-id'))
    .map((c) => new ICAL.Event(c))
  let budget = 50000
  for (const c of components) {
    if (c.hasProperty('recurrence-id') || c.getFirstPropertyValue('status') === 'CANCELLED') continue
    const event = new ICAL.Event(c, {
      exceptions: exceptions.filter((e) => e.uid === c.getFirstPropertyValue('uid')),
    })
    if (!event.summary || !event.startDate) continue
    const rule = c.getFirstPropertyValue('rrule')
    if (
      rule &&
      (!(rule instanceof ICAL.Recur) || !['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(rule.freq))
    )
      continue
    const iter = event.iterator()
    for (;;) {
      if (--budget < 0) throw Error('Too many occurrences')
      const next = iter.next()
      if (!next) break
      const item = event.getOccurrenceDetails(next)
      const js = item.startDate.toJSDate()
      const date = formatDateISO(js)
      if (date > endDay) break
      if (date >= startDay && item.item.component.getFirstPropertyValue('status') !== 'CANCELLED') {
        events.push({
          date,
          time: item.startDate.isDate ? '' : js.toTimeString().slice(0, 5),
          title: item.item.summary.slice(0, 300),
        })
      }
      if (!event.isRecurring()) break
    }
  }
  return events.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
}
