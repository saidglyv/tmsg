import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { useMemo, useState, type RefObject } from 'react'
import { Calendar, Clock, Flag, Folder, Hash, Plus } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { PRIORITY_META, getPriorityLabel } from '@/lib/constants'
import { formatHumanDate, formatTimeDisplay, getTodayISO } from '@/lib/date-utils'
import { parseSmartTaskInput } from '@/lib/smart-parser'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { Priority } from '@/types'

interface QuickAddTaskProps {
  inputRef: RefObject<HTMLInputElement | null>
}

export function QuickAddTask({ inputRef }: QuickAddTaskProps) {
  const { t, language } = useTranslation()
  const activeView = useUiStore((s) => s.activeView)
  const projects = useTaskStore((s) => s.projects)
  const addTask = useTaskStore((s) => s.addTask)
  const selectTask = useUiStore((s) => s.selectTask)
  const setActiveView = useUiStore((s) => s.setActiveView)

  const enableNlp = useSettingsStore((s) => s.cloud.enableNlp)
  const defaultProjectId = useSettingsStore((s) => s.cloud.defaultProjectId)
  const defaultPriority = useSettingsStore((s) => s.cloud.defaultPriority)
  const defaultDueDate = useSettingsStore((s) => s.cloud.defaultDueDate)

  const [value, setValue] = useState('')
  const [manualPriority, setManualPriority] = useState<Priority | null>(null)

  const parsed = useMemo(() => {
    if (!enableNlp || !value.trim()) return null
    return parseSmartTaskInput(value, projects)
  }, [enableNlp, value, projects])

  const effectivePriority: Priority = parsed?.priority ?? manualPriority ?? defaultPriority

  const matchedProject = useMemo(() => {
    if (!parsed?.project_id) return null
    return projects.find((p) => p.id === parsed.project_id) ?? null
  }, [parsed, projects])

  const cyclePriority = () => {
    const current = manualPriority ?? defaultPriority
    const next = ((current + 1) % 4) as Priority
    setManualPriority(next)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const raw = value.trim()
    if (!raw) return

    const result = enableNlp ? parseSmartTaskInput(raw, projects) : null
    const today = getTodayISO()

    let project_id: string | null = result?.project_id ?? null
    let fallbackDueDate: string | null = defaultDueDate === 'today' ? today : null

    if (!project_id) {
      if (activeView.type === 'project') {
        project_id = activeView.id
      } else if (activeView.id === 'inbox') {
        project_id = null
      } else {
        project_id = defaultProjectId
      }
    }

    if (activeView.type === 'smart' && (activeView.id === 'today' || activeView.id === 'next7')) {
      fallbackDueDate = today
    }

    const created = addTask({
      title: result ? result.title : raw,
      project_id,
      due_date: result?.due_date ?? fallbackDueDate,
      due_time: result?.due_time ?? null,
      priority: result?.priority ?? manualPriority ?? defaultPriority,
      tags: result?.tags ?? [],
    })

    if (activeView.type === 'smart' && activeView.id === 'completed') {
      setActiveView({ type: 'smart', id: 'inbox' })
    }

    if (window.innerWidth >= 768) {
      selectTask(created.id)
    }

    setValue('')
    setManualPriority(null)
  }

  const hasPreviewChips =
    parsed !== null &&
    (parsed.due_date !== null ||
      parsed.due_time !== null ||
      parsed.priority !== null ||
      (manualPriority !== null && manualPriority > 0) ||
      matchedProject !== null ||
      parsed.tags.length > 0)

  return (
    <form onSubmit={handleSubmit} className="space-y-1.5">
      <div className="group flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 shadow-xs transition-colors focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/15">
        <Plus className="h-4 w-4 shrink-0 text-primary" />
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={
            enableNlp ? t.tasks.quickAddPlaceholder : t.tasks.quickAddPlaceholderNlpOff
          }
          className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground/80 focus:outline-none"
        />

        <button
          type="button"
          onClick={cyclePriority}
          title={getPriorityLabel(effectivePriority, t)}
          aria-label={t.tasks.changePriority}
          className={cn(
            'rounded-md p-1 transition-colors hover:bg-accent',
            PRIORITY_META[effectivePriority].colorClass
          )}
        >
          <Flag className="h-3.5 w-3.5" />
        </button>

        {value.trim().length > 0 && (
          <button
            type="submit"
            className="shrink-0 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t.tasks.enter}
          </button>
        )}
      </div>

      {hasPreviewChips && parsed && (
        <div className="flex flex-wrap items-center gap-1.5 px-1 text-[11px]">
          <span className="text-muted-foreground">{t.tasks.recognized}</span>
          {parsed.due_date && (
            <span className="inline-flex items-center gap-1 rounded-md bg-primary/15 px-1.5 py-0.5 font-medium text-primary">
              <Calendar className="h-3 w-3" />
              {formatHumanDate(parsed.due_date, language)}
            </span>
          )}
          {parsed.due_time && (
            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 px-1.5 py-0.5 font-medium text-indigo-400">
              <Clock className="h-3 w-3" />
              {formatTimeDisplay(parsed.due_time)}
            </span>
          )}
          {matchedProject && (
            <span
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium"
              style={{
                backgroundColor: `color-mix(in srgb, ${matchedProject.color} 18%, transparent)`,
                color: matchedProject.color,
              }}
            >
              <Folder className="h-3 w-3" />
              {matchedProject.name}
            </span>
          )}
          {effectivePriority > 0 && (
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium',
                PRIORITY_META[effectivePriority].bgClass
              )}
            >
              <Flag className="h-3 w-3" />
              {getPriorityLabel(effectivePriority, t)}
            </span>
          )}
          {parsed.tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-0.5 rounded-md bg-secondary px-1.5 py-0.5 text-secondary-foreground"
            >
              <Hash className="h-2.5 w-2.5" />
              {tag}
            </span>
          ))}
        </div>
      )}
    </form>
  )
}
