import { AnimatePresence, motion } from 'framer-motion'
import { useLayoutEffect, useEffect, useState, type CSSProperties } from 'react'
import { CalendarClock, ArrowLeft, Check, Mail, type LucideIcon } from 'lucide-react'
import { AuthScreen } from '@/components/auth/AuthScreen'
import { AppLogo } from '@/components/ui/AppLogo'
import { Button } from '@/components/ui/button'
import { useTranslation } from '@/i18n/useTranslation'
import { MOBILE_MODULES, PROJECT_ICONS } from '@/lib/constants'
import {
  existingStarterLists,
  finishOnboarding,
  goBackInOnboarding,
  STARTER_LISTS,
  type StarterListId,
} from '@/lib/onboarding'
import {
  applyAppearanceToDocument,
  ACCENT_PRESETS,
  getContrastForeground,
} from '@/lib/theme-engine'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useSyncStore } from '@/stores/useSyncStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type { CloudSettings, OnboardingStep } from '@/types'
import { CalendarPreview, ListsPreview, ModulesPreview } from './Previews'
import { WelcomeCarousel } from './WelcomeCarousel'

const firstRunModules: CloudSettings['enabledModules'] = {
  calendar: true,
  pomodoro: false,
  habits: false,
  matrix: false,
  analytics: false,
}
const setupSteps = ['modules', 'lists', 'accent'] as const
const actionStyle =
  'min-h-13 w-full whitespace-normal rounded-2xl text-base font-semibold active:scale-[.99]'

function SelectedBadge() {
  return (
    <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground ring-2 ring-background">
      <Check className="size-3.5" strokeWidth={3} />
    </span>
  )
}

function Choice({
  label,
  icon: Icon,
  color,
  selected,
  locked,
  onClick,
}: {
  label: string
  icon: LucideIcon
  color?: string
  selected: boolean
  locked?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={locked}
      onClick={onClick}
      className={cn(
        'relative flex min-h-[clamp(3.625rem,9dvh,5rem)] items-center gap-2 rounded-2xl border bg-card px-2 py-2.5 text-left text-sm leading-tight font-medium transition-colors',
        'min-[360px]:px-3 min-[380px]:gap-2.5 min-[380px]:text-[.94rem] sm:px-4 sm:text-base',
        'enabled:hover:bg-accent enabled:active:scale-[.98] disabled:cursor-default',
        selected ? 'border-primary/55 bg-primary/10' : 'border-border'
      )}
    >
      <Icon className="size-4.5 shrink-0 text-primary min-[360px]:size-5" style={{ color }} />
      <span className="[overflow-wrap:anywhere]">{label}</span>
      {selected && <SelectedBadge />}
    </button>
  )
}

function AccentPicker({
  current,
  selected,
  onSelect,
}: {
  current: string
  selected: string
  onSelect: (hex: string) => void
}) {
  const { t } = useTranslation()
  const palette: { hex: string; label: string }[] = ACCENT_PRESETS.map(({ hex, name }) => ({
    hex,
    label: t.onboarding.colors[name],
  }))
  if (!palette.some(({ hex }) => hex === current)) {
    palette.unshift({ hex: current, label: current })
  }
  return (
    <div className="-mx-2 flex shrink-0 gap-3 overflow-x-auto px-2 py-2 [scrollbar-width:none]! md:justify-between md:gap-2">
      {palette.map(({ hex, label }) => (
        <button
          key={hex}
          type="button"
          aria-label={label}
          title={label}
          aria-pressed={selected === hex}
          onClick={() => onSelect(hex)}
          ref={(button) => {
            if (button && selected === hex)
              button.scrollIntoView({ inline: 'nearest', block: 'nearest' })
          }}
          className="relative size-[clamp(2.875rem,13vw,3.5rem)] shrink-0 scroll-mx-2 rounded-xl bg-linear-to-b from-white/20 to-transparent shadow-[inset_0_0_0_1px_#ffffff30] transition-transform active:scale-95 md:size-11"
          style={{ backgroundColor: hex }}
        >
          {selected === hex && <SelectedBadge />}
        </button>
      ))}
    </div>
  )
}

