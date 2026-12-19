import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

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
      id={id}
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
        checked ? 'bg-primary' : 'bg-muted-foreground/30'
      )}
    >
      <span
        className={cn(
          'pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform',
          checked ? 'translate-x-4' : 'translate-x-0.5'
        )}
      />
    </button>
  )
}

export function NumberSettingField({ label, value, max, onChange }: {
  label: string
  value: number
  max: number
  onChange: (value: number) => void
}) {
  return (
    <label className="flex flex-col justify-between gap-1.5">
      <span className="text-xs leading-snug text-muted-foreground">{label}</span>
      <Input
        type="number"
        min={1}
        max={max}
        value={value}
        onChange={(event) => {
          const n = event.currentTarget.valueAsNumber
          if (Number.isFinite(n) && n >= 1) onChange(Math.min(max, Math.round(n)))
        }}
        className="h-9 text-xs tabular-nums"
      />
    </label>
  )
}
