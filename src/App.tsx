import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { Component, lazy, Suspense, useEffect, useRef, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { IS_DEMO } from '@/api'
import { CelebrationProvider } from '@/components/cinematics/Celebration'
import { Shell } from '@/components/shell/Shell'
import { Button, EASE, Loader, Notice, Panel, ToastProvider } from '@/components/ui'
import { useApp } from '@/state/app'
import Landing from '@/pages/Landing'

const DemoBar = import.meta.env.VITE_DEMO === 'true' ? lazy(() => import('@/components/shell/DemoBar')) : null
const Dashboard = lazy(() => import('@/pages/Dashboard'))
const Calendar = lazy(() => import('@/pages/Calendar'))
const Submit = lazy(() => import('@/pages/Submit'))
const Penalties = lazy(() => import('@/pages/Penalties'))
const Team = lazy(() => import('@/pages/Team'))
const ProfilePage = lazy(() => import('@/pages/Profile'))
const Admin = lazy(() => import('@/pages/Admin'))
const Login = lazy(() => import('@/pages/Login'))
const Register = lazy(() => import('@/pages/Register'))
const ForgotPassword = lazy(() => import('@/pages/ForgotPassword'))
const NewPassword = lazy(() => import('@/pages/NewPassword'))
const NotFound = lazy(() => import('@/pages/NotFound'))

/** Fängt Ladefehler einer Seite ab, etwa wenn nach einer neuen Version alte Dateien fehlen. Ohne das bliebe der Bildschirm leer. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed ? <div className="wrap max-w-2xl py-16"><Notice tone="error" action={<Button variant="ghost" onClick={() => location.reload()}>Neu laden</Button>}>Diese Seite konnte nicht geladen werden. Vielleicht gibt es eine neue Version.</Notice></div> : this.props.children
  }
}

/** Überblendung zwischen Seiten: kurz, damit sie nie im Weg steht. */
function Page({ children }: { children: ReactNode }) {
  return <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease: EASE }}><Guard><Suspense fallback={<Loader />}>{children}</Suspense></Guard></motion.div>
}

/** Zugang nur zur Bequemlichkeit im Browser geprüft; verbindlich ist die Prüfung in der Datenbank. */
function Member({ children, admin }: { children: ReactNode; admin?: boolean }) {
  const { session, profile, loading, error, refresh, api } = useApp()
  const loc = useLocation()
  if (!session && !loading) return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  if (error && !profile) return <Shell><Notice tone="error" action={<><Button variant="ghost" onClick={() => void refresh()}>Erneut laden</Button><Button variant="quiet" onClick={() => void api.signOut()}>Abmelden</Button></>}>{error}</Notice></Shell>
  if (!session || !profile) return <Loader />
  if (!profile.approved) return (
    <Shell>
      <Panel className="mx-auto mt-6 max-w-xl sm:p-10">
        <h1 className="display text-4xl">Fast drin, {profile.display_name}</h1>
        <p className="mt-4 text-mute">Dein Konto ist angelegt. Ein Admin muss dich noch freischalten, danach siehst du hier deine Zentrale.</p>
        <div className="mt-7 flex flex-wrap gap-3"><Button onClick={() => void refresh()}>Status prüfen</Button><Button variant="ghost" onClick={() => void api.signOut()}>Abmelden</Button></div>
      </Panel>
    </Shell>
  )
  if (admin && profile.role !== 'admin') return <Navigate to="/dashboard" replace />
  return <Shell>{children}</Shell>
}

export default function App() {
  const loc = useLocation()
  const { profile, refresh } = useApp()
  // Beim Seitenwechsel den Serverstand nachladen, sonst zeigt ein lange offener Tab veraltete Prüfergebnisse.
  const shown = useRef(loc.pathname)
  useEffect(() => { if (shown.current !== loc.pathname) { shown.current = loc.pathname; if (profile) void refresh() } }, [loc.pathname, profile, refresh])
  useEffect(() => { if (!loc.hash) window.scrollTo(0, 0) }, [loc.pathname, loc.hash])
  const member = (el: ReactNode, admin?: boolean) => <Member admin={admin}><Page>{el}</Page></Member>
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider><CelebrationProvider>
        <a href="#inhalt" className="fixed left-4 top-2 z-70 -translate-y-20 rounded-lg bg-white px-4 py-2 font-semibold text-black focus:translate-y-0">Zum Inhalt</a>
        {IS_DEMO && DemoBar && <Suspense fallback={null}><DemoBar /></Suspense>}
        <AnimatePresence mode="wait" initial={false}>
          <Routes location={loc} key={loc.pathname}>
            <Route path="/" element={<Page><Landing /></Page>} />
            <Route path="/login" element={<Page><Login /></Page>} />
            <Route path="/registrieren" element={<Page><Register /></Page>} />
            <Route path="/passwort-vergessen" element={<Page><ForgotPassword /></Page>} />
            <Route path="/passwort" element={<Page><NewPassword /></Page>} />
            <Route path="/dashboard" element={member(<Dashboard />)} />
            <Route path="/kalender" element={member(<Calendar />)} />
            <Route path="/einreichen" element={member(<Submit />)} />
            <Route path="/strafkasse" element={member(<Penalties />)} />
            <Route path="/team" element={member(<Team />)} />
            <Route path="/profil" element={member(<ProfilePage />)} />
            <Route path="/admin" element={member(<Admin />, true)} />
            <Route path="*" element={<Page><NotFound /></Page>} />
          </Routes>
        </AnimatePresence>
      </CelebrationProvider></ToastProvider>
    </MotionConfig>
  )
}
