import { useId, useState, type ReactNode } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { ResponsiveModal } from './responsive-modal'

type Option = readonly [value: string | number, label: string | number]

export function Choice({
  label,
  value,
  options,
  onChange,
  compact,
  className = '',
}: {
  label: string
  value: string | number
  options: readonly Option[]
  onChange: (value: string) => void
  compact?: boolean
  className?: string
}) {
  const { t } = useTranslation()
  const [open, show] = useState(false)
  const [query, search] = useState('')
  const selected = options.find(([id]) => String(id) === String(value))
  const filter = query.trim().toLocaleLowerCase()
  const visible = filter
    ? options.filter(([, name]) => String(name).toLocaleLowerCase().includes(filter))
    : options
  return (
    <>
      <button
        type="button"
        className={`choice ${compact ? 'choice-inline' : 'pref-row'} ${className}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          search('')
          show(true)
        }}
      >
        <span className={compact ? 'sr-only' : ''}>{label}</span>
        <span className="choice-value">{selected?.[1] ?? value}</span>
        <ChevronRight size={16} />
      </button>
      <ResponsiveModal open={open} onOpenChange={show} title={label}>
        {open && options.length > 12 && (
          <input
            type="search"
            aria-label={t.common.search}
            placeholder={t.common.search}
            className="field w-full mb-2"
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.preventDefault()
            }}
          />
        )}
        <div className="choice-items">
          {open &&
            visible.map(([id, name]) => {
              const active = String(id) === String(value)
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    show(false)
                    onChange(String(id))
                  }}
                >
                  {name}
                  {active && <Check size={18} />}
                </button>
              )
            })}
          {!visible.length && <p className="p-3 text-muted-foreground">{t.common.none}</p>}
        </div>
      </ResponsiveModal>
    </>
  )
}

export function Disclosure({
  title,
  defaultOpen = false,
  onToggle,
  children,
  className,
}: {
  title: ReactNode
  children: ReactNode
  defaultOpen?: boolean
  onToggle?: () => void
  className?: string
}) {
  const [open, show] = useState(defaultOpen)
  const id = useId()
  return (
    <div className={className}>
      <button
        type="button"
        className="disclosure"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          show(!open)
          onToggle?.()
        }}
      >
        <span>{title}</span>
        <ChevronRight size={17} />
      </button>
      <div hidden={!open} id={id}>
        {children}
      </div>
    </div>
  )
}

export function ToggleSwitch({
  label,
  checked,
  onChange,
  disabled,
  id,
}: {
  label?: string
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
  id?: string
}) {
  return (
    <button
      type="button"
      className="toggle"
      id={id}
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  )
}
