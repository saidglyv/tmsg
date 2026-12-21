import { useBackLayer } from '@/lib/layers'
import { memo, useRef, type PointerEvent } from 'react'
import { useUiStore } from '@/stores/useUiStore'
import { triggerHaptic } from '@/lib/haptics'
import { Sidebar } from './Sidebar'

// The sidebar subscribes to its own data. Opening the drawer only moves its shell.
const DrawerContents = memo(function DrawerContents() {
  const set = useUiStore((s) => s.setSidebarOpen)
  return <Sidebar onNavigate={() => set(false)} />
})

export function PhoneDrawer() {
  const open = useUiStore((s) => s.isSidebarOpen)
  const set = useUiStore((s) => s.setSidebarOpen)
  useBackLayer(open, () => set(false))
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef({ x: 0, y: 0, width: 0, distance: 0, commit: false })
  const down = (e: PointerEvent) => {
    if (!e.isPrimary || !e.currentTarget.contains(e.target as Node)) return
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      width: ref.current!.offsetWidth,
      distance: 0,
      commit: false,
    }
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d.width || !e.isPrimary) return
    if (
      !e.currentTarget.hasPointerCapture(e.pointerId) &&
      Math.abs(e.clientY - d.y) > Math.max(6, Math.abs(e.clientX - d.x))
    ) {
      d.width = 0
      return
    }
    const delta = Math.min(0, Math.max(-d.width, e.clientX - d.x - (open ? 0 : d.width)))
    d.distance = open ? -delta : d.width + delta
    if (d.distance < 5 && !e.currentTarget.hasPointerCapture(e.pointerId)) return
    e.currentTarget.setPointerCapture(e.pointerId)
    ref.current!.style.transition = 'none'
    ref.current!.style.transform = 'translate3d(' + delta + 'px,0,0)'
    const commit = d.distance > 70
    if (commit && !d.commit) triggerHaptic()
    d.commit = commit
  }
  const finish = (cancel = false) => {
    const node = ref.current!
    node.style.transition = ''
    node.style.transform = ''
    if (!cancel && drag.current.width && drag.current.commit) set(!open)
    drag.current.width = 0
  }
  const events = {
    onPointerDown: down,
    onPointerMove: move,
    onPointerUp: () => finish(),
    onPointerCancel: () => finish(true),
  }
  return (
    <>
      {!open && <div className="drawer-edge" {...events} />}
      <div className="drawer-mask" data-open={open} onClick={() => set(false)} />
      <div ref={ref} className="drawer-body" data-open={open} inert={!open} {...events}>
        <DrawerContents />
      </div>
    </>
  )
}
