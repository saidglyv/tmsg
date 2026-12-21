import { z } from 'zod'

export const tabs = [
  'tasks',
  'calendar',
  'pomodoro',
  'habits',
  'matrix',
  'analytics',
  'countdown',
  'settings',
  'search',
] as const
export type Tab = (typeof tabs)[number]
export const actions = [
  'done',
  'tomorrow',
  'delete',
  'pin',
  'details',
  'skip',
  'move',
  'date',
  'none',
] as const
export const smartLists = [
  'all',
  'today',
  'tomorrow',
  'next7',
  'inbox',
  'assigned',
  'notes',
  'completed',
  'skip',
  'trash',
] as const
const day = z.iso.date()
const text = z.string().max(4096)
const id = z
  .string()
  .min(1)
  .max(256)
  .refine((v) => !Object.hasOwn(Object.prototype, v))
const weekdays = z.array(z.int().min(0).max(6)).max(7)
const minutes = z.int().min(0).max(525600)
const options = z.object({
  assigned: z.boolean().optional(),
  parent: id.optional(),
  fromDone: z.boolean().optional(),
  note: z.boolean().optional(),
  skip: z.boolean().optional(),
  pin: z.boolean().optional(),
  insist: z.boolean().optional(),
  reminders: z.array(minutes).max(12).optional(),
  zone: z
    .string()
    .max(64)
    .refine((value) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: value })
        return true
      } catch {
        return false
      }
    })
    .optional(),
  interval: z.int().min(1).max(365).optional(),
  weekdays: weekdays.optional(),
  until: day.optional(),
  history: z
    .array(z.object({ at: z.iso.datetime(), fields: z.array(z.string().max(40)) }))
    .max(50)
    .optional(),
})
const template = z.object({
  id,
  title: text,
  description_md: z.string(),
  project_id: id.nullable(),
  tags: z.array(text),
  priority: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  duration_min: minutes.nullable(),
  due_time: z.string().nullable(),
  recurrence: z.enum(['daily', 'weekly', 'monthly', 'yearly', 'weekdays']).nullable(),
  subtasks: z.array(text),
  options,
})
const event = z.object({
  id,
  title: text,
  unknownYear: z.boolean().optional(),
  date: day,
  kind: z.enum(['birthday', 'holiday', 'anniversary', 'countdown']).optional(),
  show: z.boolean().optional(),
  alerts: z.array(z.int().min(0).max(366)).max(12).optional(),
  repeat: z.enum(['none', 'monthly', 'yearly', 'weekly']),
  pin: z.boolean(),
  anniversary: z.boolean(),
})
const habit = z.object({
  section: text.optional(),
  tone: z.int().min(0).max(4).optional(),
  subtitle: text.optional(),
  days: weekdays.optional(),
  archived: z.boolean().optional(),
  journal: z.record(day, z.object({ mood: z.number(), note: text })).optional(),
})
const filter = z.object({ id, title: text, tag: text, project: z.string(), priority: z.number() })
const swipe = z.enum(actions)
const mobileSchema = z.object({
  order: z
    .array(z.enum(tabs))
    .transform((v) => [...new Set([...v, ...tabs])])
    .default([...tabs]),
  hidden: z
    .array(z.enum(tabs))
    .transform((v) => v.filter((x) => x !== 'tasks') as Tab[])
    .default(['search']),
  secondary: z
    .enum([
      'chinese',
      'hebrew',
      'islamic',
      'islamic-civil',
      'islamic-umalqura',
      'indian',
      'persian',
      'buddhist',
      'japanese',
    ])
    .optional(),
  widgetList: id.optional(),
  systemAccent: z.boolean().default(false),
  backdrop: z.enum(['plain', 'spring', 'autumn', 'city', 'photo']).default('plain'),
  pictureVersion: z.number().optional(),
  limit: z.int().min(3).max(6).default(5),
  visibility: z.record(id, z.enum(['show', 'hide', 'auto'])).default({}),
  font: z.number().min(13).max(21).optional(),
  page: z.boolean().default(false),
  ignoreNotes: z.boolean().default(false),
  allDay: z.iso.time({ precision: -1 }).optional(),
  pins: z.array(id).default([]),
  strike: z.boolean().default(true),
  colors: z.boolean().default(true),
  weekNo: z.boolean().default(false),
  digestTimes: z
    .array(z.iso.time({ precision: -1 }))
    .max(5)
    .default([]),
  digestDays: weekdays.default([0, 1, 2, 3, 4, 5, 6]),
  overdue: z.boolean().default(true),
  untimed: z.boolean().default(true),
  privacy: z.boolean().default(false),
  persist: z.boolean().default(false),
  alarmBuzz: z.boolean().default(true),
  insist: z.boolean().default(false),
  popup: z.boolean().default(true),
  urgentAlarm: z.boolean().default(false),
  alarmHigh: z.int().min(0).max(4).optional(),
  actionDone: z.boolean().default(true),
  actionLater: z.boolean().default(true),
  confirmExit: z.boolean().default(false),
  buzz: z.boolean().default(true),
  sticky: z.boolean().default(false),
  tone: z.int().min(0).max(4).default(1),
  alarm: z.int().min(0).max(4).default(1),
  floating: z.boolean().default(false),
  flip: z.boolean().default(false),
  restAfter: z.int().min(0).max(720).default(0),
  shareTimer: z.boolean().default(false),
  liveTimer: z
    .object({
      source: id,
      finish: z.number(),
      task: id.nullable(),
      mode: z.enum(['focus', 'short_break', 'long_break']),
    })
    .optional(),
  strict: z.boolean().default(false),
  dateParsing: z.boolean().default(true),
  tagParsing: z.boolean().default(true),
  keepDate: z.boolean().default(false),
  keepTags: z.boolean().default(false),
  url: z.boolean().default(true),
  overdueBottom: z.boolean().default(false),
  middleLeft: swipe.default('move'),
  left: swipe.default('tomorrow'),
  right: swipe.default('done'),
  farLeft: swipe.default('delete'),
  farRight: swipe.default('pin'),
  matrixIntro: z.boolean().default(true),
  urgency: z.int().min(0).max(30).default(2),
  importance: z.int().min(1).max(3).default(2),
  views: z
    .record(
      z.string().max(4200),
      z.object({
        scene: z.enum(['plain', 'city', 'spring', 'autumn']).optional(),
        details: z.boolean().optional(),
        done: z.boolean().optional(),
        group: z.string().max(32).optional(),
        sort: z.enum(['order','title','due_date','priority','tags','created_at','updated_at','project_id']).optional(),
        desc: z.boolean().optional(),
        sections: z.array(z.object({ id, title: text, items: z.array(id) })).optional(),
      })
    )
    .default({}),
  layouts: z.record(id, z.enum(['list', 'kanban', 'timeline'])).default({}),
  projects: z.record(id, text).default({}),
  filters: z.array(filter).default([]),
  tags: z.array(text).default([]),
  timers: z
    .array(
      z.object({
        id,
        title: text,
        minutes: z.int().min(1).max(120),
        mode: z.enum(['focus', 'short_break', 'long_break']),
        icon: z.enum(['timer', 'coffee', 'book']),
      })
    )
    .default([]),
  templates: z.array(template).default([]),
  events: z.array(event).default([]),
  tasks: z.record(id, options).default({}),
  habits: z.record(id, habit).default({}),
  sessions: z.record(id, z.object({ note: text, rating: z.int().min(0).max(5) })).default({}),
  defaultTags: z.array(text).default([]),
  bottom: z.boolean().default(false),
  quick: z.boolean().default(true),
  calendarDetails: z.boolean().default(false),
  calendarRepeats: z.boolean().default(false),
  calendarChecks: z.boolean().default(false),
  calendarFocus: z.boolean().default(false),
  calendarColors: z.enum(['priority', 'accent', 'project']).default('project'),
  calendarZone: z
    .string()
    .max(64)
    .refine((v) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: v })
        return true
      } catch {
        return false
      }
    })
    .optional(),
  showHabits: z.boolean().default(true),
  showDone: z.boolean().default(false),
  zone: z.string().optional(),
})
export type Mobile = z.infer<typeof mobileSchema>
export type TaskOptions = z.infer<typeof options>
export type Countdown = z.infer<typeof event>
export type Template = z.infer<typeof template>
export function readMobile(value: unknown, base?: Mobile): Mobile {
  if (value === undefined && base) return base
  const parsed = mobileSchema.safeParse(value)
  if (parsed.success) return parsed.data
  if (!value || typeof value !== 'object') return base ?? mobileSchema.parse({})
  // Recover independent preferences even when another field was written by a newer client.
  const result = { ...(base ?? mobileSchema.parse({})) }
  for (const [key, schema] of Object.entries(mobileSchema.shape)) {
    if (Object.hasOwn(value, key)) {
      const field = schema.safeParse(Reflect.get(value, key))
      if (field.success) Object.assign(result, { [key]: field.data })
    }
  }
  return result
}
export function arrangeTabs(m: Mobile, enabled: Record<string, boolean>) {
  const visible = m.order.filter(
    (id) => id === 'tasks' || (!m.hidden.includes(id) && enabled[id] !== false)
  )
  const split = visible.length > m.limit ? m.limit - 1 : visible.length
  return { primary: visible.slice(0, split), overflow: visible.slice(split) }
}
export function isShown(mode: string | undefined, count: number) {
  return mode !== 'hide' && (mode !== 'auto' || count > 0)
}

// Use only during explicit imports or the first adoption of a local workspace.
// Ordinary remote updates must still be able to remove a template or event.
export function mergeOrganizer(current: Mobile, incoming: Mobile): Mobile {
  const byId = <T extends { id: string }>(base: T[], next: T[]) => [
    ...new Map([...base, ...next].map((item) => [item.id, item])).values(),
  ]
  return {
    ...incoming,
    tasks: { ...current.tasks, ...incoming.tasks },
    habits: { ...current.habits, ...incoming.habits },
    sessions: { ...current.sessions, ...incoming.sessions },
    projects: { ...current.projects, ...incoming.projects },
    views: { ...current.views, ...incoming.views },
    layouts: { ...current.layouts, ...incoming.layouts },
    visibility: { ...current.visibility, ...incoming.visibility },
    tags: [...new Set([...current.tags, ...incoming.tags])],
    pins: [...new Set([...current.pins, ...incoming.pins])],
    events: byId(current.events, incoming.events),
    timers: byId(current.timers, incoming.timers),
    filters: byId(current.filters, incoming.filters),
    templates: byId(current.templates, incoming.templates),
  }
}
