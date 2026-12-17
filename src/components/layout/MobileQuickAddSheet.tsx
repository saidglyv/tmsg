import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUp, Calendar, Clock, Flag, Folder, Hash } from 'lucide-react'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet'
import { useTranslation } from '@/i18n/useTranslation'
import { PRIORITY_META, getPriorityLabel } from '@/lib/constants'
import { addDaysISO, formatHumanDate, formatTimeDisplay, getTodayISO } from '@/lib/date-utils'
import { triggerHaptic } from '@/lib/haptics'
import { parseSmartTaskInput } from '@/lib/smart-parser'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type { Priority } from '@/types'

export function MobileQuickAddSheet() {
  const { t, language } = useTranslation()
  const open = useTaskStore((s) => s.isMobileQuickAddOpen)
  const setOpen = useTaskStore((s) => s.setMobileQuickAddOpen)
  const activeView = useTaskStore((s) => s.activeView)
  const projects = useTaskStore((s) => s.projects)
  const addTask = useTaskStore((s) => s.addTask)

  const enableNlp = useSettingsStore((s) => s.cloud.enableNlp)
  const defaultProjectId = useSettingsStore((s) => s.cloud.defaultProjectId)
  const defaultPriority = useSettingsStore((s) => s.cloud.defaultPriority)
  const defaultDueDate = useSettingsStore((s) => s.cloud.defaultDueDate)

  const [value, setValue] = useState('')
  const [manualPriority, setManualPriority] = useState<Priority | null>(null)
  const [manualDate, setManualDate] = useState<string | null>(null)
  const [manualProjectId, setManualProjectId] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (open) {
      setValue('')
      setManualPriority(null)
      setManualDate(null)
      setManualProjectId(
        activeView.type === 'project' ? activeView.id : defaultProjectId
      )
      window.setTimeout(() => {
        inputRef.current?.focus()
      }, 40)
    }
  }, [open, activeView, defaultProjectId])

  const parsed = useMemo(() => {
    if (!enableNlp || !value.trim()) return null
    return parseSmartTaskInput(value, projects)
  }, [enableNlp, value, projects])

  const todayISO = getTodayISO()
  const tomorrowISO = addDaysISO(1)
  const effectivePriority: Priority = parsed?.priority ?? manualPriority ?? defaultPriority
  const effectiveDate =
    parsed?.due_date ??
    manualDate ??
    (activeView.type === 'smart' &&
    (activeView.id === 'today' || activeView.id === 'next7')
      ? todayISO
      : defaultDueDate === 'today'
        ? todayISO
        : null)
  const effectiveProjectId = parsed?.project_id ?? manualProjectId

  const activeProject = useMemo(
    () => (effectiveProjectId ? (projects.find((p) => p.id === effectiveProjectId) ?? null) : null),
    [projects, effectiveProjectId]
  )

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const raw = value.trim()
    if (!raw) return
    const res = enableNlp ? parseSmartTaskInput(raw, projects) : null

    addTask({
      title: res ? res.title : raw,
      project_id: res?.project_id ?? manualProjectId,
      due_date: effectiveDate,
      due_time: res?.due_time ?? null,
      priority: effectivePriority,
      tags: res?.tags ?? [],
    })

    triggerHaptic(12)
    setValue('')
    setOpen(false)
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent
        side="bottom"
        showHandle
        onSwipeClose={() => setOpen(false)}
        className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1"
      >
        <SheetTitle className="sr-only">{t.nav.newTask}</SheetTitle>
        <SheetDescription className="sr-only">{t.tasks.quickAddPlaceholder}</SheetDescription>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={
                enableNlp ? t.tasks.quickAddPlaceholder : t.tasks.quickAddPlaceholderNlpOff
              }
              className="min-h-[44px] flex-1 bg-transparent text-base font-medium text-foreground placeholder:text-muted-foreground/75 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!value.trim()}
              aria-label={t.common.add}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs transition-opacity disabled:opacity-35"
            >
              <ArrowUp className="h-5 w-5" />
            </button>
          </div>

          {parsed && (parsed.due_time || parsed.tags.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {parsed.due_time && (
                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 px-2 py-0.5 font-medium text-indigo-400">
                  <Clock className="h-3 w-3" />
                  {formatTimeDisplay(parsed.due_time)}
                </span>
              )}
              {parsed.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-0.5 rounded-md bg-secondary px-2 py-0.5 text-secondary-foreground"
                >
                  <Hash className="h-2.5 w-2.5" />
                  {tag}
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-2.5">
            <button
              type="button"
              onClick={() =>
                setManualDate(effectiveDate === todayISO ? null : todayISO)
              }
              className={cn(
                'inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors',
                effectiveDate === todayISO
                  ? 'border-primary/60 bg-primary/14 text-primary'
                  : 'border-border bg-background/60 text-muted-foreground'
              )}
            >
              <Calendar className="h-3.5 w-3.5" />
              {t.common.today}
            </button>

            <button
              type="button"
              onClick={() =>
                setManualDate(effectiveDate === tomorrowISO ? null : tomorrowISO)
              }
              className={cn(
                'inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors',
                effectiveDate === tomorrowISO
                  ? 'border-primary/60 bg-primary/14 text-primary'
                  : 'border-border bg-background/60 text-muted-foreground'
              )}
            >
              <Calendar className="h-3.5 w-3.5" />
              {t.common.tomorrow}
            </button>

            {effectiveDate &&
              effectiveDate !== todayISO &&
              effectiveDate !== tomorrowISO && (
                <span className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-primary/50 bg-primary/12 px-2.5 text-xs font-medium text-primary">
                  <Calendar className="h-3.5 w-3.5" />
                  {formatHumanDate(effectiveDate, language)}
                </span>
              )}

            <button
              type="button"
              onClick={() => {
                const next = ((effectivePriority + 1) % 4) as Priority
                setManualPriority(next)
              }}
              aria-label={getPriorityLabel(effectivePriority, t)}
              className={cn(
                'inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors',
                effectivePriority > 0
                  ? cn('border-current/30', PRIORITY_META[effectivePriority].bgClass)
                  : 'border-border bg-background/60 text-muted-foreground'
              )}
            >
              <Flag className={cn('h-3.5 w-3.5', PRIORITY_META[effectivePriority].colorClass)} />
              <span>{PRIORITY_META[effectivePriority].shortLabel}</span>
            </button>

            {projects.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const order = [null, ...projects.map((p) => p.id)]
                  const curIdx = order.indexOf(effectiveProjectId)
                  const nextId = order[(curIdx + 1) % order.length]
                  setManualProjectId(nextId)
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-border bg-background/60 px-2.5 text-xs font-medium text-foreground"
              >
                {activeProject ? (
                  <>
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: activeProject.color }}
                    />
                    <span className="max-w-[110px] truncate">{activeProject.name}</span>
                  </>
                ) : (
                  <>
                    <Folder className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{t.nav.inbox}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}
