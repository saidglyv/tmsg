import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, CheckCircle2, Circle, Folder, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { useTranslation } from '@/i18n/useTranslation'
import { PRIORITY_META, PROJECT_ICONS } from '@/lib/constants'
import { formatHumanDate } from '@/lib/date-utils'
import { cn } from '@/lib/utils'
import { useTaskStore } from '@/stores/useTaskStore'
import type { Project, Task } from '@/types'

type SearchResultItem =
  | { kind: 'project'; project: Project }
  | { kind: 'task'; task: Task; project: Project | null }

export function GlobalSearchModal() {
  const { t, language } = useTranslation()
  const open = useTaskStore((s) => s.isSearchOpen)
  const setOpen = useTaskStore((s) => s.setSearchOpen)
  const tasks = useTaskStore((s) => s.tasks)
  const projects = useTaskStore((s) => s.projects)
  const setActiveView = useTaskStore((s) => s.setActiveView)
  const selectTask = useTaskStore((s) => s.selectTask)
  const setActiveSection = useTaskStore((s) => s.setActiveSection)

  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>()
    for (const p of projects) map.set(p.id, p)
    return map
  }, [projects])

  const results = useMemo<SearchResultItem[]>(() => {
    const q = query.trim().toLowerCase()
    const items: SearchResultItem[] = []

    const matchedProjects = projects.filter((p) =>
      q ? p.name.toLowerCase().includes(q) : true
    )
    for (const project of matchedProjects.slice(0, q ? 5 : 3)) {
      items.push({ kind: 'project', project })
    }

    const matchedTasks = tasks
      .filter((task) => {
        if (!q) return !task.is_completed
        const projName = task.project_id ? (projectMap.get(task.project_id)?.name ?? '') : ''
        return (
          task.title.toLowerCase().includes(q) ||
          task.description_md.toLowerCase().includes(q) ||
          task.tags.some((tag) => tag.toLowerCase().includes(q)) ||
          projName.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => {
        if (a.is_completed !== b.is_completed) return a.is_completed ? 1 : -1
        return a.order - b.order
      })

    for (const task of matchedTasks.slice(0, 15)) {
      items.push({
        kind: 'task',
        task,
        project: task.project_id ? (projectMap.get(task.project_id) ?? null) : null,
      })
    }

    return items
  }, [query, projects, tasks, projectMap])

  useEffect(() => {
    if (open) {
      setQuery('')
      setActiveIndex(0)
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [open])

  useEffect(() => {
    setActiveIndex(0)
  }, [query])

  const handleSelect = (item: SearchResultItem) => {
    setActiveSection('tasks')
    if (item.kind === 'project') {
      setActiveView({ type: 'project', id: item.project.id })
    } else {
      const { task } = item
      if (task.is_completed) {
        setActiveView({ type: 'smart', id: 'completed' })
      } else if (task.project_id) {
        setActiveView({ type: 'project', id: task.project_id })
      } else {
        setActiveView({ type: 'smart', id: 'inbox' })
      }
      selectTask(task.id)
    }
    setOpen(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (results.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (prev + 1) % results.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) => (prev - 1 + results.length) % results.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const selected = results[activeIndex]
      if (selected) handleSelect(selected)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        hideClose
        className="top-[18%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
      >
        <DialogTitle className="sr-only">{t.common.search}</DialogTitle>
        <DialogDescription className="sr-only">{t.search.placeholder}</DialogDescription>

        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t.search.placeholder}
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ESC
          </kbd>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2">
          {results.length === 0 ? (
            <EmptyState
              variant="search"
              compact
              title={`${t.search.noResults} «${query}»`}
              actions={
                query.trim() ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setQuery('')}
                    className="h-7 text-xs"
                  >
                    {t.search.clearSearchAction}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-0.5">
              {results.map((item, idx) => {
                const isActive = idx === activeIndex

                if (item.kind === 'project') {
                  const Icon = PROJECT_ICONS[item.project.icon] ?? Folder
                  return (
                    <button
                      key={`proj-${item.project.id}`}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelect(item)}
                      className={cn(
                        'flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors',
                        isActive ? 'bg-accent text-foreground' : 'text-foreground/85'
                      )}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon
                          className="h-4 w-4 shrink-0"
                          style={{ color: item.project.color }}
                        />
                        <span className="truncate font-medium">{item.project.name}</span>
                      </span>
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        {t.search.projectBadge}
                      </span>
                    </button>
                  )
                }

                const { task, project } = item
                const prio = PRIORITY_META[task.priority]
                return (
                  <button
                    key={`task-${task.id}`}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelect(item)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors',
                      isActive ? 'bg-accent text-foreground' : 'text-foreground/85'
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {task.is_completed ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                      ) : (
                        <Circle
                          className="h-4 w-4 shrink-0"
                          style={{ color: prio.dotColor }}
                        />
                      )}
                      <div className="min-w-0">
                        <p
                          className={cn(
                            'truncate text-xs font-medium',
                            task.is_completed && 'text-muted-foreground line-through'
                          )}
                        >
                          {task.title}
                        </p>
                        {(task.tags.length > 0 || project) && (
                          <div className="mt-0.5 flex items-center gap-2 text-[10.5px] text-muted-foreground">
                            {project && (
                              <span className="inline-flex items-center gap-1">
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: project.color }}
                                />
                                {project.name}
                              </span>
                            )}
                            {task.tags.slice(0, 3).map((tag) => (
                              <span key={tag}>#{tag}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {task.due_date && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
                        <Calendar className="h-3 w-3" />
                        {formatHumanDate(task.due_date, language)}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-muted/40 px-4 py-2 text-[11px] text-muted-foreground">
          <span>{t.search.footerNav}</span>
          <span>
            {results.length} {t.search.resultsCount}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
