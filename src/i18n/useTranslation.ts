import { useEffect, useSyncExternalStore } from 'react'
import { getBcp47Locale, getDictionary, loadDictionary, subscribeDictionaries, type Translations } from '@/i18n'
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

  useEffect(() => {
    void loadDictionary(language).catch(() => {
      // The bundled English dictionary remains usable if a chunk is unavailable.
    })
  }, [language])
  const t = useSyncExternalStore(subscribeDictionaries, () => getDictionary(language))
  const locale = getBcp47Locale(language)

  return { t, language, locale, setLanguage }
}
