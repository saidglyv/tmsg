import type { Mobile } from './mobile-model'
export const swipeThreshold = 68
export function swipeAction(dx: number, prefs: Mobile, note = false) {
  const action =
    dx > 0
      ? dx >= 130
        ? prefs.farRight
        : prefs.right
      : dx <= -148
        ? prefs.farLeft
        : dx <= -105
          ? prefs.middleLeft
          : prefs.left
  return note && action === 'done' ? 'details' : action
}

export function weekGesture(dx: number, dy: number) {
  if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.25)) return dx > 0 ? 'previous' : 'next'
  return Math.hypot(dx, dy) <= 10 ? 'tap' : 'cancel'
}