export function Onboarding({ step }: { step: OnboardingStep }) {
  const { t, m } = useTranslation()
  const copy = t.onboarding
  const cloud = useSettingsStore((s) => s.cloud)
  const replay = useSettingsStore((s) => s.local.onboardingCompleted)
  const navigate = useSettingsStore((s) => s.setOnboardingStep)
  const user = useSyncStore((s) => s.user)
  const configured = useSyncStore((s) => s.isConfigured)
  const pulling = useSyncStore((s) => s.isOnline && s.status === 'syncing' && !s.lastSyncedAt)
  const projects = useTaskStore((s) => s.projects)

  // Keep edits local. Untouched options follow settings arriving from the initial sync.
  const [overrides, setOverrides] = useState<Partial<CloudSettings['enabledModules']>>({})
  const [countdown, setCountdown] = useState<boolean>()
  const [theme, setTheme] = useState<CloudSettings['themeMode']>()
  const [accent, setAccent] = useState<string>()
  const [lists, setLists] = useState<StarterListId[]>()
  const enabledModules = {
    ...(replay || user ? cloud.enabledModules : firstRunModules),
    ...overrides,
  }
  const accentColor = accent ?? cloud.accentColor
  useLayoutEffect(() => {
    if (step !== 'accent') return
    applyAppearanceToDocument({ ...cloud, themeMode: theme ?? cloud.themeMode, accentColor })
    return () => applyAppearanceToDocument(useSettingsStore.getState().cloud)
  }, [step, cloud, theme, accentColor])
  const existing = existingStarterLists(projects, t)
  const chosen: StarterListId[] = lists ?? (!replay && !projects.length ? ['work', 'personal'] : [])
  const selected = [...new Set([...existing, ...chosen])]
  const canGoBack = step !== 'welcome' || replay

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) goBackInOnboarding(step)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [step])

  if (step === 'email') {
    return (
      <AuthScreen
        onCancel={() => navigate('welcome')}
        onContinueLocal={() => navigate('modules')}
      />
    )
  }

  const titles = { modules: copy.chooseModules, lists: copy.chooseLists, accent: copy.chooseAccent }
  const proceed = () => {
    if (step === 'accent') {
      const hidden: typeof cloud.mobile.hidden = cloud.mobile.hidden.filter(
        (x) => x !== 'countdown'
      )
      if (!(countdown ?? !cloud.mobile.hidden.includes('countdown'))) hidden.push('countdown')
      finishOnboarding(
        {
          enabledModules,
          accentColor,
          themeMode: theme ?? cloud.themeMode,
          mobile: { ...cloud.mobile, hidden },
        },
        chosen,
        t
      )
    } else navigate(step === 'modules' ? 'lists' : 'accent')
  }
  const waiting = step === 'accent' && user && pulling

  return (
    <main className="safe-area-app safe-area-bottom flex h-dvh justify-center bg-background text-foreground md:items-center md:bg-sidebar">
      <section
        className="relative flex h-full w-full overflow-hidden max-w-[480px] flex-col bg-background md:h-[calc(100dvh-2.5rem)] md:max-h-[850px] md:rounded-[2rem] md:border md:border-border md:shadow-xl"
        style={
          {
            '--primary': accentColor,
            '--primary-foreground': getContrastForeground(accentColor),
          } as CSSProperties
        }
      >
        <header className="relative flex min-h-[clamp(2.75rem,7dvh,3.5rem)] shrink-0 items-center justify-center px-4">
          {canGoBack && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute left-2 size-11 rounded-full [&_svg]:size-5"
              aria-label={t.common.back}
              onClick={() => goBackInOnboarding(step)}
            >
              <ArrowLeft />
            </Button>
          )}
          {step === 'welcome' && (
            <div className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <AppLogo />
              {t.common.appName}
            </div>
          )}
        </header>

        <AnimatePresence initial={false} mode="popLayout">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{
              opacity: 0,
              x: -8,
              pointerEvents: 'none',
              transition: { duration: 0.18, ease: [0.4, 0, 1, 1] },
            }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="flex min-h-0 flex-1 flex-col overflow-y-auto px-[clamp(1.125rem,5.6vw,2rem)]"
          >
            {step === 'welcome' ? (
              <>
                <WelcomeCarousel />
                <div className="flex shrink-0 flex-col items-center gap-2 py-[clamp(.5rem,2dvh,1rem)]">
                  {user ? (
                    <>
                      <p className="mb-1 max-w-full truncate text-sm text-muted-foreground">
                        {user.email}
                      </p>
                      <Button className={actionStyle} onClick={() => navigate('modules')}>
                        {copy.next}
                      </Button>
                    </>
                  ) : (
                    <>
                      {configured && (
                        <Button className={actionStyle} onClick={() => navigate('email')}>
                          <Mail />
                          {copy.email}
                        </Button>
                      )}
                      <Button
                        variant={configured ? 'ghost' : 'default'}
                        className={
                          configured
                            ? 'min-h-12 w-full whitespace-normal text-muted-foreground'
                            : actionStyle
                        }
                        onClick={() => navigate('modules')}
                      >
                        {copy.local}
                      </Button>
                    </>
                  )}
                </div>
              </>
            ) : (
              <>
                {step === 'modules' && <ModulesPreview enabled={enabledModules} />}
                {step === 'lists' && <ListsPreview selected={selected} />}
                {step === 'accent' && <CalendarPreview />}
                <h1
                  aria-live="polite"
                  className="my-[clamp(.875rem,3dvh,1.75rem)] shrink-0 text-center text-[clamp(1.125rem,5.4vw,1.5rem)] leading-tight font-bold tracking-tight text-balance"
                >
                  {titles[step]}
                </h1>
                {step === 'accent' ? (
                  <>
                    <div className="prefs mb-4 flex flex-wrap justify-center gap-2">
                      {(['light', 'dark', 'amoled', 'system'] as const).map((x) => (
                        <button
                          type="button"
                          className="pill"
                          aria-pressed={(theme ?? cloud.themeMode) === x}
                          key={x}
                          onClick={() => setTheme(x)}
                        >
                          {
                            {
                              light: t.settings.appearance.themeLight,
                              dark: t.settings.appearance.themeDark,
                              amoled: t.settings.appearance.themeAmoled,
                              system: t.settings.appearance.themeSystem,
                            }[x]
                          }
                        </button>
                      ))}
                    </div>
                    <AccentPicker
                      current={cloud.accentColor}
                      selected={accentColor}
                      onSelect={setAccent}
                    />
                  </>
                ) : (
                  <div className="mb-auto grid shrink-0 grid-cols-2 gap-[clamp(.75rem,1.9dvh,1.125rem)]">
                    {step === 'modules' ? (
                      <>
                        {MOBILE_MODULES.map(({ id, icon }) => (
                          <Choice
                            key={id}
                            icon={icon}
                            label={
                              id === 'matrix'
                                ? t.matrix.title
                                : id === 'pomodoro'
                                  ? t.pomodoro.title
                                  : t.nav[id]
                            }
                            selected={id === 'tasks' || enabledModules[id]}
                            locked={id === 'tasks'}
                            onClick={() => {
                              if (id !== 'tasks')
                                setOverrides({ ...overrides, [id]: !enabledModules[id] })
                            }}
                          />
                        ))}
                        <Choice
                          icon={CalendarClock}
                          label={m('countdown')}
                          selected={countdown ?? !cloud.mobile.hidden.includes('countdown')}
                          onClick={() =>
                            setCountdown(!(countdown ?? !cloud.mobile.hidden.includes('countdown')))
                          }
                        />
                      </>
                    ) : (
                      STARTER_LISTS.map(({ id, icon, color }) => (
                        <Choice
                          key={id}
                          icon={PROJECT_ICONS[icon]}
                          label={copy.lists[id]}
                          color={color}
                          selected={selected.includes(id)}
                          locked={existing.includes(id)}
                          onClick={() =>
                            setLists(
                              chosen.includes(id)
                                ? chosen.filter((item) => item !== id)
                                : [...chosen, id]
                            )
                          }
                        />
                      ))
                    )}
                  </div>
                )}
                <footer className="shrink-0 pt-[clamp(.75rem,2.3dvh,1.75rem)]">
                  <Button className={actionStyle} disabled={!!waiting} onClick={proceed}>
                    {waiting ? t.sync.syncing : step === 'accent' ? copy.finish : copy.next}
                  </Button>
                  <div
                    className="flex justify-center gap-1 py-[clamp(.5rem,1.5dvh,.875rem)]"
                    aria-hidden="true"
                  >
                    {setupSteps.map((item) => (
                      <span
                        key={item}
                        className={cn(
                          'h-1.5 rounded-full',
                          item === step ? 'w-5 bg-primary' : 'w-1.5 bg-muted-foreground/40'
                        )}
                      />
                    ))}
                  </div>
                </footer>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </section>
    </main>
  )
}
