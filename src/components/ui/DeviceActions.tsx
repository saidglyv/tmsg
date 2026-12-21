import { useEffect, useId, useRef } from 'react'
import { Mic, Share2 } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { useDeviceAppearance } from '@/lib/android'

export function ShareText({ text }: { text: string }) {
  const { m } = useTranslation()
  if (!window.TmsgNative && typeof navigator.share !== 'function') return null
  return (
    <button
      type="button"
      className="pill"
      aria-label={m('share')}
      onClick={() => {
        if (window.TmsgNative) window.TmsgNative.postMessage(JSON.stringify({ op: 'share', text }))
        else void navigator.share({ text }).catch(() => {})
      }}
    >
      <Share2 size={16} />
    </button>
  )
}

// Recognition runs in the system speech app. Never commit a task automatically.
export function Dictate({
  onText,
  compact = false,
}: {
  onText: (text: string) => void
  compact?: boolean
}) {
  const { m } = useTranslation()
  const id = useId()
  const available = useDeviceAppearance((s) => s.speech)
  const timer = useRef(0),
    held = useRef(false)
  function launch() {
    window.TmsgNative?.postMessage(JSON.stringify({ op: 'voice', id }))
  }
  useEffect(() => {
    if (!available) return
    const receive = (event: Event) => {
      const data = (event as CustomEvent).detail
      if (data.id === id && data.text) onText(data.text)
    }
    window.addEventListener('tmsg-voice', receive)
    return () => {
      clearTimeout(timer.current)
      window.removeEventListener('tmsg-voice', receive)
    }
  }, [available, id, onText])
  if (!available) return null
  return (
    <button
      type="button"
      aria-label={m('voice')}
      className={
        compact
          ? 'grid size-8 shrink-0 place-items-center rounded-lg bg-muted'
          : 'grid size-11 place-items-center rounded-full bg-muted'
      }
      onPointerDown={() => {
        held.current = false
        timer.current = window.setTimeout(() => {
          held.current = true
          launch()
        }, 450)
      }}
      onPointerUp={() => clearTimeout(timer.current)}
      onPointerCancel={() => clearTimeout(timer.current)}
      onPointerLeave={() => clearTimeout(timer.current)}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (!held.current || e.detail === 0) launch()
        held.current = false
      }}
    >
      <Mic size={17} />
    </button>
  )
}
