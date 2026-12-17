import { useMemo } from 'react'
import { getBcp47Locale, getDictionary, type Translations } from '@/i18n'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { AppLanguage } from '@/types'

export function useTranslation(): {
  t: Translations
  language: AppLanguage
  locale: string
  setLanguage: (lang: AppLanguage) => void
} {
  const language = useSettingsStore((s) => s.cloud.language)
  const setLanguage = useSettingsStore((s) => s.setLanguage)

  const t = useMemo(() => getDictionary(language), [language])
  const locale = useMemo(() => getBcp47Locale(language), [language])

  return { t, language, locale, setLanguage }
}
