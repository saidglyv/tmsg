import { useConfirmation } from '@/lib/confirmation'
import { useUiStore } from '@/stores/useUiStore'
import { useIsMobileViewport } from '../ui/responsive-modal'
import { useState } from 'react'
import { ArrowDown, ArrowUp, GripVertical, MinusCircle, PlusCircle, Trash2 } from 'lucide-react'
import { DndContext, PointerSensor, useSensor, useSensors, closestCenter } from '@dnd-kit/core'
import {
  SortableContext,
  useSortable,
  arrayMove,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useTabs } from '@/components/layout/mobile-tabs'
import { useTranslation } from '@/i18n/useTranslation'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { configure, useMobile } from '@/stores/mobile'
import { actions, arrangeTabs, smartLists, type Tab, type Mobile } from '@/lib/mobile-model'
import { Pencil } from 'lucide-react'
import { ToggleSwitch } from './SettingsFields'
import { ListEntry } from '@/components/projects/ListEntry'
import { applyTemplate } from '@/lib/templates'

function SortRow({
  id,
  index,
  order,
  enabled,
  toggle,
}: {
  id: Tab
  index: number
  order: Tab[]
  enabled: boolean
  toggle: () => void
}) {
  const { t } = useTranslation()
  const { icon: Icon, label } = useTabs()(id)
  const { setNodeRef, attributes, listeners, transform, transition } = useSortable({
    id,
    disabled: !enabled,
  })
  const move = (i: number) =>
    configure({
      order: [
        ...arrayMove(order, index, i),
        ...useSettingsStore.getState().cloud.mobile.order.filter((x) => !order.includes(x)),
      ],
    })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="pref-row sort-tab"
    >
      <button
        disabled={id === 'tasks'}
        onClick={toggle}
        aria-label={(enabled ? t.common.hide : t.common.show) + ' ' + label}
        className={enabled ? 'text-red-400' : 'text-emerald-400'}
      >
        {enabled ? <MinusCircle size={18} /> : <PlusCircle size={18} />}
      </button>
      <Icon size={18} />
      <span className="flex-1">{label}</span>
      {enabled && (
        <>
          <button
            className="hidden md:block"
            aria-label={'↑ ' + label}
            disabled={!index}
            onClick={() => move(index - 1)}
          >
            <ArrowUp size={16} />
          </button>
          <button
            className="hidden md:block"
            aria-label={'↓ ' + label}
            disabled={index === order.length - 1}
            onClick={() => move(index + 1)}
          >
            <ArrowDown size={16} />
          </button>
          <button {...attributes} {...listeners} className="touch-none" aria-label={label}>
            <GripVertical size={18} />
          </button>
        </>
      )}
    </div>
  )
}
export function TabSettings() {
  const { m, t } = useTranslation()
  const p = useMobile(),
    enabled = useSettingsStore((s) => s.cloud.enabledModules)
  const phone = useIsMobileViewport()
  const tab = useTabs()
  const { primary, overflow } = arrangeTabs(phone ? { ...p, limit: 5 } : p, enabled)
  if (phone && primary.length === 5) overflow.unshift(primary.pop()!)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const on = p.order.filter(
    (id) => !p.hidden.includes(id) && (!(id in enabled) || enabled[id as keyof typeof enabled])
  )
  const off = p.order.filter((id) => !on.includes(id))
  const toggle = (id: Tab) => {
    if (id in enabled) {
      useSettingsStore.getState().toggleModule(id as keyof typeof enabled, !on.includes(id))
      if (on.includes(id) && useUiStore.getState().activeSection === id)
        useUiStore.getState().setActiveSection('tasks')
    }
    configure({
      hidden:
        !(id in enabled) && on.includes(id) ? [...p.hidden, id] : p.hidden.filter((x) => x !== id),
    })
  }
  return (
    <section className="prefs">
      {!phone && (
        <label className="pref-row">
          {m('limit')}
          <select value={p.limit} onChange={(e) => configure({ limit: +e.target.value })}>
            {[3, 4, 5, 6].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      )}
      <div
        className="tab-preview mt-3 flex justify-around rounded-xl border border-border bg-background py-3 text-primary"
        aria-label={m('preview')}
      >
        {primary.map((id) => {
          const { icon: Icon, label } = tab(id)
          return (
            <span key={id} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-[11px]">
              <Icon size={18} />
              <span className="max-w-full truncate px-1">{label}</span>
            </span>
          )
        })}
        {overflow.length > 0 && <span className="my-auto px-3">•••</span>}
      </div>
      <h3>{phone ? m('enabled') : m('active')}</h3>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={({ active, over }) => {
          if (over)
            configure({
              order: [
                ...arrayMove(on, on.indexOf(active.id as Tab), on.indexOf(over.id as Tab)),
                ...off,
              ],
            })
        }}
      >
        <SortableContext items={on} strategy={verticalListSortingStrategy}>
          {on.map((id, i) => (
            <SortRow key={id} id={id} index={i} order={on} enabled toggle={() => toggle(id)} />
          ))}
        </SortableContext>
      </DndContext>
      {off.length > 0 && <h3>{phone ? m('disabled') : t.common.hide}</h3>}
      {off.map((id, i) => (
        <SortRow key={id} id={id} index={i} order={off} enabled={false} toggle={() => toggle(id)} />
      ))}
      {off.includes('settings') && <p role="status">{m('hidden')}</p>}
    </section>
  )
}
function TagRow({ tag, count }: { tag: string; count: number }) {
  const ask = useConfirmation()
  const { t, m } = useTranslation()
  const prefs = useMobile()
  const [value, setValue] = useState(tag)
  const next = value.trim().replace(/^#+/, '').trim()
  const replace = useTaskStore((s) => s.replaceTag)
  const key = '#' + tag
  return (
    <div className="my-2 space-y-1 rounded-xl border border-border p-2">
      <div className="flex items-center gap-2">
        <input
          className="flex-1"
          aria-label={m('tag') + ' ' + tag}
          value={value}
          maxLength={100}
          onChange={(e) => setValue(e.target.value)}
        />
        {next !== tag && (
          <button disabled={!next} onClick={() => replace(tag, next)}>
            {t.common.save}
          </button>
        )}
        <button
          aria-label={t.common.delete + ' #' + tag}
          onClick={async () => {
            if (await ask(t.common.delete, '#' + tag + ' · ' + t.nav.tasks + ' ' + count))
              replace(tag, null)
          }}
        >
          <Trash2 size={17} />
        </button>
      </div>
      <label className="pref-row">
        #{tag} · {count}
        <select
          value={prefs.visibility[key] ?? 'show'}
          onChange={(e) =>
            configure({
              visibility: {
                ...prefs.visibility,
                [key]: e.target.value as 'show' | 'hide' | 'auto',
              },
            })
          }
        >
          <option value="show">{t.common.show}</option>
          <option value="auto">{m('auto')}</option>
          <option value="hide">{t.common.hide}</option>
        </select>
      </label>
    </div>
  )
}
export function ListSettings() {
  const { m, t } = useTranslation()
  const p = useMobile()
  const projects = useTaskStore((s) => s.projects)
  const tasks = useTaskStore((s) => s.tasks)
  const tags = new Set([...p.tags, ...tasks.flatMap((x) => x.tags)])
  const [editing, setEditing] = useState<string>()
  const items = [
    ...smartLists.map((id) => ({
      id,
      name:
        id === 'all' || id === 'tomorrow'
          ? t.common[id]
          : id === 'assigned' || id === 'notes' || id === 'trash' || id === 'skip'
            ? m(id)
            : t.nav[id],
    })),
    ...projects,
  ]
  return (
    <section className="prefs">
      <h3>{m('lists')}</h3>
      {items.map(({ id, name }) => (
        <label key={id} className="pref-row">
          {name}
          <select
            value={p.visibility[id] ?? 'show'}
            onChange={(e) =>
              configure({
                visibility: { ...p.visibility, [id]: e.target.value as 'show' | 'hide' | 'auto' },
              })
            }
          >
            <option value="show">{t.common.show}</option>
            <option value="auto">{m('auto')}</option>
            <option value="hide">{t.common.hide}</option>
          </select>
        </label>
      ))}
      <h3>{m('folder')}</h3>
      {projects.map((pr) => (
        <label key={pr.id} className="pref-row">
          {pr.name}
          <input
            maxLength={60}
            placeholder={m('folder')}
            value={p.projects[pr.id] ?? ''}
            onChange={(e) => configure({ projects: { ...p.projects, [pr.id]: e.target.value } })}
          />
        </label>
      ))}
      <h3>{t.tasks.tags}</h3>
      <ListEntry kind="tag" />
      {Array.from(tags).map((tag) => (
        <TagRow key={tag} tag={tag} count={tasks.filter((x) => x.tags.includes(tag)).length} />
      ))}
      <h3>{m('filters')}</h3>
      {p.filters.map((x) => (
        <div key={x.id}>
          <div className="pref-row">
            <span className="flex-1">{x.title}</span>
            <button
              aria-label={t.common.edit}
              onClick={() => setEditing(editing === x.id ? undefined : x.id)}
            >
              <Pencil size={16} />
            </button>
            <button
              aria-label={t.common.delete}
              onClick={() => {
                setEditing(undefined)
                configure({ filters: p.filters.filter((y) => x.id !== y.id) })
              }}
            >
              <Trash2 size={16} />
            </button>
          </div>
          {editing === x.id && (
            <ListEntry kind="filter" initial={x} onSave={() => setEditing(undefined)} />
          )}
        </div>
      ))}
      {!editing && <ListEntry kind="filter" />}
    </section>
  )
}
type BoolKey = { [K in keyof Mobile]-?: Mobile[K] extends boolean ? K : never }[keyof Mobile]
export function Switches({ items }: { items: [BoolKey, string][] }) {
  const p = useMobile()
  return (
    <div className="prefs">
      {items.map(([key, label]) => (
        <div className="pref-row" key={key}>
          {label}
          <ToggleSwitch
            label={label}
            checked={p[key]}
            onChange={(value) => configure({ [key]: value })}
          />
        </div>
      ))}
    </div>
  )
}
export function SwipeSettings() {
  const { m, t } = useTranslation()
  const p = useMobile()
  const names = {
    date: t.tasks.dueDate,
    move: m('move'),
    done: t.tasks.markComplete,
    tomorrow: t.common.tomorrow,
    delete: t.common.delete,
    pin: m('pin'),
    details: m('details'),
    skip: m('skip'),
    none: t.common.none,
  }
  return (
    <section className="prefs">
      <h3>{m('swipes')}</h3>
      {(['left', 'middleLeft', 'farLeft', 'right', 'farRight'] as const).map((k, i) => (
        <label key={k} className="pref-row">
          {['←', '← ←', '← ← ←', '→', '→ →'][i]}
          <select value={p[k]} onChange={(e) => configure({ [k]: e.target.value })}>
            {actions.map((x) => (
              <option key={x} value={x}>
                {names[x]}
              </option>
            ))}
          </select>
        </label>
      ))}
      <button
        className="pill"
        onClick={() =>
          configure({
            left: 'tomorrow',
            middleLeft: 'move',
            farLeft: 'delete',
            right: 'done',
            farRight: 'pin',
            bottom: false,
            overdueBottom: false,
            quick: true,
          })
        }
      >
        {t.common.reset}
      </button>
      <Switches
        items={[
          ['confirmExit', m('exit')],
          ['quick', m('quick')],
          ['bottom', '↓ ' + t.nav.newTask],
          ['overdueBottom', m('overdueBottom')],
          ['dateParsing', m('dates')],
          ['keepDate', m('keepDate')],
          ['tagParsing', t.tasks.tags],
          ['keepTags', m('keepTags')],
          ['url', 'URL'],
        ]}
      />
      <p className="mt-3 text-xs text-muted-foreground">{t.tasks.quickAddPlaceholder}</p>
      <label className="pref-row">
        {t.tasks.tags}
        <input
          defaultValue={p.defaultTags.join(', ')}
          onBlur={(e) =>
            configure({
              defaultTags: e.target.value
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean),
            })
          }
        />
      </label>
    </section>
  )
}
export function Templates() {
  const { m, t } = useTranslation()
  const p = useMobile()
  return (
    <div className="prefs">
      {[false, true].map((note) => (
        <section key={String(note)}>
          <h3>{note ? m('notes') : t.nav.tasks}</h3>
          {p.templates
            .filter((x) => !!x.options.note === note)
            .map((x) => (
              <div className="pref-row" key={x.id}>
                <button
                  onClick={() => {
                    applyTemplate(x)
                    useSettingsStore.getState().setSettingsOpen(false)
                  }}
                >
                  + {x.title}
                </button>
                <button
                  aria-label={t.common.delete}
                  onClick={() => configure({ templates: p.templates.filter((y) => y.id !== x.id) })}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          {!p.templates.some((x) => !!x.options.note === note) && <p>{m('empty')}</p>}
        </section>
      ))}
    </div>
  )
}
