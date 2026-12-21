import { Choice } from '@/components/ui/fields'
import { DateField } from '@/components/ui/DateField'
import { useDeviceAppearance } from '@/lib/android'
import { Check, ChevronRight, RotateCcw } from 'lucide-react'
import { SUPPORTED_LANGUAGES } from '@/i18n'
import { configure } from '@/stores/mobile'
import { Switches } from './MobileSettings'
import { useTranslation } from '@/i18n/useTranslation'
import { getPriorityLabel } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useTaskStore } from '@/stores/useTaskStore'
import type {
  AppLanguage,
  DateFormat,
  DefaultDueDateOption,
  Priority,
  StartupView,
  TimeFormat,
  WeekStart,
} from '@/types'
import { ToggleSwitch } from './SettingsFields'

export function GeneralSettings({ section }: { section?: 'dates' | 'general' } = {}) {
  const { t, m, locale } = useTranslation()
  const cloud = useSettingsStore((s) => s.cloud)
  const updateCloud = useSettingsStore((s) => s.updateCloudSettings)
  const setOnboardingStep = useSettingsStore((s) => s.setOnboardingStep)
  const { secure, locked } = useDeviceAppearance()
  const calendars = Intl.supportedValuesOf?.('calendar') ?? []
  const names =
    typeof Intl.DisplayNames === 'function'
      ? new Intl.DisplayNames([locale], { type: 'calendar' })
      : null
  const projects = useTaskStore((s) => s.projects)

  return (
    <div className="space-y-6">
      {section !== 'general' && (
        <div className="prefs card-stack">
          {!section && secure && (
            <label className="pref-row">
              {m('deviceLock')}
              <ToggleSwitch
                label={m('deviceLock')}
                checked={!!locked}
                onChange={(enabled) =>
                  window.TmsgNative?.postMessage(JSON.stringify({ op: 'deviceLock', enabled }))
                }
              />
            </label>
          )}
          <h3>{m('dates')}</h3>
          <Switches items={[['weekNo', m('weekNo')]]} />
          {calendars.length > 0 && (
            <Choice
              label={m('secondary')}
              value={cloud.mobile.secondary ?? ''}
              onChange={(next) =>
                configure({
                  secondary: (next || undefined) as typeof cloud.mobile.secondary,
                })
              }
              options={[
                ['', t.common.none],
                ...[
                  'chinese',
                  'hebrew',
                  'islamic',
                  'islamic-civil',
                  'islamic-umalqura',
                  'indian',
                  'persian',
                  'buddhist',
                  'japanese',
                ]
                  .filter((id) => calendars.includes(id))
                  .map((id) => [id, names?.of(id) ?? id] as const),
              ]}
            />
          )}
          <label className="pref-row">
            {m('allDay')}
            <DateField
              type="time"
              value={cloud.mobile.allDay ?? ''}
              onChange={(e) => configure({ allDay: e.target.value || undefined })}
            />
            <button
              disabled={!cloud.mobile.allDay}
              onClick={() => configure({ allDay: undefined })}
            >
              {t.common.clear}
            </button>
          </label>
          <Choice
            label={m('zone')}
            value={cloud.mobile.zone ?? ''}
            onChange={(next) => configure({ zone: next || undefined })}
            options={[
              ['', Intl.DateTimeFormat().resolvedOptions().timeZone],
              ...['UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [])].map(
                (zone) => [zone, zone] as const
              ),
            ]}
          />
        </div>
      )}
      {section === 'general' && secure && (
        <div className="pref-row">
          {m('deviceLock')}
          <ToggleSwitch
            label={m('deviceLock')}
            checked={!!locked}
            onChange={(enabled) =>
              window.TmsgNative?.postMessage(JSON.stringify({ op: 'deviceLock', enabled }))
            }
          />
        </div>
      )}
      {section !== 'dates' && (
        <div className="space-y-2">
          <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t.settings.general.language}
          </label>
          <p className="text-xs text-muted-foreground">{t.settings.general.languageDesc}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const active = cloud.language === lang.code
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => updateCloud({ language: lang.code as AppLanguage })}
                  className={cn(
                    'flex items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors',
                    active
                      ? 'border-primary bg-primary/12 text-foreground'
                      : 'border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground'
                  )}
                >
                  <div>
                    <p className="text-xs font-semibold text-foreground">{lang.nativeName}</p>
                    <p className="text-[10px] text-muted-foreground uppercase">{lang.code}</p>
                  </div>
                  {active && <Check className="h-3.5 w-3.5 text-primary" />}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Date, Time, Week Start, Startup Screen */}
      <div className="grid gap-2 rounded-2xl bg-card/60 p-4">
        {section !== 'general' && (
          <>
            <div className="space-y-1.5">
              <Choice
                label={t.settings.general.timeFormat}
                value={cloud.timeFormat}
                onChange={(v) => updateCloud({ timeFormat: v as TimeFormat })}
                options={[
                  ['system', t.settings.appearance.themeSystem],
                  ['24h', t.settings.general.time24h],
                  ['12h', t.settings.general.time12h],
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <Choice
                label={t.settings.general.dateFormat}
                value={cloud.dateFormat}
                onChange={(v) => updateCloud({ dateFormat: v as DateFormat })}
                options={[
                  ['DD.MM.YYYY', 'DD.MM.YYYY (31.12.2026)'],
                  ['MM/DD/YYYY', 'MM/DD/YYYY (12/31/2026)'],
                  ['YYYY-MM-DD', 'YYYY-MM-DD (2026-12-31)'],
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <Choice
                label={t.settings.general.weekStart}
                value={cloud.weekStart}
                onChange={(v) => updateCloud({ weekStart: v as WeekStart })}
                options={[
                  'monday',
                  'tuesday',
                  'wednesday',
                  'thursday',
                  'friday',
                  'saturday',
                  'sunday',
                ].map((d, i) => [
                  d,
                  new Date(2026, 0, 5 + i).toLocaleDateString(locale, { weekday: 'long' }),
                ])}
              />
            </div>
          </>
        )}
        {section !== 'dates' && (
          <div className="space-y-1.5">
            <Choice
              label={t.settings.general.startupView}
              value={cloud.startupView}
              onChange={(v) => updateCloud({ startupView: v as StartupView })}
              options={[
                ['today', t.settings.general.startupToday],
                ['inbox', t.settings.general.startupInbox],
                ['calendar', t.settings.general.startupCalendar],
                ['kanban', t.settings.general.startupKanban],
                ['habits', t.settings.general.startupHabits],
              ]}
            />
          </div>
        )}
      </div>
      {section !== 'dates' && (
        <>
          {/* New Task Defaults */}
          <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t.settings.general.newTaskDefaultsTitle}
            </h3>

            <div className="grid gap-2">
              <div className="space-y-1.5">
                <Choice
                  label={t.settings.general.defaultProject}
                  value={cloud.defaultProjectId ?? '__inbox__'}
                  onChange={(v) => updateCloud({ defaultProjectId: v === '__inbox__' ? null : v })}
                  options={[
                    ['__inbox__', t.nav.inbox],
                    ...projects.map((p) => [p.id, p.name] as const),
                  ]}
                />
              </div>

              <div className="space-y-1.5">
                <Choice
                  label={t.settings.general.defaultPriority}
                  value={String(cloud.defaultPriority)}
                  onChange={(v) => updateCloud({ defaultPriority: Number(v) as Priority })}
                  options={([0, 1, 2, 3] as const).map((p) => [p, getPriorityLabel(p, t)])}
                />
              </div>

              <div className="space-y-1.5">
                <Choice
                  label={t.settings.general.defaultDueDate}
                  value={cloud.defaultDueDate}
                  onChange={(v) => updateCloud({ defaultDueDate: v as DefaultDueDateOption })}
                  options={[
                    ['none', t.settings.general.dueDateNone],
                    ['today', t.settings.general.dueDateToday],
                  ]}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-3">
              <div>
                <p className="text-xs font-medium text-foreground">
                  {t.settings.general.enableNlp}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {t.settings.general.enableNlpDesc}
                </p>
              </div>
              <ToggleSwitch
                checked={cloud.enableNlp}
                onChange={(v) => updateCloud({ enableNlp: v })}
              />
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-3">
              <div>
                <p className="text-xs font-medium text-foreground">
                  {t.settings.general.confirmBeforeDelete}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {t.settings.general.confirmBeforeDeleteDesc}
                </p>
              </div>
              <ToggleSwitch
                checked={cloud.confirmBeforeDelete}
                onChange={(v) => updateCloud({ confirmBeforeDelete: v })}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOnboardingStep('welcome')}
            className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-border bg-card/60 px-4 py-3 text-left text-sm font-medium transition-colors hover:bg-accent"
          >
            <RotateCcw className="size-4 shrink-0 text-primary" />
            {t.onboarding.replay}
            <ChevronRight className="ml-auto size-4 shrink-0 text-muted-foreground" />
          </button>
        </>
      )}
    </div>
  )
}
