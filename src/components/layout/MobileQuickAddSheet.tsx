import { ToggleSwitch } from '@/components/ui/fields'
import { DateField } from '@/components/ui/DateField'
import { DateGrid } from '@/components/ui/DateField'
import { ResponsiveModal } from '@/components/ui/responsive-modal'
import {
  MoreHorizontal,
  Sunrise,
  CalendarRange,
  Moon,
  Check,
  AlarmClock,
  Repeat,
  ChevronRight,
} from 'lucide-react'
import { saveFiles } from '@/lib/idb-storage'
import { useSyncStore } from '@/stores/useSyncStore'
import { configure } from '@/stores/mobile'
import { ImagePlus, Maximize2, Minimize2, Settings2, X } from 'lucide-react'
import { Dictate } from '@/components/ui/DeviceActions'
import { useBackLayer } from '@/lib/layers'
import { useState, useRef } from 'react'
import {
  ClipboardPaste,
  ArrowUp,
  CalendarDays,
  Flag,
  Tags,
  Folder,
  StickyNote,
  Files,
} from 'lucide-react'
import { Sheet, SheetContent, SheetTitle, SheetDescription } from '@/components/ui/sheet'
import { useTranslation } from '@/i18n/useTranslation'
import { useTaskStore } from '@/stores/useTaskStore'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { taskOptions } from '@/stores/mobile'
import { useUiStore } from '@/stores/useUiStore'
import { resolveTaskInput } from '@/lib/task-input'
import { PRIORITY_META, getPriorityLabel, getRecurrenceOptions } from '@/lib/constants'
import {
  timeStringToMinutes,
  minutesToTimeString,
  getTodayISO,
  addDaysISO,
  formatHumanDate,
} from '@/lib/date-utils'
import { triggerHaptic } from '@/lib/haptics'
import { RepeatExtras } from '@/components/tasks/TaskExtras'
import { applyTemplate } from '@/lib/templates'
import type { Priority, Recurrence } from '@/types'
import type { TaskOptions } from '@/lib/mobile-model'

