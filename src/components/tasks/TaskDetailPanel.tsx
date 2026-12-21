import { useIsMobileViewport } from '../ui/responsive-modal'
import { triggerHaptic } from '@/lib/haptics'
import { TaskFiles } from './TaskFiles'
import { formatHumanDate } from '@/lib/date-utils'
import { Tag, Paperclip, Square, CheckSquare, EllipsisVertical, ChevronDown } from 'lucide-react'
import { ArrowLeft } from 'lucide-react'
import { DateField } from '@/components/ui/DateField'
import { isTwelveHourClock } from '@/lib/date-utils'
import { requestTaskDeletion } from '@/lib/task-deletion'
import { useSyncStore } from '@/stores/useSyncStore'
import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { TaskExtras } from './TaskExtras'
import { useBackLayer } from '@/lib/layers'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  Calendar,
  Check,
  CircleDot,
  Clock,
  Eye,
  Flag,
  FolderOpen,
  Hash,
  ListChecks,
  Pencil,
  Play,
  Plus,
  Repeat,
  Timer,
  Trash2,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useTranslation } from '@/i18n/useTranslation'
import {
  DURATION_PRESET_MINUTES,
  PRIORITY_META,
  getPriorityLabel,
  getRecurrenceOptions,
} from '@/lib/constants'
import { addDaysISO, formatDuration, getTodayISO } from '@/lib/date-utils'
import { SEED_EPOCH_ISO, cn } from '@/lib/utils'
import { useFocusStore } from '@/stores/useFocusStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { Priority, Recurrence, Task, TaskStatus } from '@/types'

type Draft = Partial<Pick<Task, 'title' | 'description_md'>>

function useTaskDraft(id: string | undefined) {
  const [draft, setDraft] = useState<Draft>({})
  const pending = useRef<Draft>({})
  const timer = useRef<number | undefined>(undefined)
  const [owner] = useState(() => useSyncStore.getState().user?.id)

  const commit = useCallback(
    (finish: boolean) => {
      window.clearTimeout(timer.current)
      const patch = pending.current
      if (!id || useSyncStore.getState().user?.id !== owner) return
      // Keep a blank title editable during typing, but revert it on blur.
      const blank = patch.title !== undefined && !patch.title.trim()
      const next: Draft = {}
      if (patch.title !== undefined && !blank) next.title = patch.title
      if (patch.description_md !== undefined) next.description_md = patch.description_md
      pending.current = blank && !finish ? { title: patch.title } : {}
      if (Object.keys(next).length) useTaskStore.getState().updateTask(id, next)
    },
    [id, owner]
  )

  function flush() {
    commit(true)
    setDraft({})
  }

  function edit(patch: Draft) {
    pending.current = { ...pending.current, ...patch }
    setDraft(pending.current)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      commit(false)
      setDraft(pending.current)
    }, 300)
  }

  useLayoutEffect(() => {
    const save = () => commit(true)
    window.addEventListener('pagehide', save)
    return () => {
      window.removeEventListener('pagehide', save)
      save()
    }
  }, [commit])

  return { draft, edit, flush }
}

interface TaskDetailPanelProps {
  task: Task | null
  onClose?: () => void
  className?: string
}

