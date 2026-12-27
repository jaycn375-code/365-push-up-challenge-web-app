import { Component, lazy, Suspense, type ReactNode } from 'react'
import { Hero } from '@/components/landing/Hero'

const Below = lazy(() => import('@/components/landing/Below'))
/** Scheitert das Nachladen, bleibt der Hero mit Countdown und Anmeldung benutzbar. */
class Safe extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <p role="alert" className="wrap py-20 text-mute">Der Rest der Seite konnte nicht geladen werden. Bitte lade die Seite neu.</p> : this.props.children }
}
export default function Landing() {
  return <main id="inhalt" tabIndex={-1} className="outline-none"><Hero /><Safe><Suspense fallback={<div className="min-h-svh" />}><Below /></Suspense></Safe></main>
}
