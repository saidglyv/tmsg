import { parseISODate } from './date-utils'
import type { Countdown } from './mobile-model'
import { createId } from './utils'

export function fromVcards(input: string, prior: Countdown[]) {
  // Only read display names and birthdays from deliberately selected contacts.
  const seen = new Set(
    prior.filter((e) => e.kind === 'birthday').map((e) => e.title.trim().toLowerCase() + e.date.slice(5))
  )
  const events: Countdown[] = []
  const cards = input.replace(/\r?\n[ \t]/g, '').split(/^BEGIN:VCARD\s*$/im)
  for (const raw of cards.slice(1)) {
    const card = raw.split(/^END:VCARD\s*$/im)[0]
    const value = (field: string) =>
      card.match(new RegExp('^' + field + '(?:;[^:\\r\\n]*)?:(.*)$', 'im'))?.[1]?.trim()
    const title = (value('FN') || value('N')?.split(';').reverse().filter(Boolean).join(' '))
      ?.replace(/\\([,;\\])/g, '$1')
      .replace(/\\n/gi, ' ')
      .slice(0, 256)
    const dob = value('BDAY')?.match(/^(?:(\d{4})-?|--)(\d{2})-?(\d{2})(?:T.*)?$/)
    if (!title || !dob) continue
    const date = [dob[1] ?? '2000', dob[2], dob[3]].join('-')
    const key = title.toLowerCase() + date.slice(5)
    if (!parseISODate(date) || seen.has(key)) continue
    seen.add(key)
    events.push({
      id: createId(),
      title,
      date,
      unknownYear: !dob[1],
      anniversary: false,
      pin: false,
      repeat: 'yearly',
      kind: 'birthday',
      show: true,
    })
  }
  return events
}
