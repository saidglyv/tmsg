const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta'])

export function keyboardEventToCombo(e: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null

  const parts: string[] = []
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl')
  if (e.altKey) parts.push('Alt')
  if (e.shiftKey) parts.push('Shift')

  let mainKey = e.key
  if (e.code.startsWith('Key') && e.code.length === 4) {
    mainKey = e.code.slice(3).toUpperCase()
  } else if (e.code.startsWith('Digit') && e.code.length === 6) {
    mainKey = e.code.slice(5)
  } else if (e.key === ' ') {
    mainKey = 'Space'
  } else if (e.key === ',') {
    mainKey = ','
  } else if (e.key === '.') {
    mainKey = '.'
  } else if (e.key === '/') {
    mainKey = '/'
  } else if (e.key.length === 1) {
    mainKey = e.key.toUpperCase()
  }

  parts.push(mainKey)
  return parts.join('+')
}

export function normalizeCombo(combo: string): string {
  return combo
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((p) => {
      const lower = p.toLowerCase()
      if (lower === 'ctrl' || lower === 'control' || lower === 'cmd' || lower === 'meta') {
        return 'Ctrl'
      }
      if (lower === 'alt' || lower === 'option') return 'Alt'
      if (lower === 'shift') return 'Shift'
      return p.length === 1 ? p.toUpperCase() : p
    })
    .join('+')
}

export function matchesShortcut(e: KeyboardEvent, targetCombo: string): boolean {
  if (!targetCombo) return false
  const pressed = keyboardEventToCombo(e)
  if (!pressed) return false
  return normalizeCombo(pressed) === normalizeCombo(targetCombo)
}
