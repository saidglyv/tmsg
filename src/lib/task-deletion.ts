import { useSettingsStore } from '@/stores/useSettingsStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { useUiStore } from '@/stores/useUiStore'

export function requestTaskDeletion(target: string | string[], onDeleted?: () => void) {
  const ids = typeof target === 'string' ? [target] : [...target]
  if (!ids.length) return

  function confirm() {
    if (typeof target === 'string') useTaskStore.getState().deleteTask(target)
    else useTaskStore.getState().bulkDeleteTasks(ids)
    onDeleted?.()
  }

  if (useSettingsStore.getState().cloud.confirmBeforeDelete) {
    useUiStore.setState({ pendingDeletion: { count: ids.length, confirm } })
  } else {
    confirm()
  }
}
