import { LayerActive, layers, useBackLayer } from '@/lib/layers'
import { useRef, type ReactNode, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useIsPresent, useDragControls } from 'framer-motion'
import { ArrowLeft } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { triggerHaptic } from '@/lib/haptics'

type Props = {
  sheet?: boolean
  open: boolean
  close: () => void
  title?: ReactNode
  children: ReactNode
  action?: ReactNode
}

function Screen({ sheet, close, title, children, action }: Omit<Props, 'open'>) {
  const { t } = useTranslation()
  const drag = useDragControls()
  const ref = useRef<HTMLElement>(null)
  const active = useIsPresent()
  const start = useRef<number | null>(null)
  const parent = useRef<HTMLElement | null>(null)
  useBackLayer(active, close, ref, sheet)
  const finish = (e: PointerEvent, cancel = false) => {
    if (start.current === null) return
    const pop = !cancel && e.clientX - start.current > Math.min(90, window.innerWidth * 0.25)
    start.current = null
    const node = ref.current!
    node.style.transition = ''
    node.style.transform = ''
    if (parent.current) {
      parent.current.style.transition = ''
      parent.current.style.transform = ''
    }
    if (pop) {
      triggerHaptic()
      close()
    }
  }
  if (sheet)
    return (
      <motion.div
        inert={!active}
        className="phone-layer task-mask"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: 0.18, ease: [0.4, 0, 1, 1] } }}
        transition={{ duration: 0.2 }}
        onClick={(e) => {
          if (e.target === e.currentTarget) close()
        }}
      >
        <motion.section
          ref={ref}
          className="task-sheet"
          drag="y"
          dragListener={false}
          dragControls={drag}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 1 }}
          dragMomentum={false}
          onDragEnd={(_, info) => {
            if (info.offset.y > 72) {
              triggerHaptic()
              close()
            }
          }}
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%', transition: { duration: 0.18, ease: [0.4, 0, 1, 1] } }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="task-grip" onPointerDown={(e) => drag.start(e)} />
          <LayerActive.Provider value={active}>{children}</LayerActive.Provider>
        </motion.section>
      </motion.div>
    )
  return (
    <motion.div
      inert={!active}
      className="phone-layer"
      initial={{ transform: 'translate3d(100%,0,0)' }}
      animate={{ transform: 'translate3d(0%,0,0)' }}
      exit={{
        transform: 'translate3d(100%,0,0)',
        transition: { duration: 0.18, ease: [0.4, 0, 1, 1] },
      }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
    >
      <section
        ref={ref}
        className="phone-page"
        aria-label={typeof title === 'string' ? title : undefined}
      >
        {title && (
          <header className="phone-head">
            <button aria-label={t.common.back} onClick={close}>
              <ArrowLeft />
            </button>
            <h1>{title}</h1>
            {action}
          </header>
        )}
        <LayerActive.Provider value={active}>{children}</LayerActive.Provider>
        <div
          className="back-edge"
          onPointerDown={(e) => {
            if (!e.isPrimary || layers.pages().at(-1)?.page !== ref.current) return
            parent.current = layers.pages().at(-2)?.page ?? document.querySelector('.safe-area-app')
            start.current = e.clientX
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (start.current === null) return
            const dx = Math.max(0, e.clientX - start.current)
            ref.current!.style.transition = 'none'
            ref.current!.style.transform = 'translate3d(' + dx + 'px,0,0)'
            if (parent.current) {
              parent.current.style.transition = 'none'
              parent.current.style.transform = 'translate3d(calc(-25% + ' + dx / 4 + 'px),0,0)'
            }
          }}
          onPointerUp={(e) => finish(e)}
          onPointerCancel={(e) => finish(e, true)}
        />
      </section>
    </motion.div>
  )
}

export function PhonePage({ open, ...props }: Props) {
  return createPortal(
    <AnimatePresence>{open && <Screen {...props} />}</AnimatePresence>,
    document.body
  )
}
