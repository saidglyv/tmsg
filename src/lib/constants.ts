import {
  Apple,
  BarChart3,
  Book,
  BookOpen,
  Brain,
  Briefcase,
  Calendar,
  CheckSquare,
  CloudRain,
  Code,
  Coffee,
  Droplets,
  Dumbbell,
  Flame,
  Folder,
  Footprints,
  Heart,
  Home,
  LayoutGrid,
  Moon,
  Music,
  Plane,
  ShoppingCart,
  Sparkles,
  Star,
  Timer,
  VolumeX,
  Waves,
  Wind,
  type LucideIcon,
} from 'lucide-react'
import type { Translations } from '@/i18n/types'
import type {
  AmbientNoiseType,
  AppSection,
  CloudSettings,
  HabitIconName,
  PomodoroMode,
  Priority,
  ProjectIconName,
  Recurrence,
} from '@/types'

export const MOBILE_MODULES = [
  { id: 'tasks', icon: CheckSquare, overflow: false },
  { id: 'calendar', icon: Calendar, overflow: false },
  { id: 'pomodoro', icon: Timer, overflow: false },
  { id: 'habits', icon: Flame, overflow: false },
  { id: 'matrix', icon: LayoutGrid, overflow: true },
  { id: 'analytics', icon: BarChart3, overflow: true },
] as const satisfies ReadonlyArray<{ id: AppSection; icon: LucideIcon; overflow: boolean }>

export function getMobileTabs(t: Translations, enabled: CloudSettings['enabledModules']) {
  const tabs = MOBILE_MODULES
    .filter(({ id }) => id === 'tasks' || enabled[id])
    .map((tab) => ({
      ...tab,
      label: tab.id === 'matrix' ? t.matrix.title : t.nav[tab.id],
    }))
  return {
    primaryTabs: tabs.filter((tab) => !tab.overflow),
    overflowModules: tabs.filter((tab) => tab.overflow),
  }
}

export const PROJECT_COLORS: ReadonlyArray<string> = [
  '#5e7bff',
  '#e05252',
  '#d98b1e',
  '#1f9d73',
  '#1a9bb5',
  '#7c63e6',
  '#c9568c',
  '#64748b',
]

export const PROJECT_ICONS: Record<ProjectIconName, LucideIcon> = {
  folder: Folder,
  briefcase: Briefcase,
  home: Home,
  star: Star,
  heart: Heart,
  book: Book,
  code: Code,
  dumbbell: Dumbbell,
  'shopping-cart': ShoppingCart,
  plane: Plane,
  music: Music,
  sparkles: Sparkles,
}

export function getProjectIconList(
  t: Translations
): ReadonlyArray<{ name: ProjectIconName; label: string }> {
  return [
    { name: 'folder', label: t.projects.icons.folder },
    { name: 'briefcase', label: t.projects.icons.briefcase },
    { name: 'home', label: t.projects.icons.home },
    { name: 'star', label: t.projects.icons.star },
    { name: 'heart', label: t.projects.icons.heart },
    { name: 'book', label: t.projects.icons.book },
    { name: 'code', label: t.projects.icons.code },
    { name: 'dumbbell', label: t.projects.icons.dumbbell },
    { name: 'shopping-cart', label: t.projects.icons.shoppingCart },
    { name: 'plane', label: t.projects.icons.plane },
    { name: 'music', label: t.projects.icons.music },
    { name: 'sparkles', label: t.projects.icons.sparkles },
  ]
}

export interface PriorityMeta {
  value: Priority
  shortLabel: string
  colorClass: string
  borderClass: string
  bgClass: string
  dotColor: string
}

/**
 * Industry-standard P1 (High) -> P3 (Low), P4 (None) display labels,
 * while preserving numeric order 3 > 2 > 1 > 0 for sorting & DB storage.
 */
export const PRIORITY_META: Record<Priority, PriorityMeta> = {
  0: {
    value: 0,
    shortLabel: 'P4',
    colorClass: 'text-muted-foreground',
    borderClass: 'border-muted-foreground/45 hover:border-foreground/70',
    bgClass: 'bg-muted text-muted-foreground',
    dotColor: '#64748b',
  },
  1: {
    value: 1,
    shortLabel: 'P3',
    colorClass: 'text-sky-600 dark:text-sky-400',
    borderClass: 'border-sky-500/75 hover:bg-sky-500/12',
    bgClass: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
    dotColor: '#3898ec',
  },
  2: {
    value: 2,
    shortLabel: 'P2',
    colorClass: 'text-amber-600 dark:text-amber-400',
    borderClass: 'border-amber-500/80 hover:bg-amber-500/12',
    bgClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
    dotColor: '#e09a2b',
  },
  3: {
    value: 3,
    shortLabel: 'P1',
    colorClass: 'text-rose-600 dark:text-rose-400',
    borderClass: 'border-rose-500/80 hover:bg-rose-500/12',
    bgClass: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
    dotColor: '#e05260',
  },
}

