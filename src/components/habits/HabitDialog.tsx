import { mobile, useMobile, configure } from '@/stores/mobile'
import { DayButtons } from '@/components/tasks/TaskExtras'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ResponsiveModal, useIsMobileViewport } from '@/components/ui/responsive-modal'
import { useTranslation } from '@/i18n/useTranslation'
import { HABIT_ICONS, PROJECT_COLORS, getHabitIconList } from '@/lib/constants'
import { Preview, AppearancePicker } from '@/components/ui/AppearancePicker'
import { useHabitsStore } from '@/stores/useHabitsStore'
import type { Habit, HabitIconName } from '@/types'

export const habitGroups = [
  [
    'life',
    [
      ['sleepHabit', 'moon', 1],
      ['playHabit', 'music', 1],
    ],
  ],
  [
    'health',
    [
      ['water', 'droplets', 8],
      ['fruitHabit', 'apple', 2],
    ],
  ],
  [
    'sport',
    [
      ['walk', 'footprints', 1],
      ['exerciseHabit', 'dumbbell', 1],
    ],
  ],
  [
    'mind',
    [
      ['read', 'book-open', 1],
      ['breathe', 'brain', 2],
    ],
  ],
] as const

export type HabitSeed = { name: string; icon: HabitIconName; goal: number; group: string }
interface HabitDialogProps {
  onSaved?: () => void
  seed?: HabitSeed
  open: boolean
  onOpenChange: (open: boolean) => void
  habit: Habit | null
}

function HabitForm({
  habit,
  onClose,
  onSaved,
  seed,
}: {
  seed?: HabitSeed
  habit: Habit | null
  onClose: () => void
  onSaved?: () => void
}) {
  const { t, m } = useTranslation()
  const phone = useIsMobileViewport()
  const prefs = useMobile()
  const data = habit ? prefs.habits[habit.id] : undefined
  const [section, categorize] = useState(data?.section ?? seed?.group ?? '')
  const [subtitle, describe] = useState(data?.subtitle ?? '')
  const [days, schedule] = useState(data?.days?.length ? data.days : [0, 1, 2, 3, 4, 5, 6])
  const addHabit = useHabitsStore((s) => s.addHabit)
  const updateHabit = useHabitsStore((s) => s.updateHabit)

  const [name, setName] = useState(() => habit?.name ?? seed?.name ?? '')
  const [icon, setIcon] = useState<HabitIconName>(() => habit?.icon ?? seed?.icon ?? 'flame')
  const [color, setColor] = useState<string>(() => habit?.color ?? PROJECT_COLORS[3])
  const [dailyGoal, setDailyGoal] = useState<number | ''>(
    () => habit?.daily_goal ?? seed?.goal ?? 1
  )
  const [unit, setUnit] = useState(() => habit?.unit ?? t.habits.defaultUnit)

  const iconList = useMemo(() => getHabitIconList(t), [t])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || !dailyGoal) return

    let id = habit?.id
    if (habit) {
      updateHabit(habit.id, {
        name: trimmed,
        icon,
        color,
        daily_goal: dailyGoal,
        unit: unit.trim() || t.habits.defaultUnit,
      })
    } else {
      id = addHabit({
        name: trimmed,
        icon,
        color,
        daily_goal: dailyGoal,
        unit: unit.trim() || t.habits.defaultUnit,
      }).id
    }
    if (id)
      configure({
        habits: {
          ...mobile().habits,
          [id]: {
            ...mobile().habits[id],
            days: days.length === 7 ? [] : days,
            subtitle,
            section: section.trim(),
          },
        },
      })

    onSaved?.()
    onClose()
  }

  return (
    <form onSubmit={handleSubmit} className="editor">
      <div className="editor-body">
        <Preview
          icon={HABIT_ICONS[icon]}
          color={color}
          title={name.trim() || t.habits.newHabit}
          subtitle={subtitle.trim() || section.trim()}
        >
          <b>
            {dailyGoal || 1}{' '}
            {unit.trim() && unit.trim() !== t.habits.defaultUnit ? unit.trim() : '×'}
          </b>
        </Preview>
        {!habit && (
          <div className="template-strip" role="group" aria-label={m('template')}>
            {habitGroups.flatMap(([area, items]) =>
              items.map(([label, key, goal]) => {
                const Icon = HABIT_ICONS[key]
                return (
                  <button
                    key={key}
                    type="button"
                    className="pill"
                    aria-pressed={icon === key && name === m(label)}
                    onClick={() => {
                      setName(m(label))
                      setIcon(key)
                      setDailyGoal(goal)
                      categorize(m(area))
                    }}
                  >
                    <Icon size={16} />
                    {m(label)}
                  </button>
                )
              })
            )}
          </div>
        )}
        <div className="setting-group field-group">
          <Input
            id="habit-name"
            aria-label={t.habits.nameLabel}
            placeholder={t.habits.nameLabel}
            value={name}
            autoFocus={!phone}
            onChange={(e) => setName(e.target.value)}
            maxLength={48}
            required
          />
          <Input
            maxLength={120}
            aria-label={m('subtitle')}
            placeholder={m('subtitle')}
            value={subtitle}
            onChange={(e) => describe(e.target.value)}
          />
          <Input
            maxLength={80}
            value={section}
            onChange={(e) => categorize(e.target.value)}
            aria-label={m('section')}
            placeholder={m('section')}
          />
        </div>
        <div className="setting-group">
          <span>{m('days')}</span>
          <DayButtons
            days={days}
            change={(next) => {
              if (next.length) schedule(next)
            }}
          />
          <div className="grid grid-cols-2 gap-3 mt-2">
            <label>
              {t.habits.dailyGoalLabel}
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                required
                value={dailyGoal}
                onChange={(e) =>
                  setDailyGoal(
                    e.target.value ? Math.max(1, Math.min(100, Math.round(+e.target.value))) : ''
                  )
                }
              />
            </label>
            <label>
              {t.habits.unitLabel}
              <Input
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder={t.habits.unitPlaceholder}
                maxLength={12}
              />
            </label>
          </div>
        </div>
        <AppearancePicker
          icon={icon}
          icons={HABIT_ICONS}
          items={iconList}
          color={color}
          chooseIcon={setIcon}
          chooseColor={setColor}
        />
      </div>
      <DialogFooter className="editor-footer">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t.common.cancel}
        </Button>
        <Button type="submit" disabled={!name.trim() || !dailyGoal}>
          {habit ? t.common.save : t.common.create}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function HabitDialog({ open, onOpenChange, habit, seed, onSaved }: HabitDialogProps) {
  const { t } = useTranslation()

  return (
    <ResponsiveModal
      desktopClassName="max-h-[90dvh] overflow-y-auto"
      open={open}
      onOpenChange={onOpenChange}
      title={habit ? t.habits.editHabit : t.habits.newHabit}
    >
      {open && (
        <HabitForm
          onSaved={onSaved}
          seed={seed}
          key={habit?.id ?? 'new'}
          habit={habit}
          onClose={() => onOpenChange(false)}
        />
      )}
    </ResponsiveModal>
  )
}
