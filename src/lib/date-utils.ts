import { getBcp47Locale, getDictionary } from '@/i18n'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { AppLanguage, DateFormat, Recurrence, TimeFormat, WeekStart } from '@/types'

export function formatDateISO(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getTodayISO(baseDate: Date = new Date()): string {
  return formatDateISO(baseDate)
}

export function addDaysISO(days: number, baseDate: Date = new Date()): string {
  const next = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate())
  next.setDate(next.getDate() + days)
  return formatDateISO(next)
}

export function parseISODate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }
  return date
}

function addMonthsClampedISO(monthsToAdd: number, base: Date): string {
  const totalMonths = base.getFullYear() * 12 + base.getMonth() + monthsToAdd
  const targetYear = Math.floor(totalMonths / 12)
  const targetMonth = ((totalMonths % 12) + 12) % 12
  const lastDayOfTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate()
  const clampedDay = Math.min(base.getDate(), lastDayOfTargetMonth)
  return formatDateISO(new Date(targetYear, targetMonth, clampedDay))
}

export function computeNextRecurrenceDateISO(
  currentDueDate: string | null,
  recurrence: Exclude<Recurrence, null>,
  referenceToday: Date = new Date()
): string {
  const todayISO = getTodayISO(referenceToday)
  const baseISO = currentDueDate && currentDueDate >= todayISO ? currentDueDate : todayISO
  const base = parseISODate(baseISO) ?? referenceToday

  if (recurrence === 'daily') {
    return addDaysISO(1, base)
  }

  if (recurrence === 'weekdays') {
    let offset = 1
    while (offset <= 7) {
      const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset)
      const dow = candidate.getDay()
      if (dow >= 1 && dow <= 5) {
        return formatDateISO(candidate)
      }
      offset += 1
    }
    return addDaysISO(1, base)
  }

  if (recurrence === 'weekly') {
    return addDaysISO(7, base)
  }

  if (recurrence === 'monthly') {
    return addMonthsClampedISO(1, base)
  }

  return addMonthsClampedISO(12, base)
}

export function isOverdue(dueDate: string | null, dueTime: string | null = null): boolean {
  if (!dueDate) return false
  const now = new Date()
  const today = getTodayISO(now)
  if (dueDate < today) return true
  if (dueDate > today) return false
  if (!dueTime) return false
  const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  return dueTime < nowTime
}

export function isToday(dueDate: string | null): boolean {
  if (!dueDate) return false
  return dueDate === getTodayISO()
}

export function isWithinNext7Days(dueDate: string | null): boolean {
  if (!dueDate) return false
  const today = getTodayISO()
  const in7 = addDaysISO(6)
  return dueDate >= today && dueDate <= in7
}

export function formatDateByPattern(iso: string, pattern?: DateFormat): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return iso
  const [, yyyy, mm, dd] = match
  const fmt = pattern ?? useSettingsStore.getState().cloud.dateFormat
  if (fmt === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`
  if (fmt === 'YYYY-MM-DD') return `${yyyy}-${mm}-${dd}`
  return `${dd}.${mm}.${yyyy}`
}

export function formatTimeDisplay(time24: string | null, timeFormat?: TimeFormat): string {
  if (!time24) return ''
  const fmt = timeFormat ?? useSettingsStore.getState().cloud.timeFormat
  if (fmt === '24h') return time24
  const match = /^(\d{1,2}):(\d{2})$/.exec(time24)
  if (!match) return time24
  const h = Number(match[1])
  const m = match[2]
  const period = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${m} ${period}`
}

export function formatHumanDate(
  iso: string | null,
  lang?: AppLanguage
): string {
  if (!iso) return ''
  const activeLang = lang ?? useSettingsStore.getState().cloud.language
  const dict = getDictionary(activeLang)
  const locale = getBcp47Locale(activeLang)

  const today = getTodayISO()
  const tomorrow = addDaysISO(1)
  const yesterday = addDaysISO(-1)

  if (iso === today) return dict.common.today
  if (iso === tomorrow) return dict.common.tomorrow
  if (iso === yesterday) return dict.common.yesterday

  const date = parseISODate(iso)
  if (!date) return iso

  const currentYear = new Date().getFullYear()
  try {
    if (date.getFullYear() !== currentYear) {
      return formatDateByPattern(iso)
    }
    return new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(date)
  } catch {
    return formatDateByPattern(iso)
  }
}

export function formatDuration(minutes: number | null, lang?: AppLanguage): string {
  if (!minutes || minutes <= 0) return ''
  const activeLang = lang ?? useSettingsStore.getState().cloud.language
  const dict = getDictionary(activeLang)
  const hUnit = dict.common.hoursShort
  const mUnit = dict.common.minutesShort

  if (minutes < 60) return `${minutes} ${mUnit}`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h} ${hUnit}` : `${h} ${hUnit} ${m} ${mUnit}`
}

export function getStartOfWeekISO(dateISO: string, weekStart?: WeekStart): string {
  const date = parseISODate(dateISO) ?? new Date()
  const start = weekStart ?? useSettingsStore.getState().cloud.weekStart
  const day = date.getDay() // 0 = Sun, 1 = Mon ... 6 = Sat
  if (start === 'sunday') {
    return addDaysISO(-day, date)
  }
  const diffToMonday = day === 0 ? -6 : 1 - day
  return addDaysISO(diffToMonday, date)
}

export function getWeekDatesISO(anchorDateISO: string, weekStart?: WeekStart): string[] {
  const startISO = getStartOfWeekISO(anchorDateISO, weekStart)
  const startDate = parseISODate(startISO) ?? new Date()
  return Array.from({ length: 7 }, (_, i) => addDaysISO(i, startDate))
}

export function timeStringToMinutes(time: string | null): number | null {
  if (!time) return null
  const match = /^(\d{1,2}):(\d{2})$/.exec(time)
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  if (h < 0 || h > 23 || m < 0 || m > 59) return null
  return h * 60 + m
}

export function minutesToTimeString(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)))
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function formatShortWeekdayAndDay(
  iso: string,
  lang?: AppLanguage
): { weekday: string; day: number; month: string } {
  const date = parseISODate(iso) ?? new Date()
  const activeLang = lang ?? useSettingsStore.getState().cloud.language
  const locale = getBcp47Locale(activeLang)
  try {
    const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date)
    const month = new Intl.DateTimeFormat(locale, { month: 'short' }).format(date)
    return { weekday, day: date.getDate(), month }
  } catch {
    return { weekday: '', day: date.getDate(), month: '' }
  }
}

export function formatTimerClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds))
  const m = Math.floor(clamped / 60)
  const s = clamped % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function isWithinQuietHours(
  now: Date,
  enabled: boolean,
  startHHMM: string,
  endHHMM: string
): boolean {
  if (!enabled) return false
  const startMin = timeStringToMinutes(startHHMM)
  const endMin = timeStringToMinutes(endHHMM)
  if (startMin === null || endMin === null) return false
  const currentMin = now.getHours() * 60 + now.getMinutes()

  if (startMin === endMin) return false
  if (startMin < endMin) {
    // Same-day window, e.g. 13:00 -> 15:00
    return currentMin >= startMin && currentMin < endMin
  }
  // Overnight window, e.g. 23:00 -> 08:00
  return currentMin >= startMin || currentMin < endMin
}
