import { addDaysISO, formatDateISO, getTodayISO, parseISODate } from '@/lib/date-utils'
import type { ParsedTaskInput, Priority, Project } from '@/types'

const BOUNDARY_START = '(?:^|[\\s,;(\\[])'
const BOUNDARY_END = '(?=$|[\\s,;.!?\\)\\]])'

const WEEKDAY_PREP_OPT = '(?:(?:в|во|на|on|next|am|le|el)\\s+)?'
const WEEKDAY_PREP_REQ = '(?:в|во|на|on|next|by|am|le|el)\\s+'

const WEEKDAY_TOKENS: ReadonlyArray<{ pattern: string; targetDay: number }> = [
  // Monday (1): EN, RU, AZ, TR, FR, DE, ES
  {
    pattern: `(?:${WEEKDAY_PREP_OPT}(?:понедельник|пн|monday|bazar\\s+ertəsi|bazar\\s+ertesi|pazartesi|lundi|montag|lunes)|${WEEKDAY_PREP_REQ}(?:mon|pzt|lun))`,
    targetDay: 1,
  },
  // Tuesday (2)
  {
    pattern: `(?:${WEEKDAY_PREP_OPT}(?:вторник|вт|tuesday|çərşənbə\\s+axşamı|cersenbe\\s+axsami|salı|sali|mardi|dienstag|martes)|${WEEKDAY_PREP_REQ}(?:tues|tue|mar))`,
    targetDay: 2,
  },
  // Wednesday (3)
  {
    pattern: `(?:${WEEKDAY_PREP_OPT}(?:среду|среда|ср|wednesday|çərşənbə|cersenbe|çarşamba|carsamba|mercredi|mittwoch|miércoles|miercoles)|${WEEKDAY_PREP_REQ}(?:wed|mer))`,
    targetDay: 3,
  },
  // Thursday (4)
  {
    pattern: `(?:${WEEKDAY_PREP_OPT}(?:четверг|чт|thursday|cümə\\s+axşamı|cume\\s+axsami|perşembe|persembe|jeudi|donnerstag|jueves)|${WEEKDAY_PREP_REQ}(?:thurs|thur|thu|jeu))`,
    targetDay: 4,
  },
  // Friday (5)
  {
    pattern: `(?:${WEEKDAY_PREP_OPT}(?:пятницу|пятница|пт|friday|cümə|cume|cuma|vendredi|freitag|viernes)|${WEEKDAY_PREP_REQ}(?:fri|ven))`,
    targetDay: 5,
  },
  // Saturday (6)
  {
    pattern: `(?:${WEEKDAY_PREP_OPT}(?:субботу|суббота|сб|saturday|şənbə|senbe|cumartesi|samedi|samstag|sábado|sabado)|${WEEKDAY_PREP_REQ}(?:sat|cmt|sam))`,
    targetDay: 6,
  },
  // Sunday (0)
  {
    pattern: `(?:${WEEKDAY_PREP_OPT}(?:воскресенье|вс|sunday|bazar\\s+günü|bazar\\s+gunu|pazar\\s+günü|pazar\\s+gunu|dimanche|sonntag|domingo)|${WEEKDAY_PREP_REQ}(?:sun|bazar|pazar|paz|dim))`,
    targetDay: 0,
  },
]

const RU_MONTH_MAP: Record<string, number> = {
  янв: 0,
  января: 0,
  январь: 0,
  фев: 1,
  февраля: 1,
  февраль: 1,
  мар: 2,
  марта: 2,
  март: 2,
  апр: 3,
  апреля: 3,
  апрель: 3,
  май: 4,
  мая: 4,
  июн: 5,
  июня: 5,
  июнь: 5,
  июл: 6,
  июля: 6,
  июль: 6,
  авг: 7,
  августа: 7,
  август: 7,
  сен: 8,
  сент: 8,
  сентября: 8,
  сентябрь: 8,
  окт: 9,
  октября: 9,
  октябрь: 9,
  ноя: 10,
  ноября: 10,
  ноябрь: 10,
  дек: 11,
  декабря: 11,
  декабрь: 11,
}

