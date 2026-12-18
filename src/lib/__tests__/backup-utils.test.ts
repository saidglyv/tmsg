import { beforeEach, describe, expect, it } from 'vitest'
import {
  buildBackupPayload,
  formatTasksCsv,
  formatTasksMarkdown,
  importFromJsonBackupText,
} from '@/lib/backup-utils'
import { useFocusStore } from '@/stores/useFocusStore'
import { useHabitsStore } from '@/stores/useHabitsStore'
import { createDefaultCloudSettings, useSettingsStore } from '@/stores/useSettingsStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type { Project, Task } from '@/types'

const SAMPLE_PROJECT: Project = {
  id: 'proj-ops',
  name: 'Linux Ops',
  color: '#3b82f6',
  icon: 'code',
  order: 0,
  created_at: '2026-05-01T00:00:00.000Z',
  updated_at: '2026-05-01T00:00:00.000Z',
}

const SAMPLE_TASKS: Task[] = [
  {
    id: 'task-ops-1',
    project_id: 'proj-ops',
    title: 'Prepare "offsite", nightly backup script',
    description_md: 'Verify restic snapshot\nCheck retention policy',
    due_date: '2026-05-14',
    due_time: '03:00',
    duration_min: 30,
    priority: 3,
    status: 'todo',
    tags: ['backup', 'cron'],
    is_completed: false,
    completed_at: null,
    recurrence: 'daily',
    subtasks: [
      { id: 's1', title: 'Configure S3 bucket', is_completed: true },
      { id: 's2', title: 'Test restore command', is_completed: false },
    ],
    focused_minutes: 45,
    pomodoro_sessions: 2,
    order: 0,
    created_at: '2026-05-10T10:00:00.000Z',
    updated_at: '2026-05-12T10:00:00.000Z',
  },
  {
    id: 'task-inbox-1',
    project_id: null,
    title: 'Review PR #42',
    description_md: '',
    due_date: null,
    due_time: null,
    duration_min: null,
    priority: 0,
    status: 'done',
    tags: [],
    is_completed: true,
    completed_at: '2026-05-13T09:00:00.000Z',
    recurrence: null,
    subtasks: [],
    focused_minutes: 0,
    pomodoro_sessions: 0,
    order: 1,
    created_at: '2026-05-11T10:00:00.000Z',
    updated_at: '2026-05-13T09:00:00.000Z',
  },
]

