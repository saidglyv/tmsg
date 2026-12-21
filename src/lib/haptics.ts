import { mobile } from '@/stores/mobile'
export function triggerHaptic(pattern: number | number[] = 12): void {
  if (!mobile().buzz) return
  if (typeof window !== 'undefined' && window.TmsgNative) {
    window.TmsgNative.postMessage(JSON.stringify({ op: 'vibrate', tick: pattern === 5 }))
    return
  }
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return
  }
  try {
    navigator.vibrate(pattern)
  } catch {
    // Ignore unsupported WebView / permission restrictions
  }
}
