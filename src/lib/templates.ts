import { useTaskStore } from '@/stores/useTaskStore'
import { useUiStore } from '@/stores/useUiStore'
import { taskOptions } from '@/stores/mobile'
import type { Template } from './mobile-model'

export function applyTemplate(t: Template) {
  const store = useTaskStore.getState()
  const task = store.addTask({
    ...t,
    project_id: store.projects.some((x) => x.id === t.project_id) ? t.project_id : null,
  })
  taskOptions(task.id, { ...t.options, note: !!t.options.note })
  for (const s of t.subtasks) store.addSubtask(task.id, s)
  const ui = useUiStore.getState()
  ui.setActiveView({ type: 'smart', id: t.options.note ? 'notes' : 'all' })
  ui.selectTask(task.id)
  return task
}
