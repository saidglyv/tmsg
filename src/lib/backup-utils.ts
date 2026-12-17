import { getTodayISO } from '@/lib/date-utils'
import { useFocusStore } from '@/stores/useFocusStore'
import { useHabitsStore } from '@/stores/useHabitsStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type { FocusSession, Habit, Project, Task, TmsgBackupPayload } from '@/types'

function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function buildBackupPayload(
  source?: {
    projects: Project[]
    tasks: Task[]
    habits: Habit[]
    focus_sessions: FocusSession[]
    settings: TmsgBackupPayload['settings']
  },
  exportedAt: string = new Date().toISOString()
): TmsgBackupPayload {
  const taskState = source ?? useTaskStore.getState()
  const habitsState = source ?? useHabitsStore.getState()
  const focusState = source ?? useFocusStore.getState()
  const settings = source ? source.settings : useSettingsStore.getState().cloud

  return {
    app: 'tmsg',
    version: '1.0.0',
    exported_at: exportedAt,
    projects: taskState.projects,
    tasks: taskState.tasks,
    habits: habitsState.habits,
    focus_sessions: focusState.focus_sessions,
    settings,
  }
}

export function exportFullJsonBackup(): void {
  const payload = buildBackupPayload()
  const filename = `tmsg-backup-${getTodayISO()}.json`
  triggerFileDownload(filename, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8')
}

export function formatTasksMarkdown(
  tasks: ReadonlyArray<Task>,
  projects: ReadonlyArray<Project>,
  exportDateISO: string = getTodayISO()
): string {
  const projectMap = new Map<string, Project>(projects.map((p) => [p.id, p]))

  const groups = new Map<string, Task[]>()
  groups.set('__inbox__', [])
  for (const p of projects) {
    groups.set(p.id, [])
  }

  for (const task of tasks) {
    const key = task.project_id && groups.has(task.project_id) ? task.project_id : '__inbox__'
    groups.get(key)?.push(task)
  }

  const lines: string[] = [
    `# tmsg — Tasks Export (${exportDateISO})`,
    '',
  ]

  for (const [groupId, list] of groups.entries()) {
    if (list.length === 0) continue
    const title =
      groupId === '__inbox__' ? 'Inbox' : (projectMap.get(groupId)?.name ?? 'Project')
    lines.push(`## ${title}`, '')

    for (const task of list) {
      const check = task.is_completed ? 'x' : ' '
      const prioTag =
        task.priority === 3
          ? ' `[P1]`'
          : task.priority === 2
            ? ' `[P2]`'
            : task.priority === 1
              ? ' `[P3]`'
              : ''
      const dueTag = task.due_date
        ? ` (${task.due_date}${task.due_time ? ` ${task.due_time}` : ''})`
        : ''
      const hashTags = task.tags.length > 0 ? ` ${task.tags.map((t) => `#${t}`).join(' ')}` : ''
      const focusTag =
        task.focused_minutes > 0 ? ` [${task.focused_minutes}m]` : ''

      lines.push(`- [${check}] **${task.title}**${prioTag}${dueTag}${focusTag}${hashTags}`)

      if (task.description_md.trim()) {
        const indented = task.description_md
          .trim()
          .split('\n')
          .map((l) => `  > ${l}`)
          .join('\n')
        lines.push(indented)
      }

      for (const sub of task.subtasks) {
        lines.push(`  - [${sub.is_completed ? 'x' : ' '}] ${sub.title}`)
      }
    }
    lines.push('')
  }

  return lines.join('\n')
}

export function exportTasksMarkdown(): void {
  const { projects, tasks } = useTaskStore.getState()
  const exportDateISO = getTodayISO()
  triggerFileDownload(
    `tmsg-tasks-${exportDateISO}.md`,
    formatTasksMarkdown(tasks, projects, exportDateISO),
    'text/markdown;charset=utf-8'
  )
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

export function formatTasksCsv(
  tasks: ReadonlyArray<Task>,
  projects: ReadonlyArray<Project>
): string {
  const projectMap = new Map<string, string>(projects.map((p) => [p.id, p.name]))

  const header = [
    'id',
    'title',
    'status',
    'is_completed',
    'priority',
    'project',
    'due_date',
    'due_time',
    'duration_min',
    'focused_minutes',
    'recurrence',
    'tags',
    'subtasks_completed',
    'subtasks_total',
    'created_at',
    'updated_at',
  ]

  const rows: string[] = [header.join(',')]

  for (const t of tasks) {
    const prioLabel =
      t.priority === 3 ? 'P1' : t.priority === 2 ? 'P2' : t.priority === 1 ? 'P3' : 'P4'
    const doneSubs = t.subtasks.filter((s) => s.is_completed).length
    const cells = [
      t.id,
      t.title,
      t.status,
      String(t.is_completed),
      prioLabel,
      t.project_id ? (projectMap.get(t.project_id) ?? '') : 'Inbox',
      t.due_date ?? '',
      t.due_time ?? '',
      t.duration_min ? String(t.duration_min) : '',
      String(t.focused_minutes ?? 0),
      t.recurrence ?? '',
      t.tags.join(';'),
      String(doneSubs),
      String(t.subtasks.length),
      t.created_at,
      t.updated_at,
    ].map(escapeCsvCell)

    rows.push(cells.join(','))
  }

  // Prepend UTF-8 BOM so Excel / Numbers opens Unicode characters properly
  return `\uFEFF${rows.join('\r\n')}`
}

export function exportTasksCsv(): void {
  const { projects, tasks } = useTaskStore.getState()
  const csvWithBom = formatTasksCsv(tasks, projects)
  triggerFileDownload(`tmsg-tasks-${getTodayISO()}.csv`, csvWithBom, 'text/csv;charset=utf-8')
}

export function importFromJsonBackupText(
  jsonText: string,
  mode: 'merge' | 'replace'
): { ok: boolean } {
  try {
    const parsed: unknown = JSON.parse(jsonText)
    if (typeof parsed !== 'object' || parsed === null) {
      return { ok: false }
    }

    const rec = parsed as Record<string, unknown>
    if (!Array.isArray(rec.tasks) || !Array.isArray(rec.projects)) {
      return { ok: false }
    }

    const projects = rec.projects as Project[]
    const tasks = rec.tasks as Task[]
    const habits = Array.isArray(rec.habits) ? (rec.habits as Habit[]) : []
    const sessions = Array.isArray(rec.focus_sessions)
      ? (rec.focus_sessions as FocusSession[])
      : []

    useTaskStore.getState().importProjectsAndTasks(projects, tasks, mode)

    if (habits.length > 0 || mode === 'replace') {
      useHabitsStore.getState().importHabits(habits, mode)
    }

    if (sessions.length > 0 || mode === 'replace') {
      useFocusStore.getState().importFocusSessions(sessions, mode)
    }

    if (rec.settings && typeof rec.settings === 'object') {
      useSettingsStore.getState().updateCloudSettings(rec.settings)
    }

    return { ok: true }
  } catch {
    return { ok: false }
  }
}
