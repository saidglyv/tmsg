import { useTodayISO } from '@/hooks/useTodayISO'
import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { useMemo, useState, type RefObject } from 'react'
import { Calendar, Clock, Flag, Folder, Hash, Plus } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { PRIORITY_META, getPriorityLabel } from '@/lib/constants'
import { formatHumanDate, formatTimeDisplay } from '@/lib/date-utils'
import { resolveTaskInput } from '@/lib/task-input'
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

  const cloud = useSettingsStore((s) => s.cloud)
  const { enableNlp, defaultPriority } = cloud

  const [value, setValue] = useState('')
  const [manualPriority, setManualPriority] = useState<Priority | null>(null)

  const todayISO = useTodayISO()
  const { parsed, input } = useMemo(() => resolveTaskInput(value, {
    cloud, projects, activeView, today: todayISO, manualPriority,
  }), [value, cloud, projects, activeView, todayISO, manualPriority])
  const effectivePriority = input.priority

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
    if (!input.title) return
    const created = addTask(input)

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
