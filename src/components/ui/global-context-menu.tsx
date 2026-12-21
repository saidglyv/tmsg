import { createPortal } from 'react-dom'
import { motion, AnimatePresence, useIsPresent } from 'framer-motion'
import { useBackLayer } from '@/lib/layers'
import type { ContextMenuTarget } from '@/stores/useContextMenuStore'
import { configure, useMobile } from '@/stores/mobile'
import { Pin } from 'lucide-react'
import { requestTaskDeletion } from '@/lib/task-deletion'
import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  CheckSquare,
  Copy,
  Flag,
  Pencil,
  Play,
  RotateCcw,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { PRIORITY_META, PROJECT_COLORS } from '@/lib/constants'
import { addDaysISO, getTodayISO } from '@/lib/date-utils'
import { cn } from '@/lib/utils'
import { useContextMenuStore } from '@/stores/useContextMenuStore'
import { useFocusStore } from '@/stores/useFocusStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { Priority } from '@/types'

export function GlobalContextMenu() {
  const target = useContextMenuStore((s) => s.target)
  return createPortal(
    <AnimatePresence>{target && <ContextPopup target={target} />}</AnimatePresence>,
    document.body
  )
}
function ContextPopup({ target }: { target: ContextMenuTarget }) {
  const present = useIsPresent()
  const { t, m } = useTranslation()
  const prefs = useMobile()
  const closeMenu = useContextMenuStore((s) => s.closeMenu)

  const toggleTaskComplete = useTaskStore((s) => s.toggleTaskComplete)
  const updateTask = useTaskStore((s) => s.updateTask)
  const duplicateTask = useTaskStore((s) => s.duplicateTask)
  const toggleTaskSelection = useUiStore((s) => s.toggleTaskSelection)
  const updateProject = useTaskStore((s) => s.updateProject)
  const setActiveSection = useUiStore((s) => s.setActiveSection)

  const setLinkedTaskId = useFocusStore((s) => s.setLinkedTaskId)
  const startTimer = useFocusStore((s) => s.startTimer)
  const pomodoroEnabled = useSettingsStore((s) => s.cloud.enabledModules.pomodoro)

  useBackLayer(present, closeMenu)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [coords, setCoords] = useState<{ left: number; top: number }>({ left: 0, top: 0 })

  useLayoutEffect(() => {
    if (!target) return
    const el = menuRef.current
    const width = el?.offsetWidth ?? 220
    const height = el?.offsetHeight ?? 280
    const maxLeft = Math.max(8, window.innerWidth - width - 8)
    const maxTop = Math.max(8, window.innerHeight - height - 8)
    setCoords({
      left: Math.max(8, Math.min(target.x, maxLeft)),
      top: Math.max(8, Math.min(target.y, maxTop)),
    })
  }, [target])

  useEffect(() => {
    if (!present) return

    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        closeMenu()
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeMenu()
      }
    }
    const handleDismiss = (e: Event) => {
      if (e.target !== menuRef.current) closeMenu()
    }

    window.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('scroll', handleDismiss, true)
    window.addEventListener('blur', handleDismiss)
    window.addEventListener('resize', handleDismiss)

    return () => {
      window.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('scroll', handleDismiss, true)
      window.removeEventListener('blur', handleDismiss)
      window.removeEventListener('resize', handleDismiss)
    }
  }, [present, closeMenu])

  if (!target) return null

  const runAndClose = (fn: () => void) => {
    fn()
    closeMenu()
  }

  if (target.kind === 'project') {
    const { project, onEdit, onDelete } = target
    const pinned = prefs.pins.includes(project.id)
    return (
      <motion.div
        inert={!present}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        transition={{ duration: 0.18 }}
        ref={menuRef}
        role="menu"
        data-state="open"
        style={{ left: `${coords.left}px`, top: `${coords.top}px` }}
        onContextMenu={(e) => e.preventDefault()}
        className="context-popup fixed z-[70] w-52 overflow-hidden rounded-xl border border-border bg-popover p-1.5 text-xs text-popover-foreground shadow-2xl"
      >
        <button
          type="button"
          role="menuitem"
          onClick={() => runAndClose(() => onEdit(project))}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-accent"
        >
          <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
          <span>{t.nav.editProject}</span>
        </button>
        <button
          type="button"
          role="menuitemcheckbox"
          aria-checked={pinned}
          onClick={() =>
            runAndClose(() =>
              configure({
                pins: pinned
                  ? prefs.pins.filter((id) => id !== project.id)
                  : [...prefs.pins, project.id],
              })
            )
          }
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-accent"
        >
          <Pin size={14} className={pinned ? 'text-primary' : 'text-muted-foreground'} />
          {pinned ? '✓ ' : ''}
          {m('pin')}
        </button>

        <div className="my-1 h-px bg-border/70" />

        <div className="px-2.5 py-1">
          <span className="mb-1.5 block text-xs font-medium text-muted-foreground">
            {t.projects.colorLabel}
          </span>
          <div className="grid w-fit grid-cols-4 gap-2">
            {PROJECT_COLORS.map((swatch) => (
              <button
                key={swatch}
                type="button"
                aria-label={swatch}
                onClick={() => runAndClose(() => updateProject(project.id, { color: swatch }))}
                style={{ backgroundColor: swatch }}
                className={cn(
                  'h-4.5 w-4.5 rounded-full transition-transform hover:scale-110',
                  project.color === swatch &&
                    'ring-2 ring-foreground ring-offset-1 ring-offset-popover'
                )}
              />
            ))}
          </div>
        </div>

        <div className="my-1 h-px bg-border/70" />

        <button
          type="button"
          role="menuitem"
          onClick={() => runAndClose(() => onDelete(project))}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-destructive transition-colors hover:bg-destructive/10"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{t.nav.deleteProject}</span>
        </button>
      </motion.div>
    )
  }

  const { task } = target
  const priorities: ReadonlyArray<Priority> = [3, 2, 1, 0]

  return (
    <motion.div
      inert={!present}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.18 }}
      ref={menuRef}
      role="menu"
      data-state="open"
      style={{ left: `${coords.left}px`, top: `${coords.top}px` }}
      onContextMenu={(e) => e.preventDefault()}
      className="context-popup fixed z-[70] w-56 overflow-hidden rounded-xl border border-border bg-popover p-1.5 text-xs text-popover-foreground shadow-2xl"
    >
      {!prefs.tasks[task.id]?.note && (
        <button
          type="button"
          role="menuitem"
          onClick={() => runAndClose(() => toggleTaskComplete(task.id))}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-accent"
        >
          {task.is_completed ? (
            <>
              <RotateCcw className="h-3.5 w-3.5 text-muted-foreground" />
              <span>{t.tasks.markIncomplete}</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              <span>{t.tasks.markComplete}</span>
            </>
          )}
        </button>
      )}

      {!task.is_completed && pomodoroEnabled && (
        <button
          type="button"
          role="menuitem"
          onClick={() =>
            runAndClose(() => {
              setLinkedTaskId(task.id)
              setActiveSection('pomodoro')
              startTimer()
            })
          }
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-accent"
        >
          <Play className="h-3.5 w-3.5 text-primary" />
          <span>{t.tasks.startFocusOnTask}</span>
        </button>
      )}

      <div className="my-1 h-px bg-border/70" />

      <div className="px-2 py-1">
        <div className="grid grid-cols-4 gap-1">
          {priorities.map((p) => {
            const meta = PRIORITY_META[p]
            const active = task.priority === p
            return (
              <button
                key={p}
                type="button"
                onClick={() => runAndClose(() => updateTask(task.id, { priority: p }))}
                className={cn(
                  'flex items-center justify-center gap-1 rounded-md border py-1 text-[11px] font-medium transition-colors',
                  active
                    ? 'border-primary/60 bg-primary/12 text-foreground'
                    : 'border-border/60 text-muted-foreground hover:bg-accent hover:text-foreground'
                )}
              >
                <Flag className={cn('h-3 w-3', meta.colorClass)} />
                <span>{meta.shortLabel}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="my-1 h-px bg-border/70" />

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(() => updateTask(task.id, { due_date: getTodayISO() }))}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-accent"
      >
        <Sun className="h-3.5 w-3.5 text-amber-500" />
        <span>{t.tasks.moveToday}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(() => updateTask(task.id, { due_date: addDaysISO(1) }))}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-accent"
      >
        <CalendarPlus className="h-3.5 w-3.5 text-indigo-400" />
        <span>{t.tasks.moveTomorrow}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(() => updateTask(task.id, { due_date: addDaysISO(7) }))}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-accent"
      >
        <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
        <span>{t.tasks.plus7Days}</span>
      </button>

      {(task.due_date || task.due_time) && (
        <button
          type="button"
          role="menuitem"
          onClick={() => runAndClose(() => updateTask(task.id, { due_date: null, due_time: null }))}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
          <span>{t.tasks.clearDate}</span>
        </button>
      )}

      <div className="my-1 h-px bg-border/70" />

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(() => duplicateTask(task.id))}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-accent"
      >
        <Copy className="h-3.5 w-3.5 text-muted-foreground" />
        <span>{t.tasks.duplicateTask}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(() => toggleTaskSelection(task.id))}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-accent"
      >
        <CheckSquare className="h-3.5 w-3.5 text-muted-foreground" />
        <span>{t.tasks.selectTask}</span>
      </button>

      <div className="my-1 h-px bg-border/70" />

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(() => requestTaskDeletion(task.id))}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-destructive transition-colors hover:bg-destructive/10"
      >
        <Trash2 className="h-3.5 w-3.5" />
        <span>{t.tasks.deleteTask}</span>
      </button>
    </motion.div>
  )
}
