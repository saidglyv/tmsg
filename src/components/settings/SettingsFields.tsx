import { Input } from '@/components/ui/input'
export { ToggleSwitch } from '@/components/ui/fields'

export function NumberSettingField({
  label,
  value,
  max,
  onChange,
}: {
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
