import { ShareText } from '@/components/ui/DeviceActions'
import { requestTaskDeletion } from '@/lib/task-deletion'
import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { AnimatePresence, motion } from 'framer-motion'
import { Calendar, Check, CheckCheck, Flag, FolderOpen, Trash2, X } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useTranslation } from '@/i18n/useTranslation'
import { PRIORITY_META, getPriorityLabel } from '@/lib/constants'
import { addDaysISO, getTodayISO } from '@/lib/date-utils'
import { useShouldReduceMotion } from '@/lib/use-reduced-motion'
import { cn } from '@/lib/utils'
import type { Priority } from '@/types'

interface BulkActionBarProps {
  visibleTaskIds: string[]
}

export function BulkActionBar({ visibleTaskIds }: BulkActionBarProps) {
  const { t } = useTranslation()
  const reduceMotion = useShouldReduceMotion()
  const selectedIds = useUiStore((s) => s.selectedTaskIds)
  const projects = useTaskStore((s) => s.projects)
  const selectAllTasks = useUiStore((s) => s.selectAllTasks)
  const clearTaskSelection = useUiStore((s) => s.clearTaskSelection)
  const bulkCompleteTasks = useTaskStore((s) => s.bulkCompleteTasks)
  const bulkUpdateTasks = useTaskStore((s) => s.bulkUpdateTasks)

  const tasks = useTaskStore((s) => s.tasks)
  const count = selectedIds.length
  const allVisibleSelected =
    visibleTaskIds.length > 0 && visibleTaskIds.every((id) => selectedIds.includes(id))

  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
          transition={{ duration: reduceMotion ? 0 : 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="fixed bottom-[76px] left-1/2 z-40 flex w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-popover/98 px-3 py-2 text-xs text-popover-foreground shadow-2xl backdrop-blur-md md:bottom-5"
        >
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-primary/15 px-2 py-0.5 font-semibold tabular-nums text-primary">
              {t.bulk.selectedCount.replace('{count}', String(count))}
            </span>
            <ShareText
              text={tasks
                .filter((x) => selectedIds.includes(x.id))
                .map((x) => '• ' + x.title)
                .join('\n')}
            />
            {!allVisibleSelected && visibleTaskIds.length > 1 && (
              <button
                type="button"
                onClick={() => selectAllTasks(visibleTaskIds)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.bulk.selectAll}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => bulkCompleteTasks(selectedIds)}
              title={t.bulk.completeSelected}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-500/14 px-2.5 py-1 font-medium text-emerald-600 transition-colors hover:bg-emerald-500/22 dark:text-emerald-400"
            >
              <Check className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.bulk.completeSelected}</span>
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  title={t.bulk.scheduleSelected}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-border/80 bg-card px-2.5 py-1 font-medium text-foreground transition-colors hover:bg-accent"
                >
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="hidden sm:inline">{t.bulk.scheduleSelected}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="center" side="top">
                <DropdownMenuItem
                  onClick={() => bulkUpdateTasks(selectedIds, { due_date: getTodayISO() })}
                >
                  {t.common.today}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => bulkUpdateTasks(selectedIds, { due_date: addDaysISO(1) })}
                >
                  {t.common.tomorrow}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => bulkUpdateTasks(selectedIds, { due_date: addDaysISO(7) })}
                >
                  {t.tasks.plus7Days}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => bulkUpdateTasks(selectedIds, { due_date: null, due_time: null })}
                >
                  {t.tasks.clearDate}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  title={t.bulk.prioritySelected}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-border/80 bg-card px-2.5 py-1 font-medium text-foreground transition-colors hover:bg-accent"
                >
                  <Flag className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="hidden sm:inline">{t.bulk.prioritySelected}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="center" side="top">
                {([3, 2, 1, 0] as ReadonlyArray<Priority>).map((p) => (
                  <DropdownMenuItem
                    key={p}
                    onClick={() => bulkUpdateTasks(selectedIds, { priority: p })}
                  >
                    <Flag className={cn('h-3.5 w-3.5', PRIORITY_META[p].colorClass)} />
                    <span>{getPriorityLabel(p, t)}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  title={t.bulk.projectSelected}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-border/80 bg-card px-2.5 py-1 font-medium text-foreground transition-colors hover:bg-accent"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="hidden sm:inline">{t.bulk.projectSelected}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="center" side="top">
                <DropdownMenuItem onClick={() => bulkUpdateTasks(selectedIds, { project_id: null })}>
                  {t.nav.inbox}
                </DropdownMenuItem>
                {projects.length > 0 && <DropdownMenuSeparator />}
                {projects.map((p) => (
                  <DropdownMenuItem
                    key={p.id}
                    onClick={() => bulkUpdateTasks(selectedIds, { project_id: p.id })}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
                    <span>{p.name}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <button
              type="button"
              onClick={() => requestTaskDeletion(selectedIds)}
              title={t.bulk.deleteSelected}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-destructive/12 px-2.5 py-1 font-medium text-destructive transition-colors hover:bg-destructive/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.bulk.deleteSelected}</span>
            </button>

            <button
              type="button"
              onClick={clearTaskSelection}
              aria-label={t.bulk.clearSelection}
              title={t.bulk.clearSelection}
              className="ml-0.5 flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
