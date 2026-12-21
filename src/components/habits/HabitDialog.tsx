import { mobile, useMobile, configure } from '@/stores/mobile'
import { DayButtons } from '@/components/tasks/TaskExtras'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ResponsiveModal, useIsMobileViewport } from '@/components/ui/responsive-modal'
import { useTranslation } from '@/i18n/useTranslation'
import { HABIT_ICONS, PROJECT_COLORS, getHabitIconList } from '@/lib/constants'
import { cn } from '@/lib/utils'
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
  onSaved?:()=>void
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
  onSaved?:()=>void
}) {
  const { t, m } = useTranslation()
  const phone = useIsMobileViewport()
  const prefs = useMobile()
  const data = habit ? prefs.habits[habit.id] : undefined
  const [section, categorize] = useState(data?.section ?? seed?.group ?? '')
  const [subtitle, describe] = useState(data?.subtitle ?? '')
  const [days, schedule] = useState(data?.days ?? [])
  const addHabit = useHabitsStore((s) => s.addHabit)
  const updateHabit = useHabitsStore((s) => s.updateHabit)

  const [name, setName] = useState(() => habit?.name ?? seed?.name ?? '')
  const [icon, setIcon] = useState<HabitIconName>(() => habit?.icon ?? seed?.icon ?? 'flame')
  const [color, setColor] = useState<string>(() => habit?.color ?? PROJECT_COLORS[3])
  const [dailyGoal, setDailyGoal] = useState<number>(() => habit?.daily_goal ?? seed?.goal ?? 1)
  const [unit, setUnit] = useState(() => habit?.unit ?? t.habits.defaultUnit)

  const iconList = useMemo(() => getHabitIconList(t), [t])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return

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
        habits: { ...mobile().habits, [id]: { ...mobile().habits[id], days, subtitle, section: section.trim() } },
      })

    onSaved?.()
    onClose()
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {!habit && (
        <details className="prefs">
          <summary>{m('template')}</summary>
          {habitGroups.map(([area, items]) => (
            <div key={area}>
              <h3>{m(area)}</h3>
              <div className="grid grid-cols-2 gap-2">
                {items.map(([label, key, goal]) => {
                  const Icon = HABIT_ICONS[key]
                  return (
                    <button
                      type="button"
                      key={key}
                      className="pill"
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
                })}
              </div>
            </div>
          ))}
        </details>
      )}
      <input
        className="w-full rounded-lg border border-border bg-background p-2 text-sm"
        maxLength={80}
        value={section}
        onChange={(e) => categorize(e.target.value)}
        placeholder={m('section')}
      />
      <div className="prefs space-y-2">
        <input
          className="w-full"
          maxLength={120}
          placeholder={m('subtitle')}
          value={subtitle}
          onChange={(e) => describe(e.target.value)}
        />
        <DayButtons days={days} change={schedule} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="habit-name" className="text-xs font-medium text-muted-foreground">
          {t.habits.nameLabel}
        </label>
        <Input
          id="habit-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t.habits.namePlaceholder}
          autoFocus={!phone}
          maxLength={48}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label htmlFor="habit-goal" className="text-xs font-medium text-muted-foreground">
            {t.habits.dailyGoalLabel}
          </label>
          <Input
            id="habit-goal"
            type="number"
            min={1}
            max={100}
            value={dailyGoal}
            onChange={(e) => {
              const n = Number(e.target.value)
              if (!Number.isNaN(n) && n >= 1) {
                setDailyGoal(Math.min(100, Math.round(n)))
              }
            }}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="habit-unit" className="text-xs font-medium text-muted-foreground">
            {t.habits.unitLabel}
          </label>
          <Input
            id="habit-unit"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            placeholder={t.habits.unitPlaceholder}
            maxLength={12}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-muted-foreground">{t.habits.colorLabel}</span>
        <div className="flex flex-wrap gap-2">
          {PROJECT_COLORS.map((swatch) => (
            <button
              key={swatch}
              type="button"
              onClick={() => setColor(swatch)}
              aria-label={swatch}
              className={cn(
                'h-7 w-7 rounded-full transition-transform hover:scale-110',
                color === swatch && 'ring-2 ring-foreground ring-offset-2 ring-offset-popover'
              )}
              style={{ backgroundColor: swatch }}
            />
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-muted-foreground">{t.habits.iconLabel}</span>
        <div className="grid grid-cols-6 gap-1.5">
          {iconList.map((item) => {
            const IconComp = HABIT_ICONS[item.name]
            const selected = icon === item.name
            return (
              <button
                key={item.name}
                type="button"
                onClick={() => setIcon(item.name)}
                aria-label={item.label} title={item.label}
                className={cn(
                  'flex h-9 items-center justify-center rounded-lg border transition-colors',
                  selected
                    ? 'border-primary bg-primary/15 text-foreground'
                    : 'border-border/70 text-muted-foreground hover:bg-accent hover:text-foreground'
                )}
              >
                <IconComp className="h-4 w-4" style={selected ? { color } : undefined} />
              </button>
            )
          })}
        </div>
      </div>

      <DialogFooter className="pt-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t.common.cancel}
        </Button>
        <Button type="submit" disabled={!name.trim()}>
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
      description={t.habits.habitDialogDesc}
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
