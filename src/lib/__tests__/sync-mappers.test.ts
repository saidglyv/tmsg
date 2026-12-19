import { describe, expect, it } from 'vitest'
import {
  dbRowToFocusSession,
  dbRowToHabit,
  dbRowToProject,
  dbRowToTask,
  focusSessionToDbRow,
  habitLogToDbRow,
  habitToDbRow,
  makeHabitLogId,
  projectToDbRow,
  taskToDbRow,
} from '@/lib/sync-mappers'
import type {
  DbFocusSessionRow,
  DbHabitRow,
  DbProjectRow,
  DbTaskRow,
  FocusSession,
  Habit,
  Project,
  Task,
} from '@/types'

describe('sync-mappers', () => {
  it('round-trips tasks with status, focused_minutes, pomodoro_sessions, and subtasks', () => {
    const localTask: Task = {
      id: 'task-1',
      project_id: 'proj-1',
      title: 'Write migration guide',
      description_md: 'Include **RLS** policies',
      due_date: '2026-05-20',
      due_time: '15:00',
      duration_min: 45,
      priority: 2,
      status: 'in_progress',
      tags: ['docs', 'db'],
      is_completed: false,
      completed_at: null,
      recurrence: 'weekly',
      subtasks: [
        { id: 'sub-1', title: 'Draft schema notes', is_completed: true },
        { id: 'sub-2', title: 'Verify rollback SQL', is_completed: false },
      ],
      focused_minutes: 50,
      pomodoro_sessions: 2,
      order: 4,
      created_at: '2026-05-10T09:00:00.000Z',
      updated_at: '2026-05-12T11:30:00.000Z',
    }

    const dbRow = taskToDbRow(localTask)
    expect(dbRow.sort_order).toBe(4)
    expect(dbRow.status).toBe('in_progress')
    expect(dbRow.focused_minutes).toBe(50)
    expect(dbRow.pomodoro_sessions).toBe(2)
    expect(dbRow.deleted_at).toBeNull()

    const hydrated = dbRowToTask({ ...dbRow, user_id: 'user-123' })
    expect(hydrated).toEqual(localTask)
  })

  it('normalizes completed task status to "done" and handles null/invalid DB fields safely', () => {
    const rawRow: DbTaskRow = {
      id: 'task-malformed',
      user_id: 'user-123',
      project_id: null,
      title: 'Legacy imported row',
      description_md: null as unknown as string,
      due_date: null,
      due_time: null,
      duration_min: null,
      priority: 99,
      status: 'todo',
      tags: null as unknown as string[],
      is_completed: true,
      completed_at: '2026-05-13T08:00:00.000Z',
      recurrence: 'every-minute',
      subtasks: [
        { id: 'valid-sub', title: 'Keep me', is_completed: 1 },
        { id: 123, title: 'Invalid id type' },
        null,
      ] as unknown as DbTaskRow['subtasks'],
      focused_minutes: -15,
      pomodoro_sessions: undefined as unknown as number,
      sort_order: 0,
      created_at: '2026-05-01T00:00:00.000Z',
      updated_at: '2026-05-13T08:00:00.000Z',
      deleted_at: null,
    }

    const task = dbRowToTask(rawRow)
    expect(task.description_md).toBe('')
    expect(task.priority).toBe(0)
    expect(task.status).toBe('done')
    expect(task.tags).toEqual([])
    expect(task.recurrence).toBeNull()
    expect(task.focused_minutes).toBe(0)
    expect(task.pomodoro_sessions).toBe(0)
    expect(task.subtasks).toEqual([
      { id: 'valid-sub', title: 'Keep me', is_completed: true },
    ])
  })

  it('applies soft-delete timestamps consistently across projects, habits, logs, and focus sessions', () => {
    const deletedAt = '2026-05-13T18:00:00.000Z'

    const project: Project = {
      id: 'proj-1',
      name: 'Infra',
      color: '#6366f1',
      icon: 'code',
      order: 1,
      created_at: '2026-05-01T00:00:00.000Z',
      updated_at: '2026-05-02T00:00:00.000Z',
    }
    const deletedProjRow = projectToDbRow(project, deletedAt)
    expect(deletedProjRow.deleted_at).toBe(deletedAt)
    expect(deletedProjRow.updated_at).toBe(deletedAt)

    const fallbackProject = dbRowToProject({
      ...(deletedProjRow as DbProjectRow),
      user_id: 'user-1',
      icon: 'unknown-icon',
    })
    expect(fallbackProject.icon).toBe('folder')

    const habit: Habit = {
      id: 'hab-1',
      name: 'Read papers',
      icon: 'book-open',
      color: '#10b981',
      daily_goal: 2,
      unit: 'chapters',
      logs: { '2026-05-13': 2 },
      order: 0,
      created_at: '2026-05-01T00:00:00.000Z',
      updated_at: '2026-05-10T00:00:00.000Z',
    }
    const habRow = habitToDbRow(habit)
    const hydratedHabit = dbRowToHabit(
      { ...(habRow as DbHabitRow), user_id: 'user-1', icon: 'invalid', daily_goal: 0 },
      habit.logs
    )
    expect(hydratedHabit.icon).toBe('flame')
    expect(hydratedHabit.daily_goal).toBe(1)
    expect(hydratedHabit.logs).toEqual({ '2026-05-13': 2 })

    const logRow = habitLogToDbRow('hab-1', '2026-05-13', -4, '2026-05-13T12:00:00.000Z')
    expect(logRow.id).toBe(makeHabitLogId('hab-1', '2026-05-13'))
    expect(logRow.count).toBe(0)

    const session: FocusSession = {
      id: 'sess-1',
      task_id: 'task-1',
      task_title: 'Deep work',
      mode: 'focus',
      duration_min: 25,
      started_at: '2026-05-13T09:00:00.000Z',
      completed_at: '2026-05-13T09:25:00.000Z',
      date: '2026-05-13',
    }
    const sessRow = focusSessionToDbRow(session)
    const hydratedSession = dbRowToFocusSession({
      ...(sessRow as DbFocusSessionRow),
      user_id: 'user-1',
      mode: 'invalid_mode',
    })
    expect(hydratedSession.mode).toBe('focus')
    expect(hydratedSession.date).toBe('2026-05-13')

    const deletion = { deleted_at: deletedAt, updated_at: deletedAt }
    expect(habitToDbRow(habit, deletedAt)).toMatchObject(deletion)
    expect(habitLogToDbRow(habit.id, '2026-05-13', 0, habit.updated_at!, deletedAt))
      .toMatchObject(deletion)
    expect(focusSessionToDbRow(session, deletedAt)).toMatchObject(deletion)
  })
})
