import { applyFont } from './fonts'
import type { CloudSettings } from '@/types'

export const ACCENT_PRESETS = [
  { name: 'Indigo', hex: '#5e7bff' },
  { name: 'Violet', hex: '#8b5cf6' },
  { name: 'Sky', hex: '#0ea5e9' },
  { name: 'Teal', hex: '#14b8a6' },
  { name: 'Emerald', hex: '#10b981' },
  { name: 'Amber', hex: '#f59e0b' },
  { name: 'Rose', hex: '#f43f5e' },
  { name: 'Slate', hex: '#64748b' },
] as const

export function getContrastForeground(hex: string): string {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return '#ffffff'
  const r = parseInt(clean.slice(0, 2), 16) / 255
  const g = parseInt(clean.slice(2, 4), 16) / 255
  const b = parseInt(clean.slice(4, 6), 16) / 255

  const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))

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
  const mobile = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 767px)').matches
  const accent =
    mobile && settings.accentColor === '#5e7bff'
      ? '#4772fa'
      : /^#[0-9a-fA-F]{6}$/.test(settings.accentColor)
        ? settings.accentColor
        : '#5e7bff'
  root.style.setProperty('--primary', accent)
  root.style.setProperty('--ring', accent)
  root.style.setProperty(
    '--primary-foreground',
    accent === '#4772fa' ? '#ffffff' : getContrastForeground(accent)
  )

  const mode = isAmoled ? 'amoled' : isDark ? 'dark' : 'light'
  if (typeof window !== 'undefined')
    window.TmsgNative?.postMessage(JSON.stringify({ op: 'surface', mode }))
  // Density
  root.dataset.density = settings.density

  // Font scale
  root.dataset.strike = String(settings.mobile.strike)
  root.dataset.colors = String(settings.mobile.colors)
  if (settings.mobile.font) {
    root.style.fontSize = settings.mobile.font + 'px'
  } else if (settings.fontScale === 'sm') {
    root.style.fontSize = '14.5px'
  } else if (settings.fontScale === 'lg') {
    root.style.fontSize = '17.5px'
  } else {
    root.style.fontSize = '16px'
  }

  applyFont(root, settings.fontFamily)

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
