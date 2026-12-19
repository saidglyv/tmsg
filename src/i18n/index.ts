import { en } from '@/i18n/locales/en'
import type { Translations } from '@/i18n/types'
import type { AppLanguage } from '@/types'

export type { Translations }

export const SUPPORTED_LANGUAGES: ReadonlyArray<{
  code: AppLanguage
  nativeName: string
  englishName: string
  bcp47: string
}> = [
  { code: 'en', nativeName: 'English', englishName: 'English', bcp47: 'en-US' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', bcp47: 'ru-RU' },
  { code: 'az', nativeName: 'Azərbaycan', englishName: 'Azerbaijani', bcp47: 'az-Latn-AZ' },
  { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish', bcp47: 'tr-TR' },
  { code: 'fr', nativeName: 'Français', englishName: 'French', bcp47: 'fr-FR' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', bcp47: 'de-DE' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', bcp47: 'es-ES' },
]

const dictionaries: Partial<Record<AppLanguage, Translations>> = { en }
const loaders = {
  ru: () => import('./locales/ru').then((module) => module.ru),
  az: () => import('./locales/az').then((module) => module.az),
  tr: () => import('./locales/tr').then((module) => module.tr),
  fr: () => import('./locales/fr').then((module) => module.fr),
  de: () => import('./locales/de').then((module) => module.de),
  es: () => import('./locales/es').then((module) => module.es),
}
const pending = new Map<AppLanguage, Promise<void>>()
const listeners = new Set<() => void>()

export function subscribeDictionaries(notify: () => void) {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}

export function loadDictionary(lang: AppLanguage): Promise<void> {
  if (lang === 'en' || dictionaries[lang]) return Promise.resolve()
  const existing = pending.get(lang)
  if (existing) return existing
  const request = loaders[lang]().then((translations) => {
    dictionaries[lang] = translations
    listeners.forEach((notify) => notify())
  }).finally(() => pending.delete(lang))
  pending.set(lang, request)
  return request
}

export function isSupportedLanguage(code: unknown): code is AppLanguage {
  return (
    code === 'en' ||
    code === 'ru' ||
    code === 'az' ||
    code === 'tr' ||
    code === 'fr' ||
    code === 'de' ||
    code === 'es'
  )
}

export function detectSystemLanguage(): AppLanguage {
  if (typeof navigator === 'undefined') return 'en'
  const candidates = navigator.languages?.length
    ? navigator.languages
    : [navigator.language]

  for (const raw of candidates) {
    if (!raw) continue
    const prefix = raw.toLowerCase().split(/[-_]/)[0]
    if (isSupportedLanguage(prefix)) {
      return prefix
    }
  }
  return 'en'
}

export function getBcp47Locale(lang: AppLanguage): string {
  return SUPPORTED_LANGUAGES.find((l) => l.code === lang)?.bcp47 ?? 'en-US'
}

export function getDictionary(lang: AppLanguage): Translations {
  return dictionaries[lang] ?? en
}