export function TaskDetailPanel({ task, onClose, className }: TaskDetailPanelProps) {
  const { draft, edit, flush } = useTaskDraft(task?.id)
  const phone = useIsMobileViewport()
  const page = useSettingsStore((s) => s.cloud.mobile.page)
  const [tab, select] = useState('')
  // Keep the sheet in place across input blur. A height change between pointerdown
  // and click can otherwise send a tap on the date button to the backdrop.
  const [editing, setEditing] = useState(false)
  useBackLayer(phone && !!tab, () => select(''))
  const toggle = (key: string) => {
    setEditing(false)
    select((current) => (key === current ? '' : key))
  }
  const { t, language, locale, m } = useTranslation()
  const projects = useTaskStore((s) => s.projects)
  const allTasks = useTaskStore((s) => s.tasks)
  const updateTask = useTaskStore((s) => s.updateTask)
  const setTaskStatus = useTaskStore((s) => s.setTaskStatus)
  const toggleTaskComplete = useTaskStore((s) => s.toggleTaskComplete)
  const addSubtask = useTaskStore((s) => s.addSubtask)
  const toggleSubtask = useTaskStore((s) => s.toggleSubtask)
  const updateSubtask = useTaskStore((s) => s.updateSubtask)
  const deleteSubtask = useTaskStore((s) => s.deleteSubtask)
  const addTagToTask = useTaskStore((s) => s.addTagToTask)
  const removeTagFromTask = useTaskStore((s) => s.removeTagFromTask)
  const setActiveSection = useUiStore((s) => s.setActiveSection)

  const setLinkedTaskId = useFocusStore((s) => s.setLinkedTaskId)
  const startTimer = useFocusStore((s) => s.startTimer)

  const pomodoroEnabled = useSettingsStore((s) => s.cloud.enabledModules.pomodoro)
  const note = useSettingsStore((s) => task && s.cloud.mobile.tasks[task.id]?.note)
  const timeFormat = useSettingsStore((s) => s.cloud.timeFormat)

  const [mdMode, setMdMode] = useState<'edit' | 'preview'>('preview')
  const [newSubtask, setNewSubtask] = useState('')
  const [newTag, setNewTag] = useState('')

  const recurrenceOptions = useMemo(() => getRecurrenceOptions(t), [t])

  const suggestedTags = useMemo(() => {
    if (!task) return []
    const set = new Set<string>()
    for (const item of allTasks) {
      for (const tag of item.tags) {
        if (!task.tags.includes(tag)) {
          set.add(tag)
        }
      }
    }
    return Array.from(set).slice(0, 8)
  }, [allTasks, task])

  const sortedProjects = useMemo(() => [...projects].sort((a, b) => a.order - b.order), [projects])

  if (!task) {
    return (
      <aside
        className={cn('flex h-full flex-col items-center justify-center bg-card/45 p-6', className)}
      >
        <EmptyState
          variant="detail"
          title={t.tasks.noTaskSelected}
          description={t.tasks.noTaskSelectedHint}
        />
      </aside>
    )
  }

  const prio = PRIORITY_META[task.priority]
  const completedSubtasks = task.subtasks.filter((s) => s.is_completed).length
  const totalSubtasks = task.subtasks.length
  const subtaskPercent =
    totalSubtasks > 0 ? Math.round((completedSubtasks / totalSubtasks) * 100) : 0

  const handleAddSubtask = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newSubtask.trim()) return
    addSubtask(task.id, newSubtask)
    setNewSubtask('')
  }

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTag.trim()) return
    addTagToTask(task.id, newTag)
    setNewTag('')
  }

  const handleRequestDelete = () => {
    flush()
    requestTaskDeletion(task.id, onClose)
  }

  const handleStartFocus = () => {
    flush()
    if (phone) onClose?.()
    setLinkedTaskId(task.id)
    if (pomodoroEnabled) {
      setActiveSection('pomodoro')
    }
    startTimer()
  }

  const formatTimestamp = (iso: string): string => {
    const date = new Date(iso)
    if (Number.isNaN(date.getTime())) return ''
    try {
      return date.toLocaleString(locale, {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: isTwelveHourClock(timeFormat),
      })
    } catch {
      return ''
    }
  }

  return (
    <aside
      onFocusCapture={(e) => {
        if (
          phone &&
          !page &&
          !tab &&
          e.target.matches('input,textarea') &&
          e.currentTarget.contains(e.target)
        )
          setEditing(true)
      }}
      className={cn(
        phone && (!!tab || editing) && 'task-expanded',
        'detail-card flex h-full flex-col bg-card text-card-foreground',
        className
      )}
    >
      {phone ? (
        <header className="task-top">
          {page && (
            <button aria-label={t.common.back} onClick={onClose}>
              <ArrowLeft />
            </button>
          )}
          <button className="task-project" onClick={() => toggle('details')}>
            {projects.find((p) => p.id === task.project_id)?.name ?? t.nav.inbox}{' '}
            <ChevronDown size={14} />
          </button>
          <Select
            value={String(task.priority)}
            onValueChange={(val) => updateTask(task.id, { priority: Number(val) as Priority })}
          >
            <SelectTrigger
              aria-label={getPriorityLabel(task.priority, t)}
              className="h-7 w-auto gap-1.5 border-transparent bg-secondary/70 px-2 text-xs hover:bg-secondary"
            >
              <Flag
                size={20}
                aria-label={getPriorityLabel(task.priority, t)}
                className={prio.colorClass}
              />
            </SelectTrigger>
            <SelectContent>
              {([3, 2, 1, 0] as const).map((p) => (
                <SelectItem key={p} value={String(p)}>
                  <span className="flex items-center gap-2">
                    <Flag className={cn('h-3.5 w-3.5', PRIORITY_META[p].colorClass)} />
                    <span>{getPriorityLabel(p, t)}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <button aria-label={t.nav.more} onClick={() => toggle('menu')}>
            <EllipsisVertical />
          </button>
        </header>
      ) : (
        <div className="flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-border/80 px-4">
          <div className="flex items-center gap-2">
            {!note && (
              <button
                type="button"
                onClick={() => toggleTaskComplete(task.id)}
                aria-label={task.title}
                className={cn(
                  'flex h-5 w-5 items-center justify-center rounded-full border-[1.75px] transition-colors',
                  task.is_completed
                    ? 'border-primary bg-primary text-primary-foreground'
                    : prio.borderClass
                )}
              >
                {task.is_completed && <Check className="h-3 w-3 stroke-[3]" />}
              </button>
            )}

            <Select
              value={String(task.priority)}
              onValueChange={(val) => updateTask(task.id, { priority: Number(val) as Priority })}
            >
              <SelectTrigger
                aria-label={getPriorityLabel(task.priority, t)}
                className="h-7 w-auto gap-1.5 border-transparent bg-secondary/70 px-2 text-xs hover:bg-secondary"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {([3, 2, 1, 0] as const).map((p) => (
                  <SelectItem key={p} value={String(p)}>
                    <span className="flex items-center gap-2">
                      <Flag className={cn('h-3.5 w-3.5', PRIORITY_META[p].colorClass)} />
                      <span>{getPriorityLabel(p, t)}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-1">
            {!task.is_completed && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleStartFocus}
                className="h-7 gap-1 px-2 text-[11px]"
              >
                <Play className="h-3 w-3 text-primary" />
                <span className="hidden sm:inline">{t.tasks.startFocusOnTask}</span>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={handleRequestDelete}
              title={t.tasks.deleteTask}
              aria-label={t.tasks.deleteTask}
              className="text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
            {onClose && (
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={onClose}
                title={t.common.close}
                aria-label={t.common.close}
                className="text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="md:hidden" />
                <X className="hidden md:block h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      )}
      {phone && (
        <div className="task-when">
          {!note && (
            <button
              aria-label={task.is_completed ? t.tasks.markIncomplete : t.tasks.markComplete}
              onClick={() => {
                triggerHaptic()
                toggleTaskComplete(task.id)
              }}
            >
              {task.is_completed ? <CheckSquare /> : <Square />}
            </button>
          )}
          <button className="flex-1" onClick={() => toggle('details')}>
            {task.due_date
              ? formatHumanDate(task.due_date, language) + ' ' + (task.due_time ?? '')
              : t.tasks.dueDate + ' · ' + m('reminders')}
          </button>
        </div>
      )}
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <div>
          <input
            type="text"
            value={draft.title ?? task.title}
            onBlur={flush}
            onChange={(e) => edit({ title: e.target.value })}
            placeholder={t.tasks.taskTitlePlaceholder}
            className={cn(
              'w-full bg-transparent text-base font-semibold leading-snug text-foreground placeholder:text-muted-foreground focus:outline-none',
              task.is_completed && 'text-muted-foreground line-through'
            )}
          />
        </div>

        {phone && tab === 'menu' && (
          <div className="prefs">
            <div className="flex justify-between">
              {!task.is_completed && (
                <button className="pill" onClick={handleStartFocus}>
                  <Play size={16} />
                  {t.pomodoro.focus}
                </button>
              )}
              <button className="pill" onClick={handleRequestDelete}>
                <Trash2 size={16} />
                {t.common.delete}
              </button>
            </div>
            <TaskExtras task={task} />
          </div>
        )}
        {phone && tab === 'files' && <TaskFiles id={task.id} />}
        {!phone && <TaskExtras key={task.id} task={task} />}
        {(!phone || tab === 'details') && (
          <>
            {' '}
            <div className="space-y-3 rounded-xl border border-border/80 bg-background/50 p-3">
              {!note && (
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <CircleDot className="h-3.5 w-3.5" />
                    {t.tasks.status}
                  </span>
                  <div className="w-44">
                    <Select
                      value={task.status}
                      onValueChange={(val) => setTaskStatus(task.id, val as TaskStatus)}
                    >
                      <SelectTrigger className="h-7 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="todo">{t.tasks.statusTodo}</SelectItem>
                        <SelectItem value="in_progress">{t.tasks.statusInProgress}</SelectItem>
                        <SelectItem value="done">{t.tasks.statusDone}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-2.5">
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <FolderOpen className="h-3.5 w-3.5" />
                  {t.tasks.project}
                </span>
                <div className="w-44">
                  <Select
                    value={task.project_id ?? '__inbox__'}
                    onValueChange={(val) =>
                      updateTask(task.id, { project_id: val === '__inbox__' ? null : val })
                    }
                  >
                    <SelectTrigger className="h-7 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__inbox__">{t.nav.inbox}</SelectItem>
                      {sortedProjects.map((proj) => (
                        <SelectItem key={proj.id} value={proj.id}>
                          <span className="flex items-center gap-2">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: proj.color }}
                            />
                            {proj.name}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {(task.focused_minutes > 0 || task.pomodoro_sessions > 0) && (
                <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-2.5">
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Timer className="h-3.5 w-3.5 text-primary" />
                    {t.tasks.focusSpent}
                  </span>
                  <span className="text-xs font-semibold tabular-nums text-primary">
                    {formatDuration(task.focused_minutes, language)} · {task.pomodoro_sessions}{' '}
                    {t.tasks.sessionsCount}
                  </span>
                </div>
              )}

              <div className="space-y-2 border-t border-border/60 pt-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Calendar className="h-3.5 w-3.5" />
                    {t.tasks.dueDate}
                  </span>
                  <div className="task-shortcuts flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateTask(task.id, { due_date: getTodayISO() })}
                      className="rounded px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      {t.common.today}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateTask(task.id, { due_date: addDaysISO(1) })}
                      className="rounded px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      {t.common.tomorrow}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateTask(task.id, { due_date: addDaysISO(7) })}
                      className="rounded px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      {t.tasks.plus7Days}
                    </button>
                    {(task.due_date || task.due_time) && (
                      <button
                        type="button"
                        onClick={() => updateTask(task.id, { due_date: null, due_time: null })}
                        title={t.tasks.clearDate}
                        className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-destructive"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <DateField
                    type="date"
                    value={task.due_date ?? ''}
                    onChange={(e) =>
                      updateTask(task.id, {
                        due_date: e.target.value || null,
                        ...(!e.target.value ? { due_time: null } : {}),
                      })
                    }
                    className="h-8 w-full rounded-md border border-input bg-card px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring/50"
                  />
                  <div className="relative flex items-center">
                    <Clock className="max-md:hidden pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground" />
                    <DateField
                      type="time"
                      value={task.due_time ?? ''}
                      onChange={(e) =>
                        updateTask(task.id, {
                          due_time: e.target.value ? e.target.value : null,
                          due_date:
                            e.target.value && !task.due_date ? getTodayISO() : task.due_date,
                        })
                      }
                      className="h-8 w-full rounded-md border border-input bg-card pl-8 pr-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring/50"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-border/60 pt-2.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Timer className="h-3.5 w-3.5" />
                    {t.tasks.duration}
                  </span>
                  <span className="text-xs font-medium text-foreground/80">
                    {task.duration_min
                      ? formatDuration(task.duration_min, language)
                      : t.tasks.notSpecified}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {DURATION_PRESET_MINUTES.map((minutes) => {
                    const selected = task.duration_min === minutes
                    return (
                      <button
                        key={minutes}
                        type="button"
                        onClick={() =>
                          updateTask(task.id, {
                            duration_min: selected ? null : minutes,
                          })
                        }
                        className={cn(
                          'rounded-md border px-2 py-0.5 text-[11px] transition-colors',
                          selected
                            ? 'border-primary bg-primary/15 font-medium text-primary'
                            : 'border-border/70 text-muted-foreground hover:bg-accent hover:text-foreground'
                        )}
                      >
                        {formatDuration(minutes, language)}
                      </button>
                    )
                  })}
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    placeholder={t.common.minutesShort}
                    value={task.duration_min ?? ''}
                    onChange={(e) => {
                      const val = e.target.value.trim()
                      if (!val) {
                        updateTask(task.id, { duration_min: null })
                        return
                      }
                      const num = Number(val)
                      if (!Number.isNaN(num) && num > 0 && num <= 1440) {
                        updateTask(task.id, { duration_min: Math.round(num) })
                      }
                    }}
                    className="h-6 w-14 rounded-md border border-input bg-card px-1.5 text-[11px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-2.5">
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Repeat className="h-3.5 w-3.5" />
                  {t.tasks.recurrence}
                </span>
                <div className="w-44">
                  <Select
                    value={task.recurrence ?? 'none'}
                    onValueChange={(val) =>
                      updateTask(task.id, {
                        recurrence: val === 'none' ? null : (val as Recurrence),
                      })
                    }
                  >
                    <SelectTrigger className="h-7 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {recurrenceOptions.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </>
        )}
        {(!phone || !tab) && (
          <>
            {' '}
            <div className="space-y-2 task-description">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t.tasks.descriptionMd}
                </span>
                <div className="inline-flex rounded-md border border-border bg-background p-0.5">
                  <button
                    type="button"
                    onClick={() => setMdMode('edit')}
                    className={cn(
                      'inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] transition-colors',
                      mdMode === 'edit'
                        ? 'bg-accent font-medium text-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <Pencil className="h-3 w-3" />
                    {t.tasks.editMd}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMdMode('preview')}
                    className={cn(
                      'inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] transition-colors',
                      mdMode === 'preview'
                        ? 'bg-accent font-medium text-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <Eye className="h-3 w-3" />
                    {t.tasks.previewMd}
                  </button>
                </div>
              </div>

              {mdMode === 'edit' ? (
                <Textarea
                  value={draft.description_md ?? task.description_md}
                  autoFocus={phone}
                  onBlur={() => {
                    flush()
                    if (phone) setMdMode('preview')
                  }}
                  onChange={(e) => edit({ description_md: e.target.value })}
                  placeholder={t.tasks.mdPlaceholder}
                  className="min-h-[120px] resize-y bg-background/50 font-mono text-xs leading-relaxed"
                />
              ) : task.description_md.trim() ? (
                <div
                  onClick={() => setMdMode('edit')}
                  className="markdown-body cursor-text rounded-lg border border-border/70 bg-background/40 p-3 transition-colors hover:border-border"
                >
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      a: ({ href, children }) => (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {children}
                        </a>
                      ),
                    }}
                  >
                    {task.description_md}
                  </ReactMarkdown>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setMdMode('edit')}
                  className="task-description-empty w-full rounded-lg border border-dashed border-border/80 px-3 py-4 text-left text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                >
                  {t.tasks.addMdHint}
                </button>
              )}
            </div>
          </>
        )}
        {(!phone || tab === 'checks' || (!tab && task.subtasks.length > 0)) && (
          <>
            {' '}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <ListChecks className="h-3.5 w-3.5" />
                  {t.tasks.subtasks}
                </span>
                {totalSubtasks > 0 && (
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {completedSubtasks} / {totalSubtasks} ({subtaskPercent}%)
                  </span>
                )}
              </div>

              {totalSubtasks > 0 && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-300"
                    style={{ width: `${subtaskPercent}%` }}
                  />
                </div>
              )}

              <div className="space-y-1">
                {task.subtasks.map((sub) => (
                  <div
                    key={sub.id}
                    className="group flex items-center gap-2 rounded-lg px-1.5 py-1 transition-colors hover:bg-accent/50"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSubtask(task.id, sub.id)}
                      aria-label={sub.title}
                      className={cn(
                        'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                        sub.is_completed
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-muted-foreground/50 hover:border-foreground'
                      )}
                    >
                      {sub.is_completed && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                    </button>
                    <input
                      type="text"
                      value={sub.title}
                      onChange={(e) => updateSubtask(task.id, sub.id, e.target.value)}
                      className={cn(
                        'min-w-0 flex-1 bg-transparent text-xs focus:outline-none',
                        sub.is_completed ? 'text-muted-foreground line-through' : 'text-foreground'
                      )}
                    />
                    <button
                      type="button"
                      onClick={() => deleteSubtask(task.id, sub.id)}
                      aria-label={t.common.delete}
                      className="rounded p-0.5 text-muted-foreground opacity-70 transition-opacity hover:text-destructive focus:opacity-100 md:opacity-0 md:group-hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddSubtask} className="flex items-center gap-1.5">
                <Input
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  placeholder={t.tasks.addSubtaskPlaceholder}
                  className="h-8 bg-background/50 text-xs"
                />
                <Button
                  type="submit"
                  size="icon-sm"
                  variant="secondary"
                  disabled={!newSubtask.trim()}
                  aria-label={t.common.add}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </form>
            </div>
          </>
        )}
        {(!phone || tab === 'tags' || (!tab && task.tags.length > 0)) && (
          <>
            {' '}
            <div className="space-y-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Hash className="h-3.5 w-3.5" />
                {t.tasks.tags}
              </span>

              {task.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {task.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-md bg-primary/12 px-2 py-0.5 text-xs font-medium text-primary"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => removeTagFromTask(task.id, tag)}
                        aria-label={tag}
                        className="rounded hover:text-foreground"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <form onSubmit={handleAddTag} className="flex items-center gap-1.5">
                <Input
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  placeholder={t.tasks.newTagPlaceholder}
                  className="h-8 bg-background/50 text-xs"
                />
                <Button
                  type="submit"
                  size="icon-sm"
                  variant="secondary"
                  disabled={!newTag.trim()}
                  aria-label={t.common.add}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </form>

              {suggestedTags.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {suggestedTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => addTagToTask(task.id, tag)}
                      className="rounded border border-border/70 px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                    >
                      +#{tag}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
      {phone && (
        <footer className="task-tools">
          <button aria-label={t.tasks.tags} onClick={() => toggle('tags')}>
            <Tag />
          </button>
          <button aria-label={t.tasks.subtasks} onClick={() => toggle('checks')}>
            <ListChecks />
          </button>
          <button aria-label={m('attachment')} onClick={() => toggle('files')}>
            <Paperclip />
          </button>
          <button aria-label={t.common.close} onClick={onClose}>
            <Check />
          </button>
        </footer>
      )}
      {!phone && (task.created_at !== SEED_EPOCH_ISO || task.updated_at !== SEED_EPOCH_ISO) && (
        <div className="flex shrink-0 items-center justify-between border-t border-border/70 px-4 py-2 text-[11px] text-muted-foreground">
          {task.created_at !== SEED_EPOCH_ISO && (
            <span>
              {t.tasks.createdAt}: {formatTimestamp(task.created_at)}
            </span>
          )}
          {task.updated_at !== SEED_EPOCH_ISO && (
            <span>
              {t.tasks.updatedAt}: {formatTimestamp(task.updated_at)}
            </span>
          )}
        </div>
      )}
    </aside>
  )
}
