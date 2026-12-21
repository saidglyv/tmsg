export type AppLanguage = 'en' | 'ru' | 'az' | 'tr' | 'fr' | 'de' | 'es'

export type Priority = 0 | 1 | 2 | 3

export type TaskStatus = 'todo' | 'in_progress' | 'done'

export type TaskLayoutMode = 'list' | 'kanban' | 'timeline'

export type Recurrence = 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly' | null

export type ProjectIconName =
  | 'folder'
  | 'briefcase'
  | 'home'
  | 'star'
  | 'heart'
  | 'book'
  | 'code'
  | 'dumbbell'
  | 'shopping-cart'
  | 'plane'
  | 'music'
  | 'sparkles'

export interface Project {
  id: string
  name: string
  color: string
  icon: ProjectIconName
  order: number
  created_at?: string
  updated_at?: string
}

export interface Subtask {
  id: string
  title: string
  is_completed: boolean
}

export interface Task {
  id: string
  project_id: string | null
  title: string
  description_md: string
  due_date: string | null // YYYY-MM-DD
  due_time: string | null // HH:mm
  duration_min: number | null
  priority: Priority
  status: TaskStatus
  tags: string[]
  is_completed: boolean
  completed_at: string | null
  recurrence: Recurrence
  subtasks: Subtask[]
  focused_minutes: number
  pomodoro_sessions: number
  order: number
  created_at: string
  updated_at: string
}

export type SmartListId = (typeof import('@/lib/mobile-model').smartLists)[number]

export type ActiveView =
  | { type: 'smart'; id: SmartListId }
  | { type: 'project'; id: string }
  | { type: 'tag' | 'filter'; id: string }

export type AppSection =
  'tasks' | 'calendar' | 'pomodoro' | 'habits' | 'matrix' | 'analytics' | 'countdown'

export type ToggleableModule = 'calendar' | 'pomodoro' | 'habits' | 'matrix' | 'analytics'

export type ThemeMode = 'system' | 'light' | 'dark' | 'amoled'

export type TimeFormat = '24h' | '12h' | 'system'

export type DateFormat = 'DD.MM.YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD'

export type WeekStart =
  'monday' | 'sunday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday'

export type StartupView = 'today' | 'inbox' | 'calendar' | 'kanban' | 'habits'

export type DefaultDueDateOption = 'none' | 'today'

export type UiDensity = 'compact' | 'default' | 'comfortable'

export type FontScale = 'sm' | 'md' | 'lg'

export type FontFamilyChoice = import('@/lib/fonts').FontId | 'sans' | 'mono'

export type BorderRadiusChoice = 'sharp' | 'default' | 'soft'

export type CompletedTasksDisplay = 'bottom' | 'hide'

export type ReminderOffsetMin = 0 | 5 | 15 | 30

export type DesktopCloseBehavior = 'tray' | 'quit'

export type SettingsTabId =
  | 'tabs'
  | 'lists'
  | 'widgets'
  | 'coach'
  | 'swipes'
  | 'template'
  | 'general'
  | 'appearance'
  | 'focus'
  | 'notifications'
  | 'shortcuts'
  | 'desktop'
  | 'account'
  | 'data'
  | 'about'

export type ShortcutActionId =
  | 'newTask'
  | 'globalSearch'
  | 'openSettings'
  | 'toggleKanban'
  | 'toggleZen'
  | 'goToTasks'
  | 'goToCalendar'
  | 'goToPomodoro'
  | 'goToHabits'
  | 'goToMatrix'
  | 'goToAnalytics'

export interface CloudSettings {
  mobile: import('@/lib/mobile-model').Mobile
  // General
  language: AppLanguage
  timeFormat: TimeFormat
  dateFormat: DateFormat
  weekStart: WeekStart
  startupView: StartupView
  defaultProjectId: string | null
  defaultPriority: Priority
  defaultDueDate: DefaultDueDateOption
  enableNlp: boolean
  confirmBeforeDelete: boolean

  // Appearance & Layout
  themeMode: ThemeMode
  accentColor: string
  density: UiDensity
  fontScale: FontScale
  fontFamily: FontFamilyChoice
  borderRadius: BorderRadiusChoice
  reduceMotion: boolean
  enabledModules: Record<ToggleableModule, boolean>

  // Focus & Tasks
  focusDuration: number
  shortBreakDuration: number
  longBreakDuration: number
  sessionsBeforeLongBreak: number
  autoStartBreaks: boolean
  autoStartPomodoros: boolean
  timerSoundEnabled: boolean
  timerSoundVolume: number
  defaultAmbientNoise: AmbientNoiseType
  completedTasksDisplay: CompletedTasksDisplay
  showSidebarCounts: boolean
  autoRolloverOverdue: boolean

