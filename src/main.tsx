import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, MemoryRouter } from 'react-router-dom'
import { IS_CONFIGURED, IS_DEMO, loadApi } from '@/api'
import App from '@/App'
import { AppProvider } from '@/state/app'
import '@/styles/index.css'

const root = createRoot(document.getElementById('root')!)
if (!IS_CONFIGURED) {
  root.render(<main className="wrap grid min-h-dvh place-items-center"><p className="max-w-md text-mute">Die Verbindung zur Datenbank ist noch nicht eingerichtet. Bitte VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY setzen (siehe README).</p></main>)
} else {
  // Die Demo kann in fremde Seiten eingebettet sein und darf deren Adresse nicht verändern.
  const Router = IS_DEMO ? MemoryRouter : BrowserRouter
  loadApi().then(
    (api) => root.render(<StrictMode><Router><AppProvider api={api}><App /></AppProvider></Router></StrictMode>),
    () => root.render(<main className="wrap grid min-h-dvh place-items-center"><p role="alert">Die App konnte nicht geladen werden. Bitte lade die Seite neu.</p></main>),
  )
}
