import { Choice, ToggleSwitch, Disclosure } from '@/components/ui/fields'
import { DateField } from '@/components/ui/DateField'
import { ShareText } from '@/components/ui/DeviceActions'
import { TaskFiles } from './TaskFiles'
import { useState } from 'react'
import { UserCheck, Pin, StickyNote, Files, Copy, Undo2, Ban } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { useMobile, configure, taskOptions } from '@/stores/mobile'
import { useTaskStore } from '@/stores/useTaskStore'
import { useUiStore } from '@/stores/useUiStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { templateFrom } from '@/lib/organizer'
import type { TaskOptions } from '@/lib/mobile-model'
import type { Task } from '@/types'

export function DayButtons({ days, change }: { days: number[]; change: (d: number[]) => void }) {
  const { locale } = useTranslation()
  const week = useSettingsStore((s) => s.cloud.weekStart)
  const start = [
    'sunday',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
  ].indexOf(week)
  return (
    <div className="day-pills">
      {Array.from({ length: 7 }, (_, i) => (i + start) % 7).map((i) => (
        <button
          type="button"
          aria-label={new Date(2026, 0, 4 + i).toLocaleDateString(locale, { weekday: 'long' })}
          key={i}
          aria-pressed={days.includes(i)}
          onClick={() => change(days.includes(i) ? days.filter((x) => x !== i) : [...days, i])}
        >
          {new Date(2026, 0, 4 + i).toLocaleDateString(locale, { weekday: 'narrow' })}
        </button>
      ))}
    </div>
  )
}
export function RepeatExtras({
  value,
  onChange,
  weekly,
  repeating,
}: {
  value: TaskOptions
  onChange: (patch: TaskOptions) => void
  weekly: boolean
  repeating: boolean
}) {
  const { t, m } = useTranslation()
  const insist = useSettingsStore((s) => s.cloud.mobile.insist)
  const defaultOffset = useSettingsStore((s) => s.cloud.defaultReminderOffsetMin)
  const offsets = value.reminders ?? [defaultOffset]
  const [custom, setCustom] = useState(10)
  return (
    <div className="prefs">
      <h3>
        {m('reminders')} · {t.common.minutesShort}
      </h3>
      <div className="flex flex-wrap gap-1">
        {[...new Set([0, 5, 15, 30, 60, 1440, ...offsets])].map((x) => (
          <button
            key={x}
            type="button"
            className="pill"
            aria-pressed={offsets.includes(x)}
            onClick={() =>
              onChange({
                reminders: offsets.includes(x)
                  ? offsets.filter((n) => n !== x)
                  : [...offsets, x].slice(0, 12),
              })
            }
          >
            {x ? '-' + x : '0'}
          </button>
        ))}
        <button
          type="button"
          className="pill"
          aria-pressed={!offsets.length}
          onClick={() => onChange({ reminders: [] })}
        >
          {t.common.none}
        </button>
      </div>
      <div className="pref-row">
        <input
          type="number"
          className="w-24"
          min={0}
          max={525600}
          aria-label={m('reminders')}
          value={custom}
          onChange={(e) => setCustom(+e.target.value)}
        />
        <button
          type="button"
          disabled={
            !Number.isInteger(custom) ||
            custom < 0 ||
            custom > 525600 ||
            offsets.includes(custom) ||
            offsets.length >= 12
          }
          onClick={() => onChange({ reminders: [...offsets, custom] })}
        >
          + {m('reminders')}
        </button>
      </div>
      <label className="pref-row">
        {m('insist')}
        <ToggleSwitch
          checked={value.insist ?? insist}
          onChange={(checked) => onChange({ insist: checked })}
        />
      </label>
      <Choice
        label={m('zone')}
        value={value.zone ?? ''}
        onChange={(next) => onChange({ zone: next || undefined })}
        options={[
          ['', '—'],
          ...['UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [])].map(
            (zone) => [zone, zone] as const
          ),
        ]}
      />
      {repeating && (
        <>
          <label className="pref-row">
            {m('base')}
            <ToggleSwitch
              checked={value.fromDone ?? false}
              onChange={(checked) => onChange({ fromDone: checked })}
            />
          </label>
          <label className="pref-row">
            {m('interval')}
            <input
              type="number"
              min={1}
              max={365}
              value={value.interval ?? 1}
              onChange={(e) =>
                onChange({ interval: Math.max(1, Math.min(365, Math.round(+e.target.value))) })
              }
            />
          </label>
          {weekly && (
            <DayButtons days={value.weekdays ?? []} change={(weekdays) => onChange({ weekdays })} />
          )}
          <label className="pref-row">
            {m('until')}
            <DateField
              type="date"
              value={value.until ?? ''}
              onChange={(e) => onChange({ until: e.target.value || undefined })}
            />
          </label>
        </>
      )}
    </div>
  )
}
export function TaskExtras({ task }: { task: Task }) {
  const { t, m, locale } = useTranslation()
  const p = useMobile()
  const o = p.tasks[task.id] ?? {}
  const tasks = useTaskStore((s) => s.tasks)
  const parent = tasks.find((t) => t.id === o.parent)
  const children = tasks.filter((t) => p.tasks[t.id]?.parent === task.id)
  const [title, name] = useState('')
  const change = (v: TaskOptions) => taskOptions(task.id, v)
  const [saved, setSaved] = useState(false)
  const fields: Record<string, string> = {
    project_id: t.tasks.project,
    priority: t.tasks.changePriority,
    due_date: t.tasks.dueDate,
    due_time: m('dates'),
    status: t.tasks.status,
    recurrence: t.tasks.recurrence,
    duration_min: t.tasks.duration,
  }
  return (
    <div className="prefs">
      <div className="flex flex-wrap gap-1">
        <button className="pill" aria-pressed={!!o.pin} onClick={() => change({ pin: !o.pin })}>
          <Pin size={14} />
          {m('pin')}
        </button>
        <button
          className="pill"
          aria-pressed={!!o.assigned}
          onClick={() => change({ assigned: !o.assigned })}
        >
          <UserCheck size={14} />
          {m('assigned')}
        </button>
        <button
          className="pill"
          aria-pressed={!!o.note}
          onClick={() => {
            if (!o.note && task.status !== 'todo')
              useTaskStore.getState().setTaskStatus(task.id, 'todo')
            change({ note: !o.note })
          }}
        >
          <StickyNote size={14} />
          {o.note ? t.nav.tasks : m('notes')}
        </button>
        <button
          className="pill"
          onClick={() => {
            change({ skip: !o.skip })
            useUiStore.getState().selectTask(null)
          }}
        >
          {o.skip ? <Undo2 size={14} /> : <Ban size={14} />}
          {o.skip ? m('restore') : m('skip')}
        </button>
        <button
          className="pill"
          onClick={() => {
            configure({
              templates: [templateFrom(task, o), ...p.templates.filter((t) => t.id !== task.id)],
            })
            setSaved(true)
          }}
        >
          <Files size={14} />
          {saved ? '✓ ' : ''}
          {m('template')}
        </button>
        <button
          className="pill"
          aria-label={t.tasks.duplicateTask}
          onClick={() => {
            const copy = useTaskStore.getState().duplicateTask(task.id)
            if (copy) {
              taskOptions(copy.id, { ...o, history: [] })
              useUiStore.getState().selectTask(copy.id)
            }
          }}
        >
          <Copy size={14} />
        </button>
        <ShareText text={task.title + '\n' + task.description_md} />
      </div>
      <Disclosure
        title={
          <>
            {m('reminders')} · {m('rule')}
          </>
        }
      >
        <RepeatExtras
          value={o}
          onChange={change}
          weekly={task.recurrence === 'weekly'}
          repeating={!!task.recurrence}
        />
      </Disclosure>
      <TaskFiles key={task.id} id={task.id} />
      <Disclosure
        title={
          <>
            {m('subtasks')} · {children.length}
          </>
        }
      >
        {parent && (
          <button className="pill" onClick={() => useUiStore.getState().selectTask(parent.id)}>
            ↑ {parent.title}
          </button>
        )}
        {children.map((child) => (
          <div className="pref-row" key={child.id}>
            <ToggleSwitch
              label={child.title}
              checked={child.is_completed}
              onChange={() =>
                useTaskStore
                  .getState()
                  .setTaskStatus(child.id, child.is_completed ? 'todo' : 'done')
              }
            />
            <button
              className="flex-1 text-left"
              onClick={() => useUiStore.getState().selectTask(child.id)}
            >
              {child.title}
            </button>
            <button
              aria-label={t.common.delete}
              onClick={() => taskOptions(child.id, { parent: undefined })}
            >
              ×
            </button>
          </div>
        ))}
        <form
          className="pref-row"
          onSubmit={(e) => {
            e.preventDefault()
            if (!title.trim()) return
            const item = useTaskStore.getState().addTask({ title, project_id: task.project_id })
            taskOptions(item.id, { parent: task.id, note: false })
            name('')
          }}
        >
          <input placeholder={t.nav.newTask} value={title} onChange={(e) => name(e.target.value)} />
          <button disabled={!title.trim()}>+ {t.common.add}</button>
        </form>
      </Disclosure>
      <Disclosure title={<>{m('activity')}</>}>
        {(o.history ?? []).map((x, i) => (
          <p key={i}>
            {new Date(x.at).toLocaleString(locale)} ·{' '}
            {x.fields.map((f) => fields[f] ?? m('changed')).join(', ')}
          </p>
        ))}
        <p>
          {new Date(task.created_at).toLocaleString(locale)} · {m('added')}
        </p>
      </Disclosure>
    </div>
  )
}