describe('backup-utils', () => {
  beforeEach(() => {
    useTaskStore.setState({ projects: [], tasks: [], selectedTaskId: null, selectedTaskIds: [] })
    useHabitsStore.setState({ habits: [] })
    useFocusStore.setState({ focus_sessions: [] })
    useSettingsStore.setState({ cloud: createDefaultCloudSettings('en') })
  })

  it('serializes JSON backup payloads and imports them cleanly in replace and merge modes', () => {
    const payload = buildBackupPayload(
      {
        projects: [SAMPLE_PROJECT],
        tasks: [SAMPLE_TASKS[0]],
        habits: [],
        focus_sessions: [],
        settings: { ...createDefaultCloudSettings('en'), themeMode: 'amoled' },
      },
      '2026-05-13T12:00:00.000Z'
    )

    const replaceRes = importFromJsonBackupText(JSON.stringify(payload), 'replace')
    expect(replaceRes.ok).toBe(true)
    expect(useTaskStore.getState().projects).toHaveLength(1)
    expect(useTaskStore.getState().tasks).toHaveLength(1)
    expect(useSettingsStore.getState().cloud.themeMode).toBe('amoled')

    const secondPayload = buildBackupPayload({
      projects: [],
      tasks: [SAMPLE_TASKS[1]],
      habits: [],
      focus_sessions: [],
      settings: createDefaultCloudSettings('ru'),
    })

    const mergeRes = importFromJsonBackupText(JSON.stringify(secondPayload), 'merge')
    expect(mergeRes.ok).toBe(true)
    expect(useTaskStore.getState().tasks.map((t) => t.id).sort()).toEqual([
      'task-inbox-1',
      'task-ops-1',
    ])
    expect(useSettingsStore.getState().cloud.language).toBe('ru')
  })

  it('rejects malformed JSON or payloads missing required arrays without mutating state', () => {
    useTaskStore.setState({ projects: [SAMPLE_PROJECT], tasks: [SAMPLE_TASKS[0]] })

    expect(importFromJsonBackupText('{broken-json', 'replace')).toEqual({ ok: false })
    expect(importFromJsonBackupText('null', 'replace')).toEqual({ ok: false })
    expect(importFromJsonBackupText('[]', 'replace')).toEqual({ ok: false })
    expect(importFromJsonBackupText(JSON.stringify({ tasks: [] }), 'replace')).toEqual({
      ok: false,
    })
    expect(
      importFromJsonBackupText(JSON.stringify({ projects: [{}], tasks: [{}] }), 'replace')
    ).toEqual({ ok: false })
    expect(
      importFromJsonBackupText(
        JSON.stringify({ projects: [], tasks: [], habits: [{ id: 123 }] }),
        'replace'
      )
    ).toEqual({ ok: false })

    expect(useTaskStore.getState().projects).toHaveLength(1)
    expect(useTaskStore.getState().tasks).toHaveLength(1)
  })

  it('formats structured Markdown grouped by Inbox and named projects', () => {
    const md = formatTasksMarkdown(SAMPLE_TASKS, [SAMPLE_PROJECT], '2026-05-13')

    expect(md).toContain('# tmsg — Tasks Export (2026-05-13)')
    expect(md).toContain('## Inbox')
    expect(md).toContain('- [x] **Review PR #42**')
    expect(md).toContain('## Linux Ops')
    expect(md).toContain(
      '- [ ] **Prepare "offsite", nightly backup script** `[P1]` (2026-05-14 03:00) [45m] #backup #cron'
    )
    expect(md).toContain('  > Verify restic snapshot\n  > Check retention policy')
    expect(md).toContain('  - [x] Configure S3 bucket')
    expect(md).toContain('  - [ ] Test restore command')
  })

  it('generates UTF-8 BOM CSV with RFC-4180 quote and comma escaping', () => {
    const csv = formatTasksCsv(SAMPLE_TASKS, [SAMPLE_PROJECT])

    expect(csv.startsWith('\uFEFFid,title,status,is_completed,priority,project')).toBe(true)
    expect(csv).toContain('"Prepare ""offsite"", nightly backup script"')
    expect(csv).toContain(',P1,Linux Ops,2026-05-14,03:00,30,45,daily,backup;cron,1,2,')
    expect(csv).toContain('task-inbox-1,Review PR #42,done,true,P4,Inbox,,,,0,,,0,0,')
  })

  it('neutralizes spreadsheet formula prefixes in CSV cells', () => {
    const formulaTasks: Task[] = [
      { ...SAMPLE_TASKS[1], id: 'f-1', title: '=HYPERLINK("https://evil.example","Click")' },
      { ...SAMPLE_TASKS[1], id: 'f-2', title: '+15% Q3 revenue target' },
      { ...SAMPLE_TASKS[1], id: 'f-3', title: '- Review sprint notes' },
      { ...SAMPLE_TASKS[1], id: 'f-4', title: '@ops check alerts' },
    ]
    const csv = formatTasksCsv(formulaTasks, [SAMPLE_PROJECT])

    expect(csv).toContain(`"'=HYPERLINK(""https://evil.example"",""Click"")"`)
    expect(csv).toContain("f-2,'+15% Q3 revenue target,")
    expect(csv).toContain("f-3,'- Review sprint notes,")
    expect(csv).toContain("f-4,'@ops check alerts,")
  })
})
