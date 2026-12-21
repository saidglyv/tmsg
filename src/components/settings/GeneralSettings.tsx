import { DateField } from '@/components/ui/DateField'
import { useDeviceAppearance } from '@/lib/android'
import { Check, ChevronRight, RotateCcw } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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
            <label className="pref-row">
              {m('secondary')}
              <select
                value={cloud.mobile.secondary ?? ''}
                onChange={(e) =>
                  configure({
                    secondary: (e.target.value || undefined) as typeof cloud.mobile.secondary,
                  })
                }
              >
                <option value="">{t.common.none}</option>
                {[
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
                  .map((id) => (
                    <option key={id} value={id}>
                      {names?.of(id) ?? id}
                    </option>
                  ))}
              </select>
            </label>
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
          <label className="pref-row">
            {m('zone')}
            <select
              value={cloud.mobile.zone ?? ''}
              onChange={(e) => configure({ zone: e.target.value || undefined })}
            >
              <option value="">{Intl.DateTimeFormat().resolvedOptions().timeZone}</option>
              {['UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [])].map((zone) => (
                <option key={zone}>{zone}</option>
              ))}
            </select>
          </label>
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
      <div className="grid gap-4 rounded-2xl border border-border bg-card/60 p-4 sm:grid-cols-2">
        {section !== 'general' && (
          <>
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-foreground">
                {t.settings.general.timeFormat}
              </span>
              <Select
                value={cloud.timeFormat}
                onValueChange={(v) => updateCloud({ timeFormat: v as TimeFormat })}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="system">{t.settings.appearance.themeSystem}</SelectItem>
                  <SelectItem value="24h">{t.settings.general.time24h}</SelectItem>
                  <SelectItem value="12h">{t.settings.general.time12h}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-foreground">
                {t.settings.general.dateFormat}
              </span>
              <Select
                value={cloud.dateFormat}
                onValueChange={(v) => updateCloud({ dateFormat: v as DateFormat })}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="DD.MM.YYYY">DD.MM.YYYY (31.12.2026)</SelectItem>
                  <SelectItem value="MM/DD/YYYY">MM/DD/YYYY (12/31/2026)</SelectItem>
                  <SelectItem value="YYYY-MM-DD">YYYY-MM-DD (2026-12-31)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-foreground">
                {t.settings.general.weekStart}
              </span>
              <Select
                value={cloud.weekStart}
                onValueChange={(v) => updateCloud({ weekStart: v as WeekStart })}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[
                    'monday',
                    'tuesday',
                    'wednesday',
                    'thursday',
                    'friday',
                    'saturday',
                    'sunday',
                  ].map((d, i) => (
                    <SelectItem key={d} value={d}>
                      {new Date(2026, 0, 5 + i).toLocaleDateString(locale, { weekday: 'long' })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </>
        )}
        {section !== 'dates' && (
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-foreground">
              {t.settings.general.startupView}
            </span>
            <Select
              value={cloud.startupView}
              onValueChange={(v) => updateCloud({ startupView: v as StartupView })}
            >
              <SelectTrigger className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="today">{t.settings.general.startupToday}</SelectItem>
                <SelectItem value="inbox">{t.settings.general.startupInbox}</SelectItem>
                <SelectItem value="calendar">{t.settings.general.startupCalendar}</SelectItem>
                <SelectItem value="kanban">{t.settings.general.startupKanban}</SelectItem>
                <SelectItem value="habits">{t.settings.general.startupHabits}</SelectItem>
              </SelectContent>
            </Select>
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

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-foreground">
                  {t.settings.general.defaultProject}
                </span>
                <Select
                  value={cloud.defaultProjectId ?? '__inbox__'}
                  onValueChange={(v) =>
                    updateCloud({ defaultProjectId: v === '__inbox__' ? null : v })
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__inbox__">{t.nav.inbox}</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-foreground">
                  {t.settings.general.defaultPriority}
                </span>
                <Select
                  value={String(cloud.defaultPriority)}
                  onValueChange={(v) => updateCloud({ defaultPriority: Number(v) as Priority })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {([0, 1, 2, 3] as const).map((p) => (
                      <SelectItem key={p} value={String(p)}>
                        {getPriorityLabel(p, t)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-foreground">
                  {t.settings.general.defaultDueDate}
                </span>
                <Select
                  value={cloud.defaultDueDate}
                  onValueChange={(v) => updateCloud({ defaultDueDate: v as DefaultDueDateOption })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t.settings.general.dueDateNone}</SelectItem>
                    <SelectItem value="today">{t.settings.general.dueDateToday}</SelectItem>
                  </SelectContent>
                </Select>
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
