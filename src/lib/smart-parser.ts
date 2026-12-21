import { addDaysISO, formatDateISO, getTodayISO, parseISODate } from '@/lib/date-utils'
import type { AppLanguage, ParsedTaskInput, Priority, Project } from '@/types'

const BOUNDARY_START = '(?:^|[\\s,;(\\[])'
const BOUNDARY_END = '(?=$|[\\s,;.!?\\)\\]])'

interface DateWords {
  relative: [string, string, string, string] // today, tomorrow, +2, +7
  inDays: string
  weekdays: string[] // Monday first
  months: string[]
  timePrep: string
  suffix?: string
}

const words: Record<AppLanguage, DateWords> = {
  en: {
    relative: ['today|tod', 'tomorrow|tmrw|tmr', 'day\\s+after\\s+tomorrow', 'next\\s+week'],
    inDays: 'in\\s+(\\d{1,3})\\s+days?',
    weekdays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map(
      (day, i) => {
        const short = ['mon', 'tues|tue', 'wed', 'thurs|thur|thu', 'fri', 'sat', 'sun'][i]
        return '(?:(?:on|next)\\s+)?' + day + '|(?:on|next|by)\\s+(?:' + short + ')'
      }
    ),
    months: [
      'jan|january',
      'feb|february',
      'mar|march',
      'apr|april',
      'may',
      'jun|june',
      'jul|july',
      'aug|august',
      'sep|sept|september',
      'oct|october',
      'nov|november',
      'dec|december',
    ],
    timePrep: 'at',
  },
  ru: {
    relative: ['сегодня', 'завтра', 'послезавтра', 'через\\s+неделю'],
    inDays: 'через\\s+(\\d{1,3})\\s+(?:день|дня|дней)',
    weekdays: [
      'понедельник|пн',
      'вторник|вт',
      'среду|среда|ср',
      'четверг|чт',
      'пятницу|пятница|пт',
      'субботу|суббота|сб',
      'воскресенье|вс',
    ].map((day) => '(?:(?:в|во|на)\\s+)?(?:' + day + ')'),
    months: [
      'января|январь|янв',
      'февраля|февраль|фев',
      'марта|март|мар',
      'апреля|апрель|апр',
      'мая|май',
      'июня|июнь|июн',
      'июля|июль|июл',
      'августа|август|авг',
      'сентября|сентябрь|сен|сент',
      'октября|октябрь|окт',
      'ноября|ноябрь|ноя',
      'декабря|декабрь|дек',
    ],
    timePrep: 'в',
  },
  az: {
    relative: [
      'bu\\s+gün|bugün|bugun',
      'sabah',
      'birigün|birigun|biri\\s+gün',
      'gələn\\s+həftə|gelen\\s+hefte',
    ],
    inDays: '(\\d{1,3})\\s+gün\\s+sonra',
    weekdays: [
      'bazar\\s+ertəsi|bazar\\s+ertesi',
      'çərşənbə\\s+axşamı|cersenbe\\s+axsami',
      'çərşənbə|cersenbe',
      'cümə\\s+axşamı|cume\\s+axsami',
      'cümə|cume',
      'şənbə|senbe',
      'bazar\\s+günü|bazar\\s+gunu|on\\s+bazar',
    ],
    months: [
      'yanvar',
      'fevral',
      'mart',
      'aprel',
      'may',
      'iyun',
      'iyul',
      'avqust',
      'sentyabr',
      'oktyabr',
      'noyabr',
      'dekabr',
    ],
    timePrep: 'saat',
    suffix: "[-'’]?(?:da|də|de)",
  },
  tr: {
    relative: [
      'bugün|bugun',
      'yarın|yarin',
      'öbür\\s+gün|obur\\s+gun|ertesi\\s+gün',
      'gelecek\\s+hafta|haftaya',
    ],
    inDays: '(\\d{1,3})\\s+gün\\s+sonra',
    weekdays: [
      'pazartesi|on\\s+pzt',
      'salı|sali',
      'çarşamba|carsamba',
      'perşembe|persembe',
      'cuma',
      'cumartesi|on\\s+cmt',
      'pazar\\s+günü|pazar\\s+gunu|on\\s+(?:pazar|paz)',
    ],
    months: [
      'ocak',
      'şubat|subat',
      'mart',
      'nisan',
      'mayıs|mayis',
      'haziran',
      'temmuz',
      'ağustos|agustos',
      'eylül|eylul',
      'ekim',
      'kasım|kasim',
      'aralık|aralik',
    ],
    timePrep: 'saat',
    suffix: "[-'’]?(?:da|de|ta|te)",
  },
  fr: {
    relative: [
      "aujourd['’]hui|aujourdhui",
      'demain',
      'après-demain|apres-demain',
      '(?:la\\s+)?semaine\\s+prochaine',
    ],
    inDays: 'dans\\s+(\\d{1,3})\\s+jours?',
    weekdays: ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'].map(
      (day) => '(?:le\\s+)?' + day + '|le\\s+' + day.slice(0, 3)
    ),
    months: [
      'janvier',
      'février|fevrier',
      'mars',
      'avril',
      'mai',
      'juin',
      'juillet',
      'août|aout',
      'septembre',
      'octobre',
      'novembre',
      'décembre|decembre',
    ],
    timePrep: 'à',
  },
  de: {
    relative: ['heute', 'morgen', 'übermorgen|ubermorgen', 'nächste\\s+woche|naechste\\s+woche'],
    inDays: 'in\\s+(\\d{1,3})\\s+tag(?:e|en)?',
    weekdays: ['montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag', 'sonntag'].map(
      (day) => '(?:am\\s+)?' + day
    ),
    months: [
      'januar',
      'februar',
      'märz|marz',
      'april',
      'mai',
      'juni',
      'juli',
      'august',
      'september',
      'oktober',
      'november',
      'dezember',
    ],
    timePrep: 'um',
    suffix: '\\s*uhr',
  },
  es: {
    relative: [
      'hoy',
      'mañana|manana',
      'pasado\\s+mañana|pasado\\s+manana',
      '(?:la\\s+)?(?:próxima|proxima)\\s+semana',
    ],
    inDays: 'en\\s+(\\d{1,3})\\s+d[ií]as?',
    weekdays: [
      'lunes',
      'martes',
      'miércoles|miercoles',
      'jueves',
      'viernes',
      'sábado|sabado',
      'domingo',
    ].map((day) => '(?:el\\s+)?(?:' + day + ')'),
    months: [
      'enero',
      'febrero',
      'marzo',
      'abril',
      'mayo',
      'junio',
      'julio',
      'agosto',
      'septiembre',
      'octubre',
      'noviembre',
      'diciembre',
    ],
    timePrep: 'a\\s+las|a',
  },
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
  now: Date = new Date(),
  language: AppLanguage = 'en',
  prefs?: Pick<
    import('./mobile-model').Mobile,
    'tagParsing' | 'dateParsing' | 'keepDate' | 'keepTags' | 'url'
  >
): ParsedTaskInput {
  const urls: string[] = []
  let working = rawInput.trim().replace(/https?:\/\/[^\s]+/gi, (url) => {
    urls.push(url)
    return '\uE000' + urls.length + '\uE001'
  })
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
    } else if (prefix === '#' && prefs?.tagParsing !== false) {
      if (!tags.includes(lowerName)) {
        tags.push(lowerName)
      }
    } else {
      continue // Preserve unknown @mentions, including a second possible project.
    }
    if (!matchedProj && prefs?.keepTags) continue
    spansToRemove.push({ start: tokenMatch.index, len: tokenMatch[0].length })
  }

  for (let i = spansToRemove.length - 1; i >= 0; i -= 1) {
    working = removeSpan(working, spansToRemove[i].start, spansToRemove[i].len)
  }

  // 2. Extract priority markers (!1 = High P1, !2 = Medium P2, !3 = Low P3, !4/!0 = None P4, !!! = High, !! = Medium)
  const prioRegex = new RegExp(`${BOUNDARY_START}(!([0-4])|!!!|!!)(?=${BOUNDARY_END})`, 'i')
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

  const withDate = working
  const locale = words[language]
  const rules = language === 'en' ? [words.en] : [locale, words.en]
  const preps = rules.map((entry) => entry.timePrep).join('|')
  const timePrepositions = `(?:(?:${preps})\\s+)?`
  const timeSuffixes = locale.suffix ? `(?:${locale.suffix})?` : ''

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

  const time24Regex = new RegExp(
    `${BOUNDARY_START}(${timePrepositions}([01]?\\d|2[0-3])${language === 'fr' ? '[:h]' : ':'}([0-5]\\d)${timeSuffixes})${BOUNDARY_END}`,
    'iu'
  )
  const time24Match = !due_time && time24Regex.exec(working)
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
  if (!due_time && language === 'fr') {
    const frHourRegex = new RegExp(`${BOUNDARY_START}(à\\s+([01]?\\d|2[0-3])h)${BOUNDARY_END}`, 'iu')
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

  // Preposition + bare hour ("в 18", "at 9", "saat 18", "à 18", "um 18", "a las 18")
  if (!due_time) {
    const hourOnlyRegex = new RegExp(
      `${BOUNDARY_START}((?:${preps})\\s+([01]?\\d|2[0-3])${timeSuffixes})${BOUNDARY_END}`,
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

  const relativeRules = [2, 7, 1, 0].map((offsetDays) => ({
    offsetDays,
    pattern: rules.map((entry) => entry.relative[offsetDays === 7 ? 3 : offsetDays]).join('|'),
  }))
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
      `${BOUNDARY_START}(${rules.map((entry) => entry.inDays).join('|')})${BOUNDARY_END}`,
      'iu'
    )
    const inDaysMatch = inDaysRegex.exec(working)
    if (inDaysMatch) {
      const fullToken = inDaysMatch[1]
      const countStr = inDaysMatch[2] ?? inDaysMatch[3]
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
    for (let i = 0; i < 7; i++) {
      const pattern = rules.map((entry) => entry.weekdays[i]).join('|')
      const regex = new RegExp(`${BOUNDARY_START}(${pattern})${BOUNDARY_END}`, 'iu')
      const match = regex.exec(working)
      if (match) {
        const token = match[1]
        due_date = getNextWeekdayISO((i + 1) % 7, now)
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

  if (!due_date) {
    const months = new Map<string, number>()
    for (const rule of rules) {
      rule.months.forEach((aliases, index) => {
        for (const alias of aliases.split('|')) months.set(alias, index)
      })
    }
    const intlMonthNames = [...months.keys()].join('|')
    const connector = language === 'es' ? '(?:de\\s+)?' : ''
    const intlDayMonthRegex = new RegExp(
      `${BOUNDARY_START}((?:(${intlMonthNames})\\s+(0?[1-9]|[12]\\d|3[01]))|(?:(0?[1-9]|[12]\\d|3[01])\\.?\\s+${connector}(${intlMonthNames})))${BOUNDARY_END}`,
      'iu'
    )
    const intlMatch = intlDayMonthRegex.exec(working)
    if (intlMatch) {
      const token = intlMatch[1]
      const monthKey = (intlMatch[2] ?? intlMatch[5] ?? '').toLowerCase()
      const day = Number(intlMatch[3] ?? intlMatch[4])
      const month = months.get(monthKey)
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

  if (prefs && !prefs.dateParsing) {
    due_date = due_time = matchedDateText = matchedTimeText = null
    working = withDate
  } else if (prefs?.keepDate) working = withDate
  const finalTitle =
    working.replace(/\uE000(\d+)\uE001/g, (s, n) => urls[Number(n) - 1] ?? s).trim() || rawInput.trim()

  return {
    title: finalTitle,
    urls: prefs?.url === false ? [] : urls,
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
