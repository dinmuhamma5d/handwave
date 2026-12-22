import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { settingsStore } from './state/settings'
import { trackingStore } from './state/trackingStore'
import './styles/global.css'
import './styles/glass.css'
import './styles/animations.css'
import './styles/media.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Inspection hook for automated tests and debugging (?debug in production).
if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) {
  ;(window as unknown as Record<string, unknown>).__handwave = { trackingStore, settingsStore }
}
