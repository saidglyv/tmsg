import type { Translations } from '@/i18n'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useSyncStore } from '@/stores/useSyncStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type { CloudSettings, OnboardingStep, Project, ProjectIconName } from '@/types'

export const STARTER_LISTS = [
  { id: 'work', icon: 'briefcase', color: '#5e7bff' },
  { id: 'personal', icon: 'home', color: '#1f9d73' },
  { id: 'shopping', icon: 'shopping-cart', color: '#d98b1e' },
  { id: 'learning', icon: 'book', color: '#7c63e6' },
  { id: 'wishlist', icon: 'star', color: '#c9568c' },
  { id: 'fitness', icon: 'dumbbell', color: '#1a9bb5' },
] as const satisfies ReadonlyArray<{
  id: keyof Translations['onboarding']['lists']
  icon: ProjectIconName
  color: string
}>

export type StarterListId = (typeof STARTER_LISTS)[number]['id']

const previousStep: Record<OnboardingStep, OnboardingStep | null> = {
  welcome: null,
  email: 'welcome',
  modules: 'welcome',
  lists: 'modules',
  accent: 'lists',
}

export function goBackInOnboarding(step: OnboardingStep) {
  const settings = useSettingsStore.getState()
  if (step === 'welcome' && !settings.local.onboardingCompleted) return false
  settings.setOnboardingStep(previousStep[step])
  return true
}

// Called once at startup, after both IndexedDB and the initial auth session
// have resolved. A sign-in *during* setup must not count as a legacy session.
export function initializeOnboarding() {
  const { tasks, projects } = useTaskStore.getState()
  const { user, localOnlyMode } = useSyncStore.getState()
  const { local, updateLocalSettings, setOnboardingStep } = useSettingsStore.getState()
  if (local.onboardingCompleted === undefined) {
    const existing = Boolean(user || localOnlyMode || tasks.length || projects.length)
    updateLocalSettings({ onboardingCompleted: existing })
    if (existing) return
  }
  if (!local.onboardingCompleted) setOnboardingStep(user ? 'modules' : 'welcome')
}

function nameKey(name: string) {
  return name.trim().normalize('NFC').toLowerCase()
}

export function existingStarterLists(projects: Project[], t: Translations) {
  const names = new Set(projects.map((project) => nameKey(project.name)))
  return STARTER_LISTS.filter(({ id }) => names.has(nameKey(t.onboarding.lists[id]))).map(({ id }) => id)
}

export function finishOnboarding(
  settings: Pick<CloudSettings, 'enabledModules' | 'accentColor'> &
    Partial<Pick<CloudSettings, 'themeMode' | 'mobile'>>,
  selected: StarterListId[],
  t: Translations
) {
  const { user, setLocalOnlyMode } = useSyncStore.getState()
  const { projects, addProject } = useTaskStore.getState()
  const { updateCloudSettings, updateLocalSettings, setOnboardingStep } = useSettingsStore.getState()
  if (!user) setLocalOnlyMode(true)
  // Recheck at commit time: projects can arrive via sync while the wizard is open.
  const existing = existingStarterLists(projects, t)
  for (const { id, color, icon } of STARTER_LISTS) {
    if (selected.includes(id) && !existing.includes(id)) {
      addProject({ name: t.onboarding.lists[id], color, icon })
    }
  }
  updateCloudSettings(settings)
  updateLocalSettings({ onboardingCompleted: true })
  setOnboardingStep(null)
}