  // Notifications
  notificationsEnabled: boolean
  defaultReminderOffsetMin: ReminderOffsetMin
  morningDigestEnabled: boolean
  morningDigestTime: string // HH:mm
  quietHoursEnabled: boolean
  quietHoursStart: string // HH:mm
  quietHoursEnd: string // HH:mm

  // Shortcuts
  shortcuts: Record<ShortcutActionId, string>
  vimModeEnabled: boolean

  // Profile
  displayName: string
}

export type OnboardingStep = 'welcome' | 'email' | 'modules' | 'lists' | 'accent'

export interface LocalSystemSettings {
  // Absent on pre-onboarding installs. False means setup was started but not finished.
  onboardingCompleted?: boolean
  autostartEnabled: boolean
  closeBehavior: DesktopCloseBehavior
  startMinimizedToTray: boolean
  globalQuickAddShortcut: string
  alwaysOnTop: boolean
}

export interface ParsedTaskInput {
  urls?: string[]
  title: string
  due_date: string | null
  due_time: string | null
  priority: Priority | null
  project_id: string | null
  matchedProjectName: string | null
  tags: string[]
  matchedDateText: string | null
  matchedTimeText: string | null
}

// Calendar
export type CalendarViewMode = 'day' | 'week' | 'three' | 'agenda' | 'timeline' | 'month' | 'year'

// Pomodoro / Focus
export type PomodoroMode = 'focus' | 'short_break' | 'long_break'

export type AmbientNoiseType = 'off' | 'white' | 'brown' | 'rain' | 'cafe'

export interface FocusSession {
  id: string
  task_id: string | null
  task_title: string | null
  mode: PomodoroMode
  duration_min: number
  started_at: string
  completed_at: string
  date: string // YYYY-MM-DD
  updated_at?: string
}

// Habits
export type HabitIconName =
  | 'flame'
  | 'droplets'
  | 'book-open'
  | 'dumbbell'
  | 'brain'
  | 'moon'
  | 'coffee'
  | 'footprints'
  | 'apple'
  | 'code'
  | 'music'
  | 'heart'

export interface Habit {
  id: string
  name: string
  icon: HabitIconName
  color: string
  daily_goal: number
  unit: string
  logs: Record<string, number> // YYYY-MM-DD -> completed count
  created_at: string
  updated_at?: string
  order: number
}

// Supabase Auth & Offline Sync
export type SyncStatus = 'local' | 'synced' | 'syncing' | 'offline' | 'error'

export type SyncTableName =
  'projects' | 'tasks' | 'habits' | 'habit_logs' | 'focus_sessions' | 'user_settings'

export type SyncOperation = 'upsert' | 'delete'

export interface AuthUserInfo {
  id: string
  email: string
  displayName?: string
}

export interface DbProjectRow {
  id: string
  user_id: string
  name: string
  color: string
  icon: string
  sort_order: number
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface DbTaskRow {
  id: string
  user_id: string
  project_id: string | null
  title: string
  description_md: string
  due_date: string | null
  due_time: string | null
  duration_min: number | null
  priority: number
  status?: string
  tags: string[]
  is_completed: boolean
  completed_at: string | null
  recurrence: string | null
  subtasks: Subtask[]
  focused_minutes?: number
  pomodoro_sessions?: number
  sort_order: number
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface DbHabitRow {
  id: string
  user_id: string
  name: string
  icon: string
  color: string
  daily_goal: number
  unit: string
  sort_order: number
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface DbHabitLogRow {
  id: string
  user_id: string
  habit_id: string
  log_date: string
  count: number
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface DbFocusSessionRow {
  id: string
  user_id: string
  task_id: string | null
  task_title: string | null
  mode: string
  duration_min: number
  started_at: string
  completed_at: string
  session_date: string
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface DbUserSettingsRow {
  user_id: string
  settings: Partial<CloudSettings>
  created_at: string
  updated_at: string
}

export type SyncRowWithoutUser =
  | Omit<DbProjectRow, 'user_id'>
  | Omit<DbTaskRow, 'user_id'>
  | Omit<DbHabitRow, 'user_id'>
  | Omit<DbHabitLogRow, 'user_id'>
  | Omit<DbFocusSessionRow, 'user_id'>
  | Pick<DbUserSettingsRow, 'settings' | 'updated_at'>

export interface SyncQueueItem {
  queueKey: string // `${userId}:${table}:${recordId}`
  userId: string
  mutationId: string
  failed?: string
  table: SyncTableName
  recordId: string
  operation: SyncOperation
  payload: SyncRowWithoutUser
  updatedAt: string
  createdAt: string
  retryCount: number
}

export interface TmsgBackupPayload {
  app: 'tmsg'
  version: string
  exported_at: string
  projects: Project[]
  tasks: Task[]
  habits: Habit[]
  focus_sessions: FocusSession[]
  settings?: Partial<CloudSettings>
}
