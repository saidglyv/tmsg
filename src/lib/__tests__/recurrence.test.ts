import { describe, expect, it } from 'vitest'
import {
  computeNextRecurrenceDateISO,
  getStartOfWeekISO,
  isWithinQuietHours,
  parseISODate,
} from '@/lib/date-utils'

describe('computeNextRecurrenceDateISO', () => {
  const REF = new Date(2026, 0, 15, 9, 0, 0) // 2026-01-15

  it('advances daily recurrences across month and year boundaries', () => {
    expect(computeNextRecurrenceDateISO('2026-01-31', 'daily', REF)).toBe('2026-02-01')
    expect(computeNextRecurrenceDateISO('2026-12-31', 'daily', REF)).toBe('2027-01-01')
  })

  it('skips weekends for weekdays recurrence (Friday/Saturday/Sunday -> Monday)', () => {
    // 2026-05-14 is Thursday -> 2026-05-15 (Friday)
    expect(computeNextRecurrenceDateISO('2026-05-14', 'weekdays', REF)).toBe('2026-05-15')
    // 2026-05-15 is Friday -> 2026-05-18 (Monday)
    expect(computeNextRecurrenceDateISO('2026-05-15', 'weekdays', REF)).toBe('2026-05-18')
    // 2026-05-16 is Saturday -> 2026-05-18 (Monday)
    expect(computeNextRecurrenceDateISO('2026-05-16', 'weekdays', REF)).toBe('2026-05-18')
    // 2026-05-17 is Sunday -> 2026-05-18 (Monday)
    expect(computeNextRecurrenceDateISO('2026-05-17', 'weekdays', REF)).toBe('2026-05-18')
  })

  it('advances weekly recurrences by 7 calendar days', () => {
    expect(computeNextRecurrenceDateISO('2026-01-28', 'weekly', REF)).toBe('2026-02-04')
  })

  it('clamps month-end dates properly for monthly recurrences without overflowing', () => {
    // Non-leap February
    expect(computeNextRecurrenceDateISO('2026-01-31', 'monthly', REF)).toBe('2026-02-28')
    // Leap-year February (2028)
    expect(computeNextRecurrenceDateISO('2028-01-31', 'monthly', REF)).toBe('2028-02-29')
    // 31-day month -> 30-day month
    expect(computeNextRecurrenceDateISO('2026-03-31', 'monthly', REF)).toBe('2026-04-30')
    // December -> January next year
    expect(computeNextRecurrenceDateISO('2026-12-31', 'monthly', REF)).toBe('2027-01-31')
  })

  it('clamps leap-day (Feb 29) for yearly recurrences', () => {
    const leapRef = new Date(2024, 1, 1, 9, 0, 0)
    expect(computeNextRecurrenceDateISO('2024-02-29', 'yearly', leapRef)).toBe('2025-02-28')
    expect(computeNextRecurrenceDateISO('2026-07-15', 'yearly', REF)).toBe('2027-07-15')
  })

  it('rebases overdue or missing due dates onto referenceToday instead of scheduling in the past', () => {
    const refMay = new Date(2026, 4, 20, 12, 0, 0) // Wednesday 2026-05-20
    expect(computeNextRecurrenceDateISO('2025-11-01', 'daily', refMay)).toBe('2026-05-21')
    expect(computeNextRecurrenceDateISO(null, 'weekly', refMay)).toBe('2026-05-27')
  })
})

describe('companion date-utils boundaries', () => {
  it('rejects impossible ISO dates such as Feb 30 or Apr 31', () => {
    expect(parseISODate('2026-02-28')).not.toBeNull()
    expect(parseISODate('2026-02-29')).toBeNull()
    expect(parseISODate('2028-02-29')).not.toBeNull()
    expect(parseISODate('2026-04-31')).toBeNull()
  })

  it('computes start of week for both Monday and Sunday configurations', () => {
    // 2026-05-17 is Sunday
    expect(getStartOfWeekISO('2026-05-17', 'monday')).toBe('2026-05-11')
    expect(getStartOfWeekISO('2026-05-17', 'sunday')).toBe('2026-05-17')
  })

  it('evaluates same-day and overnight quiet-hours windows accurately', () => {
    const lateNight = new Date(2026, 4, 13, 23, 30, 0)
    const earlyMorning = new Date(2026, 4, 14, 7, 15, 0)
    const midday = new Date(2026, 4, 14, 14, 0, 0)

    expect(isWithinQuietHours(lateNight, true, '23:00', '08:00')).toBe(true)
    expect(isWithinQuietHours(earlyMorning, true, '23:00', '08:00')).toBe(true)
    expect(isWithinQuietHours(midday, true, '23:00', '08:00')).toBe(false)
    expect(isWithinQuietHours(lateNight, false, '23:00', '08:00')).toBe(false)
  })
})
