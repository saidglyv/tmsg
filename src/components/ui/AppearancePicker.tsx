import { useState, type CSSProperties, type ReactNode } from 'react'
import { Check, type LucideIcon } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { PROJECT_COLORS } from '@/lib/constants'
import { getContrastForeground } from '@/lib/theme-engine'

export function Preview({
  icon: Icon,
  color,
  title,
  subtitle,
  children,
}: {
  icon: LucideIcon
  color: string
  title: string
  subtitle?: string
  children?: ReactNode
}) {
  return (
    <div className="editor-preview" style={{ '--tint': color } as CSSProperties}>
      <span>
        <Icon key={Icon.displayName} size={25} />
      </span>
      <div className="min-w-0 flex-1">
        <strong className="block truncate">{title}</strong>
        {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

export function AppearancePicker<K extends string>({
  icon,
  icons,
  items,
  color,
  chooseIcon,
  chooseColor,
  custom,
}: {
  icon: K
  icons: Record<K, LucideIcon>
  items: ReadonlyArray<{ name: K; label: string }>
  color: string
  chooseIcon: (name: K) => void
  chooseColor: (color: string) => void
  custom?: boolean
}) {
  const { t } = useTranslation()
  const [hex, draft] = useState<string | null>(null)
  return (
    <div className="setting-group appearance-picker">
      <div className="flex justify-between items-center">
        <span>{t.projects.colorLabel}</span>
        {custom && (
          <input
            className="field w-26 text-center"
            aria-label={t.settings.appearance.customHex}
            value={hex ?? color}
            spellCheck={false}
            maxLength={7}
            onBlur={() => draft(null)}
            onChange={(e) => {
              const text = e.target.value
              draft(text)
              if (/^#?[0-9a-f]{6}$/i.test(text))
                chooseColor('#' + text.replace('#', '').toLowerCase())
            }}
          />
        )}
      </div>
      <div className="swatches">
        {PROJECT_COLORS.map((swatch) => (
          <button
            type="button"
            key={swatch}
            aria-label={swatch}
            aria-pressed={swatch.toLowerCase() === color.toLowerCase()}
            onClick={() => chooseColor(swatch)}
          >
            <span style={{ background: swatch, color: getContrastForeground(swatch) }}>
              {swatch.toLowerCase() === color.toLowerCase() && <Check size={16} strokeWidth={3} />}
            </span>
          </button>
        ))}
      </div>
      <span>{t.projects.iconLabel}</span>
      <div className="icon-palette" style={{ '--tint': color } as CSSProperties}>
        {items.map(({ name, label }) => {
          const Symbol: LucideIcon = icons[name]
          return (
            <button
              type="button"
              key={name}
              aria-label={label}
              title={label}
              aria-pressed={name === icon}
              onClick={() => chooseIcon(name)}
            >
              <Symbol size={19} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
