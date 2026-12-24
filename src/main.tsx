
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.tsx'

try {
  document.documentElement.dataset.iaTextSize =
    localStorage.getItem('intelaura-large-text') === 'true' ? 'large' : 'normal'

  document.documentElement.dataset.iaReduceMotion =
    String(localStorage.getItem('intelaura-reduce-motion') === 'true')

  document.documentElement.dataset.iaTheme =
    localStorage.getItem('intelaura-theme') === 'light' ? 'light' : 'dark'
} catch {
  // Preferences stay optional when browser storage is unavailable.
}

// Register Jeev IntelAura PWA service worker
registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
