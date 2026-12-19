import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { getDictionary, loadDictionary, SUPPORTED_LANGUAGES } from '@/i18n'
import { getMobileTabs } from '@/lib/constants'
import { idbStorage } from '@/lib/idb-storage'
import {
  existingStarterLists, finishOnboarding, goBackInOnboarding, initializeOnboarding, STARTER_LISTS,
} from '@/lib/onboarding'
import { ACCENT_PRESETS } from '@/lib/theme-engine'
import { createInitialData } from '@/stores/seed-tasks'
import {
  createDefaultCloudSettings, LOCAL_SYSTEM_SETTINGS_KEY, SETTINGS_CACHE_KEY, useSettingsStore,
} from '@/stores/useSettingsStore'
import { useSyncStore } from '@/stores/useSyncStore'
import { useTaskStore } from '@/stores/useTaskStore'

vi.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }))

const user = { id: 'user', email: 'test@example.org' }
const choices = {
  enabledModules: { calendar: false, pomodoro: true, habits: false, matrix: true, analytics: false },
  accentColor: '#14b8a6',
}

beforeEach(async () => {
  const cache = new Map<string, string>()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => cache.get(key) ?? null,
      setItem: (key: string, value: string) => cache.set(key, value),
      removeItem: (key: string) => cache.delete(key),
    },
  })
  await useTaskStore.persist.rehydrate()
  useTaskStore.setState({ tasks: [], projects: [] })
  useSettingsStore.setState({
    local: useSettingsStore.getInitialState().local,
    cloud: createDefaultCloudSettings('en'),
    onboardingStep: null,
  })
  useSyncStore.setState({ user: null, localOnlyMode: false, authInitialized: true })
})

afterEach(() => { vi.unstubAllGlobals() })

it('starts empty and does not complete setup when navigating back', () => {
  expect(useTaskStore.getInitialState()).toMatchObject({ projects: [], tasks: [] })
  initializeOnboarding()
  expect(useSettingsStore.getState().onboardingStep).toBe('welcome')
  expect(goBackInOnboarding('welcome')).toBe(false)
  expect(goBackInOnboarding('email')).toBe(true)
  expect(useSettingsStore.getState().onboardingStep).toBe('welcome')
  expect(useSettingsStore.getState().local.onboardingCompleted).toBe(false)
  expect(useSyncStore.getState().localOnlyMode).toBe(false)
})

it.each(['tasks', 'projects'] as const)('preserves persisted v1.1 %s and skips setup', async (key) => {
  const rows = createInitialData()[key]
  await idbStorage.setItem('tmsg-tasks-v1', JSON.stringify({ state: { [key]: rows }, version: 0 }))
  await useTaskStore.persist.rehydrate()
  initializeOnboarding()
  expect(useTaskStore.getState()[key]).toEqual(rows)
  expect(useSettingsStore.getState()).toMatchObject({
    onboardingStep: null, local: { onboardingCompleted: true },
  })
})

it.each([{ user }, { localOnlyMode: true }])('skips setup for an existing session even without tasks', (state) => {
  useSyncStore.setState(state)
  initializeOnboarding()
  expect(useSettingsStore.getState().onboardingStep).toBeNull()
  expect(useSettingsStore.getState().local.onboardingCompleted).toBe(true)
})

it('resumes unfinished setup after email login without switching to local mode', () => {
  initializeOnboarding()
  useSyncStore.getState().setUser(user)
  initializeOnboarding()
  expect(useSettingsStore.getState().onboardingStep).toBe('modules')
  finishOnboarding(choices, [], getDictionary('en'))
  expect(useSyncStore.getState()).toMatchObject({ user, localOnlyMode: false })
  expect(useTaskStore.getState().projects).toEqual([])
})

it('commits localized lists and settings once, preserving the theme and keeping completion local', async () => {
  await loadDictionary('ru')
  const t = getDictionary('ru')
  initializeOnboarding()
  useSettingsStore.getState().updateCloudSettings({ themeMode: 'light', language: 'ru' })
  const project = useTaskStore.getState().addProject({ name: '  РАБОТА  ', color: '#112233', icon: 'code' })
  expect(existingStarterLists([project], t)).toEqual(['work'])
  finishOnboarding(choices, ['work', 'learning'], t)
  const projects = useTaskStore.getState().projects
  expect(projects).toEqual([project, expect.objectContaining({ name: 'Учёба', icon: 'book' })])
  expect(useSyncStore.getState().localOnlyMode).toBe(true)
  const cloud = JSON.parse(window.localStorage.getItem(SETTINGS_CACHE_KEY)!)
  expect(cloud).toMatchObject({ ...choices, themeMode: 'light', language: 'ru' })
  expect(cloud).not.toHaveProperty('onboardingCompleted')
  expect(JSON.parse(window.localStorage.getItem(LOCAL_SYSTEM_SETTINGS_KEY)!)).toMatchObject({
    onboardingCompleted: true,
  })
  initializeOnboarding()
  expect(useSettingsStore.getState().onboardingStep).toBeNull()
  useSettingsStore.getState().setOnboardingStep('welcome')
  expect(goBackInOnboarding('welcome')).toBe(true)
  expect(useSettingsStore.getState().onboardingStep).toBeNull()
  finishOnboarding(choices, ['work', 'learning'], t)
  expect(useTaskStore.getState().projects).toEqual(projects)
})

it('keeps Tasks in the mobile bar and routes selected secondary modules to More', () => {
  const { primaryTabs, overflowModules } = getMobileTabs(getDictionary('en'), choices.enabledModules)
  expect(primaryTabs.map((tab) => tab.id)).toEqual(['tasks', 'pomodoro'])
  expect(overflowModules.map((tab) => tab.id)).toEqual(['matrix'])
})

it('has distinct starter lists, slides and palette labels in every supported language', async () => {
  for (const { code } of SUPPORTED_LANGUAGES) {
    await loadDictionary(code)
    const { onboarding } = getDictionary(code)
    const names = STARTER_LISTS.map(({ id }) => onboarding.lists[id])
    expect(new Set(names).size).toBe(6)
    expect(Object.values(onboarding.slides).flat().every(Boolean)).toBe(true)
    expect(ACCENT_PRESETS.every(({ name }) => onboarding.colors[name])).toBe(true)
  }
})
