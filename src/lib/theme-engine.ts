import type { CloudSettings } from '@/types'

export const ACCENT_PRESETS: ReadonlyArray<{ name: string; hex: string }> = [
  { name: 'Indigo', hex: '#5e7bff' },
  { name: 'Violet', hex: '#8b5cf6' },
  { name: 'Sky', hex: '#0ea5e9' },
  { name: 'Teal', hex: '#14b8a6' },
  { name: 'Emerald', hex: '#10b981' },
  { name: 'Amber', hex: '#f59e0b' },
  { name: 'Rose', hex: '#f43f5e' },
  { name: 'Slate', hex: '#64748b' },
]

export function getContrastForeground(hex: string): string {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return '#ffffff'
  const r = parseInt(clean.slice(0, 2), 16) / 255
  const g = parseInt(clean.slice(2, 4), 16) / 255
  const b = parseInt(clean.slice(4, 6), 16) / 255

  const toLinear = (c: number) =>
    c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)

  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
  const blackContrast = (luminance + 0.05) / 0.05
  const whiteContrast = 1.05 / (luminance + 0.05)
  return blackContrast >= whiteContrast ? '#000000' : '#ffffff'
}

export function resolveEffectiveDark(themeMode: CloudSettings['themeMode']): boolean {
  if (themeMode === 'dark' || themeMode === 'amoled') return true
  if (themeMode === 'light') return false
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  }
  return true
}

export function applyAppearanceToDocument(settings: CloudSettings): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement

  root.lang = settings.language

  const isDark = resolveEffectiveDark(settings.themeMode)
  const isAmoled = settings.themeMode === 'amoled'

  root.classList.toggle('dark', isDark)
  root.classList.toggle('amoled', isAmoled)

  // Accent color
  const accent = /^#[0-9a-fA-F]{6}$/.test(settings.accentColor)
    ? settings.accentColor
    : '#5e7bff'
  root.style.setProperty('--primary', accent)
  root.style.setProperty('--ring', accent)
  root.style.setProperty('--primary-foreground', getContrastForeground(accent))

  // Density
  root.dataset.density = settings.density

  // Font scale
  if (settings.fontScale === 'sm') {
    root.style.fontSize = '14.5px'
  } else if (settings.fontScale === 'lg') {
    root.style.fontSize = '17.5px'
  } else {
    root.style.fontSize = '16px'
  }

  // Font family
  if (settings.fontFamily === 'mono') {
    root.style.setProperty(
      '--font-sans',
      '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
    )
  } else if (settings.fontFamily === 'system') {
    root.style.setProperty(
      '--font-sans',
      '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, Roboto, sans-serif'
    )
  } else {
    root.style.setProperty(
      '--font-sans',
      '"Inter Variable", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    )
  }

  if (settings.borderRadius === 'sharp') {
    root.style.setProperty('--radius', '0.25rem')
  } else if (settings.borderRadius === 'soft') {
    root.style.setProperty('--radius', '0.875rem')
  } else {
    root.style.setProperty('--radius', '0.5625rem')
  }

  if (settings.reduceMotion) {
    root.dataset.reduceMotion = 'true'
  } else {
    delete root.dataset.reduceMotion
  }

  const themeColorMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (themeColorMeta) {
    themeColorMeta.content = isAmoled ? '#000000' : isDark ? '#0f1115' : '#f8f9fb'
  }
}
