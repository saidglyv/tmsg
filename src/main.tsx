import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { applyAppearanceToDocument } from '@/lib/theme-engine'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { TooltipProvider } from '@/components/ui/tooltip'
import { App } from '@/App'
import '@/index.css'
import '@/mobile.css'
import '@/phone.css'
import '@/controls.css'

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Root element #root not found')
}

const { cloud } = useSettingsStore.getState()
applyAppearanceToDocument(cloud)
const family = document.documentElement.dataset.font
if (family !== 'system' && document.fonts) {
  void document.fonts.load('400 16px "tmsg-' + family + '"', 'Ab Яя Əə').catch(() => undefined)
}

createRoot(rootElement).render(
  <StrictMode>
    <TooltipProvider delayDuration={300}>
      <App />
    </TooltipProvider>
  </StrictMode>
)
