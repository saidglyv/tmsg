import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useTranslation } from '@/i18n/useTranslation'
import { HABIT_ICONS, PROJECT_COLORS, getHabitIconList } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { useHabitsStore } from '@/stores/useHabitsStore'
import type { Habit, HabitIconName } from '@/types'

interface HabitDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  habit: Habit | null
}

export function HabitDialog({ open, onOpenChange, habit }: HabitDialogProps) {
  const { t } = useTranslation()
  const addHabit = useHabitsStore((s) => s.addHabit)
  const updateHabit = useHabitsStore((s) => s.updateHabit)

  const [name, setName] = useState('')
  const [icon, setIcon] = useState<HabitIconName>('flame')
  const [color, setColor] = useState<string>(PROJECT_COLORS[3])
  const [dailyGoal, setDailyGoal] = useState<number>(1)
  const [unit, setUnit] = useState(t.habits.defaultUnit)

  const iconList = useMemo(() => getHabitIconList(t), [t])

  useEffect(() => {
    if (!open) return
    if (habit) {
      setName(habit.name)
      setIcon(habit.icon)
      setColor(habit.color)
      setDailyGoal(habit.daily_goal)
      setUnit(habit.unit)
    } else {
      setName('')
      setIcon('flame')
      setColor(PROJECT_COLORS[3])
      setDailyGoal(1)
      setUnit(t.habits.defaultUnit)
    }
  }, [open, habit, t.habits.defaultUnit])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return

    if (habit) {
      updateHabit(habit.id, {
        name: trimmed,
        icon,
        color,
        daily_goal: dailyGoal,
        unit: unit.trim() || t.habits.defaultUnit,
      })
    } else {
      addHabit({
        name: trimmed,
        icon,
        color,
        daily_goal: dailyGoal,
        unit: unit.trim() || t.habits.defaultUnit,
      })
    }

    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{habit ? t.habits.editHabit : t.habits.newHabit}</DialogTitle>
          <DialogDescription>{t.habits.habitDialogDesc}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="habit-name" className="text-xs font-medium text-muted-foreground">
              {t.habits.nameLabel}
            </label>
            <Input
              id="habit-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.habits.namePlaceholder}
              autoFocus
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
            <span className="text-xs font-medium text-muted-foreground">
              {t.habits.colorLabel}
            </span>
            <div className="flex flex-wrap gap-2">
              {PROJECT_COLORS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  aria-label={swatch}
                  className={cn(
                    'h-7 w-7 rounded-full transition-transform hover:scale-110',
                    color === swatch &&
                      'ring-2 ring-foreground ring-offset-2 ring-offset-popover'
                  )}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              {t.habits.iconLabel}
            </span>
            <div className="grid grid-cols-6 gap-1.5">
              {iconList.map((item) => {
                const IconComp = HABIT_ICONS[item.name]
                const selected = icon === item.name
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => setIcon(item.name)}
                    title={item.label}
                    className={cn(
                      'flex h-9 items-center justify-center rounded-lg border transition-colors',
                      selected
                        ? 'border-primary bg-primary/15 text-foreground'
                        : 'border-border/70 text-muted-foreground hover:bg-accent hover:text-foreground'
                    )}
                  >
                    <IconComp
                      className="h-4 w-4"
                      style={selected ? { color } : undefined}
                    />
                  </button>
                )
              })}
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={!name.trim()}>
              {habit ? t.common.save : t.common.create}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
