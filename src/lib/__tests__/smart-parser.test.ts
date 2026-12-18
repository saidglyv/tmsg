import { describe, expect, it } from 'vitest'
import { parseSmartTaskInput } from '@/lib/smart-parser'
import type { Project } from '@/types'

const REFERENCE_NOW = new Date(2026, 4, 13, 10, 30, 0) // Wednesday, 2026-05-13 10:30 local

const SAMPLE_PROJECTS: Project[] = [
  {
    id: 'proj-infra',
    name: 'Backend Infra',
    color: '#3b82f6',
    icon: 'code',
    order: 1,
  },
  {
    id: 'proj-home',
    name: 'Дом',
    color: '#10b981',
    icon: 'home',
    order: 2,
  },
]

describe('parseSmartTaskInput', () => {
  it('extracts English date, 24h time, priority, project slug, and tags', () => {
    const result = parseSmartTaskInput(
      'Configure Nginx reverse proxy tomorrow at 18:30 !1 #backend-infra #devops #linux',
      SAMPLE_PROJECTS,
      REFERENCE_NOW
    )

    expect(result.title).toBe('Configure Nginx reverse proxy')
    expect(result.due_date).toBe('2026-05-14')
    expect(result.due_time).toBe('18:30')
    expect(result.priority).toBe(3)
    expect(result.project_id).toBe('proj-infra')
    expect(result.matchedProjectName).toBe('Backend Infra')
    expect(result.tags).toEqual(['devops', 'linux'])
  })

  it('parses multilingual relative dates across RU, AZ, TR, FR, DE, and ES', () => {
    expect(
      parseSmartTaskInput('Оплатить хостинг послезавтра в 09:15 !2 #дом', SAMPLE_PROJECTS, REFERENCE_NOW)
    ).toMatchObject({
      title: 'Оплатить хостинг',
      due_date: '2026-05-15',
      due_time: '09:15',
      priority: 2,
      project_id: 'proj-home',
    })

    expect(
      parseSmartTaskInput('Server yeniləməsi sabah 14:00-da !1', SAMPLE_PROJECTS, REFERENCE_NOW)
    ).toMatchObject({
      title: 'Server yeniləməsi',
      due_date: '2026-05-14',
      due_time: '14:00',
      priority: 3,
    })

    expect(
      parseSmartTaskInput('Yedekleme kontrolü yarın saat 11:45', SAMPLE_PROJECTS, REFERENCE_NOW)
    ).toMatchObject({
      title: 'Yedekleme kontrolü',
      due_date: '2026-05-14',
      due_time: '11:45',
    })

    expect(
      parseSmartTaskInput('Revue architecture après-demain à 16h30', SAMPLE_PROJECTS, REFERENCE_NOW)
    ).toMatchObject({
      title: 'Revue architecture',
      due_date: '2026-05-15',
      due_time: '16:30',
    })

    expect(
      parseSmartTaskInput('Backup prüfen übermorgen um 8 uhr', SAMPLE_PROJECTS, REFERENCE_NOW)
    ).toMatchObject({
      title: 'Backup prüfen',
      due_date: '2026-05-15',
      due_time: '08:00',
    })

    expect(
      parseSmartTaskInput('Revisar despliegue mañana a las 19:00', SAMPLE_PROJECTS, REFERENCE_NOW)
    ).toMatchObject({
      title: 'Revisar despliegue',
      due_date: '2026-05-14',
      due_time: '19:00',
    })
  })

  it('parses "in N days" expressions across languages', () => {
    expect(parseSmartTaskInput('Rotate TLS certs in 5 days', [], REFERENCE_NOW).due_date).toBe(
      '2026-05-18'
    )
    expect(parseSmartTaskInput('Проверить логи через 3 дня', [], REFERENCE_NOW).due_date).toBe(
      '2026-05-16'
    )
    expect(parseSmartTaskInput('Audit 4 gün sonra', [], REFERENCE_NOW).due_date).toBe('2026-05-17')
    expect(parseSmartTaskInput('Livraison dans 10 jours', [], REFERENCE_NOW).due_date).toBe(
      '2026-05-23'
    )
    expect(parseSmartTaskInput('Entrega en 2 días', [], REFERENCE_NOW).due_date).toBe('2026-05-15')
  })

  it('computes upcoming weekdays and advances 7 days when today is the same weekday', () => {
    // REFERENCE_NOW is Wednesday 2026-05-13
    expect(parseSmartTaskInput('Team sync on friday', [], REFERENCE_NOW).due_date).toBe(
      '2026-05-15'
    )
    expect(parseSmartTaskInput('Созвон в среду', [], REFERENCE_NOW).due_date).toBe('2026-05-20')
    expect(parseSmartTaskInput('Planung am montag', [], REFERENCE_NOW).due_date).toBe('2026-05-18')
  })

  it('handles 12-hour AM/PM midnight and noon edge cases and defaults date to today', () => {
    const midnight = parseSmartTaskInput('Run nightly cron at 12am', [], REFERENCE_NOW)
    expect(midnight.due_time).toBe('00:00')
    expect(midnight.due_date).toBe('2026-05-13')

    const noon = parseSmartTaskInput('Lunch check-in at 12:15pm', [], REFERENCE_NOW)
    expect(noon.due_time).toBe('12:15')
    expect(noon.due_date).toBe('2026-05-13')

    const evening = parseSmartTaskInput('Gym workout at 6:45pm', [], REFERENCE_NOW)
    expect(evening.due_time).toBe('18:45')
  })

  it('maps all priority markers (!1–!4, !0, !!!, !!) accurately', () => {
    expect(parseSmartTaskInput('Task A !1', [], REFERENCE_NOW).priority).toBe(3)
    expect(parseSmartTaskInput('Task B !!!', [], REFERENCE_NOW).priority).toBe(3)
    expect(parseSmartTaskInput('Task C !2', [], REFERENCE_NOW).priority).toBe(2)
    expect(parseSmartTaskInput('Task D !!', [], REFERENCE_NOW).priority).toBe(2)
    expect(parseSmartTaskInput('Task E !3', [], REFERENCE_NOW).priority).toBe(1)
    expect(parseSmartTaskInput('Task F !4', [], REFERENCE_NOW).priority).toBe(0)
    expect(parseSmartTaskInput('Task G !0', [], REFERENCE_NOW).priority).toBe(0)
  })

  it('parses explicit ISO, DD.MM, and month-name dates with year rollover for past dates', () => {
    expect(parseSmartTaskInput('Tax filing 2026-11-30', [], REFERENCE_NOW).due_date).toBe(
      '2026-11-30'
    )
    // 10.01 has already passed relative to 2026-05-13 -> rolls over to 2027-01-10
    expect(parseSmartTaskInput('Renew domain 10.01', [], REFERENCE_NOW).due_date).toBe(
      '2027-01-10'
    )
    expect(parseSmartTaskInput('Отчёт 25 мая', [], REFERENCE_NOW).due_date).toBe('2026-05-25')
    expect(parseSmartTaskInput('Release cut Dec 15', [], REFERENCE_NOW).due_date).toBe(
      '2026-12-15'
    )
  })

  it('avoids false positives on version numbers, IP addresses, invalid dates, and inline symbols', () => {
    const semver = parseSmartTaskInput('Ship desktop release 1.2.3 and v2.4', [], REFERENCE_NOW)
    expect(semver.title).toBe('Ship desktop release 1.2.3 and v2.4')
    expect(semver.due_date).toBeNull()

    const ipAddr = parseSmartTaskInput('Check firewall on 10.0.1.5', [], REFERENCE_NOW)
    expect(ipAddr.title).toBe('Check firewall on 10.0.1.5')
    expect(ipAddr.due_date).toBeNull()

    const invalidCalendarDate = parseSmartTaskInput(
      'Investigate snapshot 2026-02-31',
      [],
      REFERENCE_NOW
    )
    expect(invalidCalendarDate.due_date).toBeNull()
    expect(invalidCalendarDate.title).toBe('Investigate snapshot 2026-02-31')

    const prose = parseSmartTaskInput('Benchmark C# parser performance!', [], REFERENCE_NOW)
    expect(prose.title).toBe('Benchmark C# parser performance!')
    expect(prose.priority).toBeNull()
    expect(prose.tags).toEqual([])

    const prNumber = parseSmartTaskInput('Review PR #42 #backend', [], REFERENCE_NOW)
    expect(prNumber.title).toBe('Review PR #42')
    expect(prNumber.tags).toEqual(['backend'])

    const durationTokens = parseSmartTaskInput('Deep work 2h and sleep 8h', [], REFERENCE_NOW)
    expect(durationTokens.title).toBe('Deep work 2h and sleep 8h')
    expect(durationTokens.due_time).toBeNull()
    expect(durationTokens.due_date).toBeNull()

    const frenchPrepositionHour = parseSmartTaskInput('Rendez-vous à 18h', [], REFERENCE_NOW)
    expect(frenchPrepositionHour.title).toBe('Rendez-vous')
    expect(frenchPrepositionHour.due_time).toBe('18:00')

    const sunProse = parseSmartTaskInput('Walk in the sun and visit bazar', [], REFERENCE_NOW)
    expect(sunProse.title).toBe('Walk in the sun and visit bazar')
    expect(sunProse.due_date).toBeNull()

    const sunWithPrep = parseSmartTaskInput('Team sync on sun', [], REFERENCE_NOW)
    expect(sunWithPrep.title).toBe('Team sync')
    expect(sunWithPrep.due_date).toBe('2026-05-17')

    const frenchWeekdayPrep = parseSmartTaskInput('Réunion le mer', [], REFERENCE_NOW)
    expect(frenchWeekdayPrep.title).toBe('Réunion')
    expect(frenchWeekdayPrep.due_date).toBe('2026-05-20')
  })

  it('preserves raw input as fallback title when input consists solely of metadata tokens', () => {
    const bare = parseSmartTaskInput('tomorrow', [], REFERENCE_NOW)
    expect(bare.title).toBe('tomorrow')
    expect(bare.due_date).toBe('2026-05-14')
  })
})
