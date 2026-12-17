import { useReducedMotion } from 'framer-motion'
import { useSettingsStore } from '@/stores/useSettingsStore'

export function useShouldReduceMotion(): boolean {
  const userReduceMotion = useSettingsStore((s) => s.cloud.reduceMotion)
  const systemReduceMotion = useReducedMotion()
  return Boolean(userReduceMotion || systemReduceMotion)
}
