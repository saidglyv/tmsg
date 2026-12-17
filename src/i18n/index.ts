import { az } from '@/i18n/locales/az'
import { de } from '@/i18n/locales/de'
import { en } from '@/i18n/locales/en'
import { es } from '@/i18n/locales/es'
import { fr } from '@/i18n/locales/fr'
import { ru } from '@/i18n/locales/ru'
import { tr } from '@/i18n/locales/tr'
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

export const DICTIONARIES: Record<AppLanguage, Translations> = {
  en,
  ru,
  az,
  tr,
  fr,
  de,
  es,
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
  return DICTIONARIES[lang] ?? en
}
