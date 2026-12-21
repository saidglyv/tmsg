import { fonts } from './font-catalog'

export type FontId = keyof typeof fonts
export const fontIds = Object.keys(fonts) as FontId[]
export function resolveFont(id: unknown, fallback: FontId = 'inter'): FontId {
  if (id === 'sans') return 'inter'
  if (id === 'mono') return 'jetbrains-mono'
  return typeof id === 'string' && Object.hasOwn(fonts, id) ? (id as FontId) : fallback
}

// Keep subset boundaries identical to Fontsource. Maple and Iosevka ship one file per weight.
const ranges = {
  'latin-ext':
    'U+0100-02FF,U+0300-036F,U+1D00-1DBF,U+1E00-1EFF,U+2020,U+20A0-20AB,U+20AD-20CF,U+2113,U+2C60-2C7F,U+A720-A7FF',
  cyrillic: 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116',
  latin:
    'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
}
export function fontFiles(id: FontId) {
  if (id === 'system') return []
  const combined = id === 'maple-mono' || id === 'iosevka'
  return fonts[id][2].split(' ').flatMap((weight) =>
    Object.entries(ranges)
      .filter(([subset]) => !combined || subset === 'latin')
      .map(([subset, unicodeRange]) => ({
        url: '/fonts/' + id + '/' + subset + '-' + weight + '.woff2',
        weight: weight === 'wght' ? '400 700' : weight,
        unicodeRange: combined ? 'U+0-10FFFF' : unicodeRange,
      }))
  )
}

const registered = new Set<FontId>()
export function fontStack(id: FontId) {
  if (id === 'system') return 'system-ui, sans-serif'
  const mono = fonts[id][1] === 'mono'
  const fallback = mono ? 'geist-mono' : 'geist'
  // Some latin-ext faces lack Azerbaijani schwa. Keep the supplemental glyphs local.
  for (const key of [id, fallback] as const) {
    if (registered.has(key) || typeof FontFace === 'undefined') continue
    const sizeAdjust = fonts[key][1] === 'mono' ? '92%' : key === 'montserrat' ? '97%' : '100%'
    for (const { url, weight, unicodeRange } of fontFiles(key)) {
      const face = new FontFace('tmsg-' + key, 'url("' + url + '") format("woff2")', {
        display: 'swap',
        weight,
        unicodeRange,
        sizeAdjust,
      } as FontFaceDescriptors)
      document.fonts.add(face)
    }
    registered.add(key)
  }
  return '"tmsg-' + id + '", "tmsg-' + fallback + '", system-ui, sans-serif'
}

export function applyFont(root: HTMLElement, value: unknown) {
  const id = resolveFont(value)
  root.dataset.font = id
  root.dataset.family = fonts[id][1]
  root.style.setProperty('--app-font-family', fontStack(id))
  root.style.setProperty('--font-sans', 'var(--app-font-family)')
  root.style.setProperty('--font-mono', 'var(--app-font-family)')
}
