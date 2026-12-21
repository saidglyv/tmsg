import { useIsMobileViewport } from '../ui/responsive-modal'
import { FontPicker } from './FontPicker'
import { Backdrop } from './Backdrop'
import { useUiStore } from '@/stores/useUiStore'
import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Check } from 'lucide-react'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switches } from './MobileSettings'
import { configure } from '@/stores/mobile'
import { useTranslation } from '@/i18n/useTranslation'
import { useDeviceAppearance } from '@/lib/android'
import { ACCENT_PRESETS, getContrastForeground } from '@/lib/theme-engine'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import type { BorderRadiusChoice, FontScale, ThemeMode, ToggleableModule, UiDensity } from '@/types'
import { ToggleSwitch } from './SettingsFields'

export function AppearanceSettings() {
  const phone = useIsMobileViewport()
  const [page, go] = useState('theme')
  const display = !phone || page === 'display'
  const { t, m } = useTranslation()
  const cloud = useSettingsStore((s) => s.cloud)
  const updateCloud = useSettingsStore((s) => s.updateCloudSettings)
  const toggleModule = useSettingsStore((s) => s.toggleModule)
  const activeSection = useUiStore((s) => s.activeSection)
  const setActiveSection = useUiStore((s) => s.setActiveSection)
  const [customHexDraft, setCustomHexDraft] = useState<string | null>(null)
  const deviceAccent = useDeviceAppearance((s) => s.accent)
  const accent = (cloud.mobile.systemAccent && deviceAccent) || cloud.accentColor
  const customHexInput = customHexDraft ?? accent
  const chooseColor = (accentColor: string) =>
    updateCloud({ accentColor, mobile: { ...cloud.mobile, systemAccent: false } })

  const handleToggleModule = (mod: ToggleableModule, enabled: boolean) => {
    toggleModule(mod, enabled)
    if (!enabled && activeSection === mod) {
      setActiveSection('tasks')
    }
  }

  return (
    <div className="relative space-y-6">
      {phone && (
        <div className="phone-segments">
          {(['theme', 'appIcon', 'display'] as const).map((key) => (
            <button key={key} aria-pressed={page === key} onClick={() => go(key)}>
              {m(key)}
            </button>
          ))}
        </div>
      )}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={phone ? page : 'desktop'}
          className="appearance-page space-y-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{
            opacity: 0,
            pointerEvents: 'none',
            transition: { duration: 0.18, ease: [0.4, 0, 1, 1] },
          }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          {phone && page === 'appIcon' && <Backdrop section="icon" />}
          {display && (
            <>
              <div className="grid grid-cols-2 gap-3">
                {[false, true].map((page) => (
                  <button
                    className="pill flex-col"
                    key={String(page)}
                    aria-pressed={page === cloud.mobile.page}
                    onClick={() => configure({ page })}
                  >
                    <span className="flex h-20 w-14 items-end rounded-lg border border-border bg-background p-1">
                      <span
                        className={cn(
                          'w-full rounded bg-primary/25 p-1',
                          page ? 'h-full' : 'h-2/3'
                        )}
                      >
                        <span className="mb-1 block h-1 w-2/3 rounded bg-primary" />
                        <span className="block h-1 rounded bg-primary/40" />
                      </span>
                    </span>
                    {m(page ? 'page' : 'dialog')}
                  </button>
                ))}
              </div>
              <Switches
                items={[
                  ['colors', m('color')],
                  ['strike', m('strike')],
                  ['ignoreNotes', m('ignoreNotes')],
                ]}
              />
            </>
          )}
          {(!phone || page === 'theme') && (
            <>
              <div className="space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t.settings.appearance.themeMode}
                </span>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {(
                    [
                      {
                        id: 'system',
                        label: t.settings.appearance.themeSystem,
                        preview: 'bg-gradient-to-r from-zinc-100 to-zinc-900',
                      },
                      {
                        id: 'light',
                        label: t.settings.appearance.themeLight,
                        preview: 'bg-zinc-100 border border-zinc-300',
                      },
                      {
                        id: 'dark',
                        label: t.settings.appearance.themeDark,
                        preview: 'bg-[#121316] border border-zinc-700',
                      },
                      {
                        id: 'amoled',
                        label: t.settings.appearance.themeAmoled,
                        preview: 'bg-black border border-zinc-800',
                      },
                    ] as ReadonlyArray<{ id: ThemeMode; label: string; preview: string }>
                  ).map((item) => {
                    const selected = cloud.themeMode === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => updateCloud({ themeMode: item.id })}
                        className={cn(
                          'flex flex-col items-start gap-2 rounded-xl border p-3 text-left transition-colors',
                          selected
                            ? 'border-primary bg-primary/12 text-foreground'
                            : 'border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground'
                        )}
                      >
                        <div className={cn('h-6 w-full rounded-md', item.preview)} />
                        <span className="text-xs font-medium text-foreground">{item.label}</span>
                      </button>
                    )
                  })}
                </div>
                {cloud.themeMode === 'amoled' && (
                  <p className="text-[11px] text-muted-foreground">
                    {t.settings.appearance.amoledHint}
                  </p>
                )}
              </div>

              {!phone && <Backdrop />}
              <div className="space-y-2.5 rounded-2xl border border-border bg-card/60 p-4">
                <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t.settings.appearance.accentColor}
                </span>
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                  <div className="grid w-fit grid-cols-4 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
                    {ACCENT_PRESETS.map((swatch) => {
                      const active = accent.toLowerCase() === swatch.hex.toLowerCase()
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          onClick={() => {
                            setCustomHexDraft(null)
                            chooseColor(swatch.hex)
                          }}
                          title={swatch.name}
                          aria-label={swatch.name}
                          className={cn(
                            'flex h-8 w-8 items-center justify-center rounded-full transition-transform hover:scale-110',
                            active && 'ring-2 ring-foreground ring-offset-2 ring-offset-card'
                          )}
                          style={{ backgroundColor: swatch.hex }}
                        >
                          {active && (
                            <Check
                              className="h-3.5 w-3.5"
                              style={{ color: getContrastForeground(swatch.hex) }}
                            />
                          )}
                        </button>
                      )
                    })}
                  </div>

                  {/* Custom HEX Picker + Input */}
                  <div className="flex items-center gap-1.5 sm:ml-auto">
                    <span className="text-xs text-muted-foreground">
                      {t.settings.appearance.customHex}:
                    </span>
                    <input
                      type="color"
                      value={accent}
                      onChange={(e) => {
                        setCustomHexDraft(null)
                        chooseColor(e.target.value)
                      }}
                      className="h-8 w-8 cursor-pointer rounded border border-border bg-transparent p-0.5"
                    />
                    <Input
                      value={customHexInput}
                      onChange={(e) => {
                        const val = e.target.value
                        setCustomHexDraft(val)
                        if (/^#[0-9a-fA-F]{6}$/.test(val)) {
                          chooseColor(val.toLowerCase())
                          setCustomHexDraft(null)
                        }
                      }}
                      maxLength={7}
                      className="h-8 w-24 font-mono text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Density, Font, Radius, Motion */}
              {phone && <Backdrop section="theme" />}
            </>
          )}
          {display && (
            <>
              <div className="grid gap-4 rounded-2xl border border-border bg-card/60 p-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-foreground">
                    {t.settings.appearance.density}
                  </span>
                  <Select
                    value={cloud.density}
                    onValueChange={(v) => updateCloud({ density: v as UiDensity })}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="compact">
                        {t.settings.appearance.densityCompact}
                      </SelectItem>
                      <SelectItem value="default">
                        {t.settings.appearance.densityDefault}
                      </SelectItem>
                      <SelectItem value="comfortable">
                        {t.settings.appearance.densityComfortable}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-foreground">
                    {t.settings.appearance.fontScale} ·{' '}
                    {cloud.mobile.font ?? { sm: 14.5, md: 16, lg: 17.5 }[cloud.fontScale]}px
                    <input
                      className="block w-full accent-primary"
                      aria-label={t.settings.appearance.fontScale}
                      type="range"
                      min={13}
                      max={21}
                      step={0.5}
                      value={cloud.mobile.font ?? { sm: 14.5, md: 16, lg: 17.5 }[cloud.fontScale]}
                      onChange={(e) => configure({ font: +e.target.value })}
                    />
                    <span className="block rounded-xl bg-muted p-3 text-base">
                      {m('preview')} · {t.onboarding.examples[0]}
                    </span>
                  </span>
                  <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-background/60 p-1">
                    {(['sm', 'md', 'lg'] as ReadonlyArray<FontScale>).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() =>
                          updateCloud({
                            fontScale: sz,
                            mobile: { ...cloud.mobile, font: undefined },
                          })
                        }
                        className={cn(
                          'rounded-md py-1 text-xs font-semibold uppercase transition-colors',
                          !cloud.mobile.font && cloud.fontScale === sz
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>

                <FontPicker />
                {!phone && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-foreground">
                      {t.settings.appearance.borderRadius}
                    </span>
                    <Select
                      value={cloud.borderRadius}
                      onValueChange={(v) => updateCloud({ borderRadius: v as BorderRadiusChoice })}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="sharp">{t.settings.appearance.radiusSharp}</SelectItem>
                        <SelectItem value="default">
                          {t.settings.appearance.radiusDefault}
                        </SelectItem>
                        <SelectItem value="soft">{t.settings.appearance.radiusSoft}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-3 sm:col-span-2">
                  <div>
                    <p className="text-xs font-medium text-foreground">
                      {t.settings.appearance.reduceMotion}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {t.settings.appearance.reduceMotionDesc}
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={cloud.reduceMotion}
                    onChange={(v) => updateCloud({ reduceMotion: v })}
                  />
                </div>
              </div>

              {/* Feature Toggles (Modularity) */}
              <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t.settings.appearance.modulesTitle}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {t.settings.appearance.modulesDesc}
                  </p>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  {(
                    [
                      { id: 'calendar', label: t.nav.calendar },
                      { id: 'pomodoro', label: t.nav.pomodoro },
                      { id: 'habits', label: t.nav.habits },
                      { id: 'matrix', label: t.matrix.title },
                      { id: 'analytics', label: t.nav.analytics },
                    ] as ReadonlyArray<{ id: ToggleableModule; label: string }>
                  ).map((mod) => {
                    const enabled = cloud.enabledModules[mod.id]
                    return (
                      <div
                        key={mod.id}
                        className="flex items-center justify-between rounded-xl border border-border/70 bg-background/50 px-3 py-2"
                      >
                        <span className="text-xs font-medium text-foreground">{mod.label}</span>
                        <ToggleSwitch
                          label={mod.label}
                          checked={enabled}
                          onChange={(v) => handleToggleModule(mod.id, v)}
                        />
                      </div>
                    )
                  })}
                </div>
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