function Composer({ close }: { close: () => void }) {
  const { t, m, language } = useTranslation()
  const activeView =
    useUiStore((s) => (s.activeSection === 'tasks' ? s.activeView : undefined)) ??
    ({ type: 'smart', id: 'all' } as const)
  const submitted = useRef(false)
  const projects = useTaskStore((s) => s.projects)
  const cloud = useSettingsStore((s) => s.cloud)
  const [more, setMore] = useState(false)
  const [durationTab, showDuration] = useState(false)
  const [detail, setDetail] = useState('')
  const [full, expand] = useState(false)
  const [picture, attach] = useState<File>()
  const [rejected, reject] = useState(false)
  const [pasteError, failPaste] = useState(false)
  const [value, set] = useState(() => useUiStore.getState().draftTitle),
    [description, describe] = useState(''),
    [tags, tag] = useState('')
  const [panel, show] = useState(cloud.mobile.quick ? '' : 'date')
  const [priority, choose] = useState<Priority>()
  const [list, move] = useState<string>()
  const [date, schedule] = useState<string | undefined>(() => useUiStore.getState().draftDate)
  const [time, at] = useState<string>()
  const [duration, block] = useState('')
  const [repeat, cycle] = useState<Recurrence>(null)
  const [extra, options] = useState<TaskOptions>({
    note: activeView.type === 'smart' && activeView.id === 'notes',
  })
  const { input, parsed } = resolveTaskInput(value, { activeView, projects, cloud })
  const day = date ?? input.due_date ?? ''
  const hour = time ?? input.due_time ?? ''
  const startMinute = timeStringToMinutes(hour)
  const project = list ?? input.project_id ?? ''
  const rank = priority ?? input.priority
  const allTags = Array.from(
    new Set([
      ...input.tags,
      ...tags
        .split(/[,\s]+/)
        .map((s) => s.replace(/^#/, ''))
        .filter(Boolean),
    ])
  )
  useBackLayer(more, () => setMore(false))
  useBackLayer(!!panel && panel !== 'date', () => show(''))
  const previousDetail = useRef({ repeat, extra, date })
  const openDetail = (name: string) => {
    previousDetail.current = { repeat, extra, date }
    setDetail(name)
  }
  const original = useRef({ date, time, duration, repeat, extra })
  const cancelDate = () => {
    const prev = original.current
    schedule(prev.date)
    at(prev.time)
    block(prev.duration)
    cycle(prev.repeat)
    options(prev.extra)
    show('')
  }
  const toggle = (key: string) => {
    if (key === 'date') {
      original.current = { date, time, duration, repeat, extra }
      showDuration(false)
    }
    show(key === panel ? '' : key)
  }
  return (
    <form
      className="prefs composer"
      onMouseDown={(e) => {
        const button = (e.target as Element).closest('button[type=button]')
        if (
          button &&
          e.currentTarget.contains(button) &&
          document.activeElement?.matches('input,textarea')
        )
          e.preventDefault()
      }}
      onSubmit={(e) => {
        e.preventDefault()
        if (!input.title.trim() || submitted.current) return
        submitted.current = true
        const task = useTaskStore.getState().addTask({
          ...input,
          priority: rank,
          project_id: project || null,
          due_date: day || (hour ? getTodayISO() : null),
          due_time: hour || null,
          duration_min: +duration || null,
          recurrence: repeat,
          tags: allTags,
          description_md: description,
        })
        if (
          extra.zone ||
          extra.note ||
          extra.reminders ||
          extra.insist !== undefined ||
          repeat ||
          (activeView.type === 'smart' && activeView.id === 'notes')
        )
          taskOptions(task.id, extra)
        if (picture) {
          const owner = useSyncStore.getState().user?.id ?? 'local'
          void saveFiles(owner, task.id, [{ name: picture.name, blob: picture }]).catch(() => {
            if ((useSyncStore.getState().user?.id ?? 'local') === owner)
              window.alert(m('attachment') + ' · ' + t.settings.dataTab.importError)
          })
        }
        triggerHaptic()
        close()
        if (!cloud.mobile.quick && useUiStore.getState().activeSection === 'tasks')
          useUiStore.getState().selectTask(task.id)
      }}
    >
      <div className="sticky top-0 z-10 flex gap-2 bg-card py-1">
        <input
          autoFocus
          className="flex-1 !border-0 !bg-transparent !p-1 !text-base font-semibold focus:!outline-none"
          value={value}
          onChange={(e) => set(e.target.value)}
          placeholder={t.tasks.taskTitlePlaceholder}
        />
      </div>
      <textarea
        className="w-full resize-none !border-0 !bg-transparent !p-1"
        style={
          full ? { height: 'max(10rem,calc(var(--keyboard-height,100dvh) - 17rem))' } : undefined
        }
        rows={full ? 5 : 1}
        placeholder={m('shortDescription')}
        value={description}
        onChange={(e) => describe(e.target.value)}
      />
      {picture && (
        <button type="button" className="pill max-w-full" onClick={() => attach(undefined)}>
          <span className="truncate">{picture.name}</span>
          <X size={14} />
        </button>
      )}
      {rejected && <div role="alert">{m('attachment')} · 8 MB · PNG / JPEG / WebP</div>}
      {pasteError && (
        <p role="alert" className="text-xs">
          {m('paste')} · {t.settings.dataTab.importError}
        </p>
      )}
      {parsed?.urls?.map((url, i) => (
        <p className="truncate text-xs text-primary" key={i}>
          {url}
        </p>
      ))}
      <div className="quick-tools flex flex-wrap items-center gap-1 border-t border-border pt-2">
        <button
          className="pill"
          type="button"
          onClick={() => toggle('date')}
          aria-label={t.tasks.dueDate}
          aria-pressed={!!day}
        >
          <CalendarDays size={17} />
          {day && formatHumanDate(day, language)} {hour}
        </button>
        <button
          className="pill"
          type="button"
          onClick={() => toggle('priority')}
          aria-label={getPriorityLabel(rank, t)}
          aria-pressed={!!rank}
        >
          <Flag size={17} className={PRIORITY_META[rank].colorClass} />
          {rank > 0 && 'P' + (4 - rank)}
        </button>
        <button
          className="pill"
          type="button"
          onClick={() => toggle('tags')}
          aria-label={t.tasks.tags}
        >
          <Tags size={17} />
          {allTags.join(' ')}
        </button>
        <button
          className="pill"
          type="button"
          aria-label={t.tasks.project}
          onClick={() => toggle('project')}
        >
          <Folder size={17} />
          {projects.find((p) => p.id === project)?.name}
        </button>
        <button
          type="button"
          className="pill"
          aria-label={t.nav.more}
          onClick={() => setMore(!more)}
        >
          <MoreHorizontal />
        </button>
        <div className="quick-send">
          {value.trim() ? (
            <button
              type="submit"
              aria-label={t.common.add}
              disabled={!value.trim()}
              className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground"
            >
              <ArrowUp />
            </button>
          ) : (
            <Dictate onText={(text) => set((current) => (current + ' ' + text).trim())} />
          )}
        </div>
        {more && (
          <>
            <button className="pill" type="button" onClick={() => toggle('project')}>
              {t.nav.inbox}
            </button>
            <button
              className="pill"
              type="button"
              aria-pressed={!!extra.note}
              aria-label={m('notes')}
              onClick={() => options({ ...extra, note: !extra.note })}
            >
              <StickyNote size={17} />
            </button>
            {typeof navigator.clipboard?.readText === 'function' && (
              <button
                type="button"
                aria-label={m('paste')}
                className="pill"
                onClick={async () => {
                  try {
                    const text = await navigator.clipboard.readText()
                    set((current) => (current + ' ' + text).trim())
                    failPaste(false)
                  } catch {
                    failPaste(true)
                  }
                }}
              >
                <ClipboardPaste size={17} />
              </button>
            )}
            <label className="pill cursor-pointer">
              <ImagePlus size={17} />
              <input
                aria-label={m('attachment')}
                className="sr-only"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  const valid =
                    file.size <= 8388608 &&
                    ['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
                  reject(!valid)
                  if (valid) attach(file)
                }}
              />
            </label>
            <button
              type="button"
              className="pill"
              aria-pressed={full}
              aria-label={m(full ? 'dialog' : 'page')}
              onClick={() => expand(!full)}
            >
              {full ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>
            <button
              type="button"
              className="pill"
              aria-pressed={panel === 'settings'}
              aria-label={t.settings.title}
              onClick={() => toggle('settings')}
            >
              <Settings2 size={17} />
            </button>
            {cloud.mobile.templates.length > 0 && !picture && (
              <button
                type="button"
                className="pill"
                aria-label={m('template')}
                onClick={() => toggle('template')}
              >
                <Files size={17} />
              </button>
            )}
          </>
        )}
      </div>
      <ResponsiveModal
        open={panel === 'date'}
        onOpenChange={(v) => {
          if (!v) cancelDate()
        }}
        title={m('date')}
        mobileHeader={
          <div className="schedule-head">
            <button type="button" aria-label={t.common.cancel} onClick={cancelDate}>
              <X />
            </button>
            <div className="phone-segments">
              <button type="button" aria-pressed={!durationTab} onClick={() => showDuration(false)}>
                {m('date')}
              </button>
              <button type="button" aria-pressed={durationTab} onClick={() => showDuration(true)}>
                {t.tasks.duration}
              </button>
            </div>
            <button type="button" aria-label={t.common.save} onClick={() => show('')}>
              <Check />
            </button>
          </div>
        }
      >
        <div className="space-y-2">
          {!durationTab && (
            <>
              <div className="quick-dates">
                {(
                  [
                    [CalendarDays, t.common.today, 0],
                    [Sunrise, t.common.tomorrow, 1],
                    [CalendarRange, t.settings.general.monday, (8 - new Date().getDay()) % 7 || 7],
                    [Moon, '20:00', 0],
                  ] as const
                ).map(([Icon, label, n], i) => {
                  return (
                    <button
                      type="button"
                      key={i}
                      onClick={() => {
                        schedule(addDaysISO(n))
                        if (i === 3) at('20:00')
                      }}
                    >
                      <Icon />
                      {label}
                    </button>
                  )
                })}
              </div>
              <DateGrid
                key={(day || getTodayISO()).slice(0, 7)}
                value={day || getTodayISO()}
                change={schedule}
              />
              <div className="schedule-options">
                <div className="pref-row schedule-time">
                  <DateField
                    triggerText={m('clockTime')}
                    type="time"
                    value={hour}
                    onChange={(e) => at(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="pref-row w-full"
                  onClick={() => openDetail('reminders')}
                >
                  <AlarmClock /> {m('reminders')}
                  <span>{extra.reminders?.join(', ') || t.common.none}</span>
                  <ChevronRight />
                </button>
                <button
                  type="button"
                  className="pref-row w-full"
                  onClick={() => openDetail('repeat')}
                >
                  <Repeat /> {t.tasks.recurrence}
                  <span>
                    {getRecurrenceOptions(t).find((x) => x.value === repeat)?.label ??
                      t.common.none}
                  </span>
                  <ChevronRight />
                </button>
              </div>
            </>
          )}
          {durationTab && (
            <div className="schedule-options">
              <div className="pref-row schedule-time">
                <DateField
                  triggerText={m('start')}
                  type="time"
                  value={hour}
                  onChange={(e) => at(e.target.value)}
                />
              </div>
              {startMinute !== null && (
                <label className="pref-row">
                  {m('end')}
                  {startMinute + Number(duration) >= 1440 &&
                    ' +' +
                      Math.floor((startMinute + Number(duration)) / 1440) +
                      ' ' +
                      t.common.daysShort}
                  <DateField
                    type="time"
                    value={
                      duration ? minutesToTimeString((startMinute + Number(duration)) % 1440) : ''
                    }
                    onChange={(e) => {
                      const end = timeStringToMinutes(e.target.value)
                      block(end === null ? '' : String((end - startMinute + 1440) % 1440 || 1440))
                    }}
                  />
                </label>
              )}
              <label className="pref-row">
                {t.tasks.duration} · {t.common.minutesShort}
                <input
                  type="number"
                  min={1}
                  max={10080}
                  value={duration}
                  onChange={(e) => block(e.target.value)}
                />
              </label>
            </div>
          )}
          <ResponsiveModal
            centered
            open={!!detail}
            onOpenChange={(v) => {
              if (!v) {
                const before = previousDetail.current
                cycle(before.repeat)
                options(before.extra)
                schedule(before.date)
                setDetail('')
              }
            }}
            title={detail === 'repeat' ? t.tasks.recurrence : m('reminders')}
          >
            {detail === 'repeat' &&
              getRecurrenceOptions(t).map((x) => (
                <button
                  type="button"
                  className="pref-row w-full"
                  aria-pressed={(repeat ?? 'none') === x.value}
                  key={x.value}
                  onClick={() => {
                    cycle(x.value === 'none' ? null : (x.value as Recurrence))
                    if (!day && x.value !== 'none') schedule(getTodayISO())
                  }}
                >
                  {x.label} {(repeat ?? 'none') === x.value && <Check size={18} />}
                </button>
              ))}
            {(detail === 'reminders' || repeat) && (
              <RepeatExtras
                value={extra}
                onChange={(v) => {
                  options((prev) => ({ ...prev, ...v }))
                  if (!day && v.reminders?.length) schedule(getTodayISO())
                }}
                weekly={repeat === 'weekly'}
                repeating={!!repeat && detail === 'repeat'}
              />
            )}
            <button
              className="pill ml-auto text-primary"
              type="button"
              onClick={() => setDetail('')}
            >
              OK
            </button>
          </ResponsiveModal>
          {(day || hour || duration || repeat || extra.reminders) && (
            <div className="flex justify-center">
              <button
                className="pill"
                type="button"
                onClick={() => {
                  schedule('')
                  at('')
                  block('')
                  cycle(null)
                  options({ note: extra.note })
                  show('')
                }}
              >
                {t.common.clear}
              </button>
            </div>
          )}
        </div>
      </ResponsiveModal>
      {panel === 'settings' && (
        <div>
          {(
            [
              ['quick', m('quick')],
              ['bottom', '↓ ' + t.nav.newTask],
              ['dateParsing', m('dates')],
              ['tagParsing', t.tasks.tags],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="pref-row">
              {label}
              <ToggleSwitch
                checked={cloud.mobile[key]}
                onChange={(checked) => configure({ [key]: checked })}
              />
            </label>
          ))}
        </div>
      )}
      {panel === 'priority' &&
        ([3, 2, 1, 0] as const).map((x) => (
          <button
            className="pref-row w-full"
            key={x}
            type="button"
            onClick={() => {
              choose(x)
              show('')
            }}
          >
            <Flag size={17} className={PRIORITY_META[x].colorClass} />
            {getPriorityLabel(x, t)}
            {rank === x && ' ✓'}
          </button>
        ))}
      {panel === 'tags' && (
        <input
          className="w-full"
          autoFocus
          value={tags}
          onChange={(e) => tag(e.target.value)}
          placeholder={t.tasks.tags}
        />
      )}
      {panel === 'project' &&
        [{ id: '', name: t.nav.inbox }, ...projects].map((x) => (
          <button
            className="pref-row w-full"
            key={x.id}
            type="button"
            onClick={() => {
              move(x.id)
              show('')
            }}
          >
            {x.name}
            {x.id === project && ' ✓'}
          </button>
        ))}
      {panel === 'template' &&
        cloud.mobile.templates.map((x) => (
          <button
            className="pref-row w-full"
            key={x.id}
            type="button"
            onClick={() => {
              applyTemplate(x)
              close()
            }}
          >
            {x.title}
          </button>
        ))}
    </form>
  )
}
export function MobileQuickAddSheet() {
  const { t } = useTranslation()
  const open = useUiStore((s) => s.isMobileQuickAddOpen)
  const key = useUiStore((s) => s.draftKey)
  const setOpen = useUiStore((s) => s.setMobileQuickAddOpen)
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent
        side="bottom"
        showHandle
        onSwipeClose={() => setOpen(false)}
        className="quick-panel px-4 pb-3 pt-1"
      >
        <SheetTitle className="sr-only">{t.nav.newTask}</SheetTitle>
        <SheetDescription className="sr-only">{t.tasks.quickAddPlaceholder}</SheetDescription>
        {open && <Composer key={key} close={() => setOpen(false)} />}
      </SheetContent>
    </Sheet>
  )
}