const INTL_MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  janvier: 0,
  januar: 0,
  enero: 0,
  yanvar: 0,
  ocak: 0,
  feb: 1,
  february: 1,
  février: 1,
  fevrier: 1,
  februar: 1,
  febrero: 1,
  fevral: 1,
  şubat: 1,
  subat: 1,
  mar: 2,
  march: 2,
  mars: 2,
  märz: 2,
  marz: 2,
  marzo: 2,
  mart: 2,
  apr: 3,
  april: 3,
  avril: 3,
  abril: 3,
  aprel: 3,
  nisan: 3,
  may: 4,
  mai: 4,
  mayo: 4,
  mayıs: 4,
  mayis: 4,
  jun: 5,
  june: 5,
  juin: 5,
  juni: 5,
  junio: 5,
  iyun: 5,
  haziran: 5,
  jul: 6,
  july: 6,
  juillet: 6,
  juli: 6,
  julio: 6,
  iyul: 6,
  temmuz: 6,
  aug: 7,
  august: 7,
  août: 7,
  aout: 7,
  agosto: 7,
  avqust: 7,
  ağustos: 7,
  agustos: 7,
  sep: 8,
  sept: 8,
  september: 8,
  septembre: 8,
  septiembre: 8,
  sentyabr: 8,
  eylül: 8,
  eylul: 8,
  oct: 9,
  october: 9,
  octobre: 9,
  oktober: 9,
  octubre: 9,
  oktyabr: 9,
  ekim: 9,
  nov: 10,
  november: 10,
  novembre: 10,
  noviembre: 10,
  noyabr: 10,
  kasım: 10,
  kasim: 10,
  dec: 11,
  december: 11,
  décembre: 11,
  decembre: 11,
  dezember: 11,
  diciembre: 11,
  dekabr: 11,
  aralık: 11,
  aralik: 11,
}

function getNextWeekdayISO(targetDay: number, baseDate: Date): string {
  const currentDay = baseDate.getDay()
  let diff = targetDay - currentDay
  if (diff <= 0) {
    diff += 7
  }
  return addDaysISO(diff, baseDate)
}

function removeSpan(text: string, index: number, length: number): string {
  const before = text.slice(0, index)
  const after = text.slice(index + length)
  return `${before} ${after}`.replace(/\s+/g, ' ').trim()
}

