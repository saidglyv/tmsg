import { addDaysISO, parseISODate, getTodayISO } from '@/lib/date-utils'
import { parseSmartTaskInput } from '@/lib/smart-parser'
import type { ActiveView, CloudSettings, Priority, Project, TaskStatus } from '@/types'

interface TaskInputContext {
  cloud: CloudSettings
  projects: readonly Project[]
  activeView: ActiveView
  today?: string
  manualPriority?: Priority | null
  manualProjectId?: string | null
  manualDate?: string | null
  status?: TaskStatus
}

export function resolveTaskInput(
  raw: string,
  {
    cloud,
    projects,
    activeView,
    manualPriority,
    manualProjectId,
    manualDate,
    status,
    today = getTodayISO(),
  }: TaskInputContext
) {
  const parsed =
    cloud.enableNlp && raw.trim()
      ? parseSmartTaskInput(raw, projects, new Date(today + 'T12:00:00'), cloud.language, cloud.mobile)
      : null
  const project =
    activeView.type === 'project'
      ? activeView.id
      : activeView.id === 'inbox'
        ? null
        : cloud.defaultProjectId
  const projectId = parsed?.project_id ?? (manualProjectId === undefined ? project : manualProjectId)
  const dateView =
    activeView.type === 'smart' && (activeView.id === 'today' || activeView.id === 'next7')
  const fallbackDate =
    activeView.type === 'smart' && activeView.id === 'tomorrow'
      ? addDaysISO(1, parseISODate(today)!)
      : dateView || cloud.defaultDueDate === 'today'
        ? today
        : null
  const kind =
    activeView.type === 'smart' && (activeView.id === 'notes' || activeView.id === 'assigned')
      ? activeView.id
      : undefined
  const input = {
    ...(kind ? { kind } : {}),
    title: parsed?.title ?? raw.trim(),
    project_id: projectId && projects.some((p) => p.id === projectId) ? projectId : null,
    due_date: parsed?.due_date ?? (manualDate === undefined ? fallbackDate : manualDate),
    due_time: parsed?.due_time ?? null,
    priority: parsed?.priority ?? manualPriority ?? cloud.defaultPriority,
    tags: [
      ...new Set([
        ...(parsed?.tags ?? []),
        ...cloud.mobile.defaultTags,
        ...(activeView.type === 'tag' ? [activeView.id] : []),
      ]),
    ],
    status,
  }
  return { input, parsed }
}
