import { memo, useState, type ComponentProps, type ReactNode } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import * as DropdownPrimitive from '@radix-ui/react-dropdown-menu'
import * as SelectPrimitive from '@radix-ui/react-select'
import { LayerActive, useBackLayer } from '@/lib/layers'

type Visibility = { open?: boolean; defaultOpen?: boolean; onOpenChange?: (value: boolean) => void }
function useVisibility(props: Visibility) {
  const [local, setLocal] = useState(props.defaultOpen ?? false)
  const open = props.open ?? local
  const onOpenChange = (next: boolean) => {
    if (props.open === undefined) setLocal(next)
    props.onOpenChange?.(next)
  }
  useBackLayer(open, () => onOpenChange(false))
  return { open, onOpenChange }
}

// Keep the last body during Radix Presence's exit, even if the caller clears its draft.
// Primitive context still changes to closed, so focus and scroll locks are released.
const Body = memo(
  function Body({ children }: { open: boolean; children: ReactNode }) {
    return <>{children}</>
  },
  (_, next) => !next.open
)

export function DialogRoot(props: ComponentProps<typeof DialogPrimitive.Root>) {
  const visibility = useVisibility(props)
  return (
    <DialogPrimitive.Root {...props} {...visibility}>
      <LayerActive.Provider value={visibility.open}>
        <Body open={visibility.open || props.open === undefined}>{props.children}</Body>
      </LayerActive.Provider>
    </DialogPrimitive.Root>
  )
}
export function MenuRoot(props: ComponentProps<typeof DropdownPrimitive.Root>) {
  return <DropdownPrimitive.Root {...props} {...useVisibility(props)} />
}
export function SelectRoot(props: ComponentProps<typeof SelectPrimitive.Root>) {
  return <SelectPrimitive.Root {...props} {...useVisibility(props)} />
}