export function getPriorityLabel(priority: Priority, t: Translations): string {
  switch (priority) {
    case 3:
      return t.tasks.priorityHigh
    case 2:
      return t.tasks.priorityMedium
    case 1:
      return t.tasks.priorityLow
    case 0:
    default:
      return t.tasks.priorityNone
  }
}

export function getRecurrenceOptions(
  t: Translations
): ReadonlyArray<{ value: Exclude<Recurrence, null> | 'none'; label: string }> {
  return [
    { value: 'none', label: t.tasks.recurrenceNone },
    { value: 'daily', label: t.tasks.recurrenceDaily },
    { value: 'weekdays', label: t.tasks.recurrenceWeekdays },
    { value: 'weekly', label: t.tasks.recurrenceWeekly },
    { value: 'monthly', label: t.tasks.recurrenceMonthly },
    { value: 'yearly', label: t.tasks.recurrenceYearly },
  ]
}

export const DURATION_PRESET_MINUTES: ReadonlyArray<number> = [15, 30, 45, 60, 90, 120]

export const POMODORO_MODE_STYLE: Record<
  PomodoroMode,
  { accentClass: string; ringColor: string }
> = {
  focus: {
    accentClass: 'text-primary',
    ringColor: 'var(--primary)',
  },
  short_break: {
    accentClass: 'text-emerald-400',
    ringColor: '#10b981',
  },
  long_break: {
    accentClass: 'text-sky-400',
    ringColor: '#06b6d4',
  },
}

export function getPomodoroModeLabels(
  mode: PomodoroMode,
  t: Translations
): { label: string; shortLabel: string } {
  switch (mode) {
    case 'focus':
      return { label: t.pomodoro.focus, shortLabel: t.pomodoro.focusShort }
    case 'short_break':
      return { label: t.pomodoro.shortBreak, shortLabel: t.pomodoro.shortBreakShort }
    case 'long_break':
      return { label: t.pomodoro.longBreak, shortLabel: t.pomodoro.longBreakShort }
  }
}

export const AMBIENT_NOISE_ICONS: Record<AmbientNoiseType, LucideIcon> = {
  off: VolumeX,
  rain: CloudRain,
  brown: Waves,
  white: Wind,
  cafe: Coffee,
}

export function getAmbientNoiseOptions(
  t: Translations
): ReadonlyArray<{
  value: AmbientNoiseType
  label: string
  description: string
}> {
  return [
    { value: 'off', label: t.pomodoro.noiseOff, description: t.pomodoro.noiseOffDesc },
    { value: 'rain', label: t.pomodoro.noiseRain, description: t.pomodoro.noiseRainDesc },
    { value: 'brown', label: t.pomodoro.noiseBrown, description: t.pomodoro.noiseBrownDesc },
    { value: 'white', label: t.pomodoro.noiseWhite, description: t.pomodoro.noiseWhiteDesc },
    { value: 'cafe', label: t.pomodoro.noiseCafe, description: t.pomodoro.noiseCafeDesc },
  ]
}

export const HABIT_ICONS: Record<HabitIconName, LucideIcon> = {
  flame: Flame,
  droplets: Droplets,
  'book-open': BookOpen,
  dumbbell: Dumbbell,
  brain: Brain,
  moon: Moon,
  coffee: Coffee,
  footprints: Footprints,
  apple: Apple,
  code: Code,
  music: Music,
  heart: Heart,
}

export function getHabitIconList(
  t: Translations
): ReadonlyArray<{ name: HabitIconName; label: string }> {
  return [
    { name: 'flame', label: t.projects.habitIcons.flame },
    { name: 'droplets', label: t.projects.habitIcons.droplets },
    { name: 'book-open', label: t.projects.habitIcons.bookOpen },
    { name: 'dumbbell', label: t.projects.habitIcons.dumbbell },
    { name: 'brain', label: t.projects.habitIcons.brain },
    { name: 'moon', label: t.projects.habitIcons.moon },
    { name: 'coffee', label: t.projects.habitIcons.coffee },
    { name: 'footprints', label: t.projects.habitIcons.footprints },
    { name: 'apple', label: t.projects.habitIcons.apple },
    { name: 'code', label: t.projects.habitIcons.code },
    { name: 'music', label: t.projects.habitIcons.music },
    { name: 'heart', label: t.projects.habitIcons.heart },
  ]
}
