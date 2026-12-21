import { useSettingsStore } from './useSettingsStore'
import type { Mobile, TaskOptions } from '@/lib/mobile-model'

export function useMobile() {
  return useSettingsStore((s) => s.cloud.mobile)
}
export function mobile() {
  return useSettingsStore.getState().cloud.mobile
}
export function configure(patch: Partial<Mobile>) {
  useSettingsStore.getState().updateCloudSettings({ mobile: { ...mobile(), ...patch } })
}
export function taskOptions(id: string, patch: TaskOptions) {
  const tasks = mobile().tasks
  configure({ tasks: { ...tasks, [id]: { ...tasks[id], ...patch } } })
}