function formatTime(hours: number, minutes: number): string | null {
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

/**
 * Multilingual natural-language task parser supporting EN, RU, AZ, TR, FR, DE, ES.
 * Extracts dates, times, #project / #tags, and !1–!4 priorities on the fly.
 */
export function parseSmartTaskInput(
  rawInput: string,
  projects: ReadonlyArray<Project> = [],
  now: Date = new Date()
): ParsedTaskInput {
  let working = rawInput.trim()
  let due_date: string | null = null
  let due_time: string | null = null
  let priority: Priority | null = null
  let project_id: string | null = null
  let matchedProjectName: string | null = null
  let matchedDateText: string | null = null
  let matchedTimeText: string | null = null
  const tags: string[] = []

  // Build normalized lookup for project matching via #project or @project
  const projectByNormalizedName = new Map<string, Project>()
  for (const proj of projects) {
    const clean = proj.name.trim().toLowerCase()
    if (clean) {
      projectByNormalizedName.set(clean, proj)
      projectByNormalizedName.set(clean.replace(/\s+/g, '-'), proj)
      projectByNormalizedName.set(clean.replace(/\s+/g, '_'), proj)
    }
  }

  // 1. Extract #tags / #project and @project (require at least one Unicode letter so PR/issue refs like #42 stay in title)
  const hashOrAtRegex = /(?:^|\s)([#@])(?=[\p{L}\p{N}_-]*\p{L})([\p{L}\p{N}_-]{1,32})(?=$|\s)/gu
  let tokenMatch: RegExpExecArray | null
  const spansToRemove: Array<{ start: number; len: number }> = []

  while ((tokenMatch = hashOrAtRegex.exec(working)) !== null) {
    const prefix = tokenMatch[1]
    const rawName = tokenMatch[2]
    const lowerName = rawName.toLowerCase()
    const matchedProj = projectByNormalizedName.get(lowerName)

    if (matchedProj && !project_id) {
      project_id = matchedProj.id
      matchedProjectName = matchedProj.name
    } else if (prefix === '#') {
      if (!tags.includes(lowerName)) {
        tags.push(lowerName)
      }
    }
    spansToRemove.push({ start: tokenMatch.index, len: tokenMatch[0].length })
  }

  for (let i = spansToRemove.length - 1; i >= 0; i -= 1) {
    working = removeSpan(working, spansToRemove[i].start, spansToRemove[i].len)
  }

  // 2. Extract priority markers (!1 = High P1, !2 = Medium P2, !3 = Low P3, !4/!0 = None P4, !!! = High, !! = Medium)
  const prioRegex = new RegExp(
    `${BOUNDARY_START}(!([0-4])|!!!|!!)(?=${BOUNDARY_END})`,
    'i'
  )
  const prioMatch = prioRegex.exec(working)
  if (prioMatch) {
    const token = prioMatch[1]
    const num = prioMatch[2]
    if (token === '!!!' || num === '1') priority = 3
    else if (token === '!!' || num === '2') priority = 2
    else if (num === '3') priority = 1
    else if (num === '4' || num === '0') priority = 0

    const tokenStart = prioMatch.index + prioMatch[0].lastIndexOf(token)
    working = removeSpan(working, tokenStart, token.length)
  }

  // 3. Extract time across 7 languages:
  // "в 18:00", "at 18:00", "saat 18:00", "18:00-da", "18:00'de", "à 18:00", "à 18h30", "um 18:00", "a las 18:00"
  const timePrepositions = '(?:(?:в|at|saat|à|a\\s+las|a|um)\\s+)?'
  const timeSuffixes = "(?:[-'’]?(?:da|də|de|ta|te)|\\s*uhr)?"

  const time24Regex = new RegExp(
    `${BOUNDARY_START}(${timePrepositions}([01]?\\d|2[0-3])[:h]([0-5]\\d)${timeSuffixes})${BOUNDARY_END}`,
    'iu'
  )
  const time24Match = time24Regex.exec(working)
  if (time24Match) {
    const fullToken = time24Match[1]
    const formatted = formatTime(Number(time24Match[2]), Number(time24Match[3]))
    if (formatted) {
      due_time = formatted
      matchedTimeText = fullToken.trim()
      const tokenStart = time24Match.index + time24Match[0].indexOf(fullToken)
      working = removeSpan(working, tokenStart, fullToken.length)
    }
  }

  // French "à 18h" (requires preposition so bare durations like "2h" or "8h" stay in the title)
  if (!due_time) {
    const frHourRegex = new RegExp(
      `${BOUNDARY_START}(à\\s+([01]?\\d|2[0-3])h)${BOUNDARY_END}`,
      'iu'
    )
    const frMatch = frHourRegex.exec(working)
    if (frMatch) {
      const fullToken = frMatch[1]
      const formatted = formatTime(Number(frMatch[2]), 0)
      if (formatted) {
        due_time = formatted
        matchedTimeText = fullToken.trim()
        const tokenStart = frMatch.index + frMatch[0].indexOf(fullToken)
        working = removeSpan(working, tokenStart, fullToken.length)
      }
    }
  }

  // 12-hour AM/PM ("at 6:30pm", "10am")
  if (!due_time) {
    const timeAmPmRegex = new RegExp(
      `${BOUNDARY_START}(${timePrepositions}(1[0-2]|0?[1-9])(?::([0-5]\\d))?\\s*(am|pm))${BOUNDARY_END}`,
      'iu'
    )
    const amPmMatch = timeAmPmRegex.exec(working)
    if (amPmMatch) {
      const fullToken = amPmMatch[1]
      let hour = Number(amPmMatch[2])
      const minute = amPmMatch[3] ? Number(amPmMatch[3]) : 0
      const meridiem = amPmMatch[4].toLowerCase()
      if (meridiem === 'pm' && hour < 12) hour += 12
      if (meridiem === 'am' && hour === 12) hour = 0
      const formatted = formatTime(hour, minute)
      if (formatted) {
        due_time = formatted
        matchedTimeText = fullToken.trim()
        const tokenStart = amPmMatch.index + amPmMatch[0].indexOf(fullToken)
        working = removeSpan(working, tokenStart, fullToken.length)
      }
    }
  }

  // Preposition + bare hour ("в 18", "at 9", "saat 18", "à 18", "um 18", "a las 18")
  if (!due_time) {
    const hourOnlyRegex = new RegExp(
      `${BOUNDARY_START}((?:в|at|saat|à|um|a\\s+las)\\s+([01]?\\d|2[0-3])(?:\\s*uhr)?)${BOUNDARY_END}`,
      'iu'
    )
    const hourOnlyMatch = hourOnlyRegex.exec(working)
    if (hourOnlyMatch) {
      const fullToken = hourOnlyMatch[1]
      const formatted = formatTime(Number(hourOnlyMatch[2]), 0)
      if (formatted) {
        due_time = formatted
        matchedTimeText = fullToken.trim()
        const tokenStart = hourOnlyMatch.index + hourOnlyMatch[0].indexOf(fullToken)
        working = removeSpan(working, tokenStart, fullToken.length)
      }
    }
  }

  // 4. Extract date across all 7 languages (EN, RU, AZ, TR, FR, DE, ES)
  const relativeRules: ReadonlyArray<{ pattern: string; offsetDays: number }> = [
    // +2 days (match longer multi-word phrases before +1 day!)
    {
      pattern:
        'послезавтра|day\\s+after\\s+tomorrow|birigün|birigun|biri\\s+gün|öbür\\s+gün|obur\\s+gun|ertesi\\s+gün|après-demain|apres-demain|übermorgen|ubermorgen|pasado\\s+mañana|pasado\\s+manana',
      offsetDays: 2,
    },
    // +7 days
    {
      pattern:
        'через\\s+неделю|next\\s+week|gələn\\s+həftə|gelen\\s+hefte|gelecek\\s+hafta|haftaya|(?:la\\s+)?semaine\\s+prochaine|nächste\\s+woche|naechste\\s+woche|(?:la\\s+)?próxima\\s+semana|(?:la\\s+)?proxima\\s+semana',
      offsetDays: 7,
    },
    // +1 day (Tomorrow)
    {
      pattern:
        'завтра|tomorrow|tmrw|tmr|sabah|yarın|yarin|demain|morgen|mañana|manana',
      offsetDays: 1,
    },
    // 0 days (Today)
    {
      pattern:
        "сегодня|today|tod|bu\\s+gün|bugün|bugun|aujourd['’]hui|aujourdhui|heute|hoy",
      offsetDays: 0,
    },
  ]

  for (const rule of relativeRules) {
    if (due_date) break
    const regex = new RegExp(`${BOUNDARY_START}(${rule.pattern})${BOUNDARY_END}`, 'iu')
    const match = regex.exec(working)
    if (match) {
      const token = match[1]
      due_date = addDaysISO(rule.offsetDays, now)
      matchedDateText = token
      const tokenStart = match.index + match[0].indexOf(token)
      working = removeSpan(working, tokenStart, token.length)
    }
  }

  // 4b. "in N days" across languages
  if (!due_date) {
    const inDaysRegex = new RegExp(
      `${BOUNDARY_START}((?:через\\s+(\\d{1,3})\\s+(?:день|дня|дней))|(?:in\\s+(\\d{1,3})\\s+(?:days?|tagen?))|(?:(\\d{1,3})\\s+gün\\s+sonra)|(?:dans\\s+(\\d{1,3})\\s+jours?)|(?:en\\s+(\\d{1,3})\\s+d[ií]as?))${BOUNDARY_END}`,
      'iu'
    )
    const inDaysMatch = inDaysRegex.exec(working)
    if (inDaysMatch) {
      const fullToken = inDaysMatch[1]
      const countStr =
        inDaysMatch[2] ??
        inDaysMatch[3] ??
        inDaysMatch[4] ??
        inDaysMatch[5] ??
        inDaysMatch[6]
      const count = Number(countStr)
      if (!Number.isNaN(count) && count >= 0) {
        due_date = addDaysISO(count, now)
        matchedDateText = fullToken
        const tokenStart = inDaysMatch.index + inDaysMatch[0].indexOf(fullToken)
        working = removeSpan(working, tokenStart, fullToken.length)
      }
    }
  }

  // 4c. Weekdays (7 languages)
  if (!due_date) {
    for (const item of WEEKDAY_TOKENS) {
      const regex = new RegExp(`${BOUNDARY_START}(${item.pattern})${BOUNDARY_END}`, 'iu')
      const match = regex.exec(working)
      if (match) {
        const token = match[1]
        due_date = getNextWeekdayISO(item.targetDay, now)
        matchedDateText = token
        const tokenStart = match.index + match[0].indexOf(token)
        working = removeSpan(working, tokenStart, token.length)
        break
      }
    }
  }

  // 4d. Explicit ISO YYYY-MM-DD
  if (!due_date) {
    const isoRegex = new RegExp(
      `${BOUNDARY_START}(\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01]))${BOUNDARY_END}`
    )
    const isoMatch = isoRegex.exec(working)
    if (isoMatch && parseISODate(isoMatch[1])) {
      const token = isoMatch[1]
      due_date = token
      matchedDateText = token
      const tokenStart = isoMatch.index + isoMatch[0].indexOf(token)
      working = removeSpan(working, tokenStart, token.length)
    }
  }

  // 4e. Explicit DD.MM or DD.MM.YYYY (avoid semver/IP tokens such as 1.2.3)
  if (!due_date) {
    const dotDateEnd = '(?=$|[\\s,;!?)\\]]|\\.(?!\\d))'
    const dotDateRegex = new RegExp(
      `${BOUNDARY_START}((0?[1-9]|[12]\\d|3[01])\\.(0?[1-9]|1[0-2])(?:\\.(\\d{4}))?)${dotDateEnd}`
    )
    const dotMatch = dotDateRegex.exec(working)
    if (dotMatch) {
      const token = dotMatch[1]
      const day = Number(dotMatch[2])
      const month = Number(dotMatch[3]) - 1
      let year = dotMatch[4] ? Number(dotMatch[4]) : now.getFullYear()
      let candidate = new Date(year, month, day)
      if (!dotMatch[4] && formatDateISO(candidate) < getTodayISO(now)) {
        year += 1
        candidate = new Date(year, month, day)
      }
      if (candidate.getMonth() === month && candidate.getDate() === day) {
        due_date = formatDateISO(candidate)
        matchedDateText = token
        const tokenStart = dotMatch.index + dotMatch[0].indexOf(token)
        working = removeSpan(working, tokenStart, token.length)
      }
    }
  }

  // 4f. Day + Russian month names
  if (!due_date) {
    const ruMonthNames = Object.keys(RU_MONTH_MAP).join('|')
    const ruDayMonthRegex = new RegExp(
      `${BOUNDARY_START}((0?[1-9]|[12]\\d|3[01])\\s+(${ruMonthNames}))${BOUNDARY_END}`,
      'iu'
    )
    const ruMatch = ruDayMonthRegex.exec(working)
    if (ruMatch) {
      const token = ruMatch[1]
      const day = Number(ruMatch[2])
      const month = RU_MONTH_MAP[ruMatch[3].toLowerCase()]
      if (month !== undefined) {
        let year = now.getFullYear()
        let candidate = new Date(year, month, day)
        if (formatDateISO(candidate) < getTodayISO(now)) {
          year += 1
          candidate = new Date(year, month, day)
        }
        if (candidate.getMonth() === month && candidate.getDate() === day) {
          due_date = formatDateISO(candidate)
          matchedDateText = token
          const tokenStart = ruMatch.index + ruMatch[0].indexOf(token)
          working = removeSpan(working, tokenStart, token.length)
        }
      }
    }
  }

  // 4g. Day + International month names (EN, AZ, TR, FR, DE, ES)
  if (!due_date) {
    const intlMonthNames = Object.keys(INTL_MONTH_MAP).join('|')
    const intlDayMonthRegex = new RegExp(
      `${BOUNDARY_START}((?:(${intlMonthNames})\\s+(0?[1-9]|[12]\\d|3[01]))|(?:(0?[1-9]|[12]\\d|3[01])\\.?\\s+(?:de\\s+)?(${intlMonthNames})))${BOUNDARY_END}`,
      'iu'
    )
    const intlMatch = intlDayMonthRegex.exec(working)
    if (intlMatch) {
      const token = intlMatch[1]
      const monthKey = (intlMatch[2] ?? intlMatch[5] ?? '').toLowerCase()
      const day = Number(intlMatch[3] ?? intlMatch[4])
      const month = INTL_MONTH_MAP[monthKey]
      if (month !== undefined) {
        let year = now.getFullYear()
        let candidate = new Date(year, month, day)
        if (formatDateISO(candidate) < getTodayISO(now)) {
          year += 1
          candidate = new Date(year, month, day)
        }
        if (candidate.getMonth() === month && candidate.getDate() === day) {
          due_date = formatDateISO(candidate)
          matchedDateText = token
          const tokenStart = intlMatch.index + intlMatch[0].indexOf(token)
          working = removeSpan(working, tokenStart, token.length)
        }
      }
    }
  }

  if (due_time && !due_date) {
    due_date = getTodayISO(now)
  }

  const finalTitle = working.trim() || rawInput.trim()

  return {
    title: finalTitle,
    due_date,
    due_time,
    priority,
    project_id,
    matchedProjectName,
    tags,
    matchedDateText,
    matchedTimeText,
  }
}
