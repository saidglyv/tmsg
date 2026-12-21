export const rowHeight = 56

export function wheelValue(offset: number, min: number, max: number) {
  return Math.max(min, Math.min(max, min + Math.round(offset / rowHeight)))
}

export function clockMinutes(hour: number, minute: number, period?: 0 | 1) {
  return (period === undefined ? hour : (hour % 12) + period * 12) * 60 + minute
}
