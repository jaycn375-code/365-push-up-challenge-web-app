import { motion } from 'framer-motion'
import { CalendarDays, Coins, Gauge, LogOut, Shield, Upload, UserRound, Users, Volume2, VolumeX, type LucideIcon } from 'lucide-react'
import { useSyncExternalStore, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { EASE, cx } from '@/components/ui'
import { sound } from '@/lib/sound'
import { useApp } from '@/state/app'

export function Logo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="flex min-h-11 items-center gap-3" aria-label="365 Push-up Challenge">
      <span className="flex h-7 items-end gap-[3px]" aria-hidden>{[35, 50, 66, 82, 100].map((h, i) => <i key={h} className={cx('w-[4px] rounded-[1.5px]', i === 4 ? 'bg-white' : 'bg-violet')} style={{ height: `${h}%` }} />)}</span>
      <span className="display text-xl">365</span>
    </Link>
  )
}
export function SoundToggle() {
  const on = useSyncExternalStore(sound.subscribe, () => sound.on)
  return <button type="button" onClick={() => sound.toggle()} aria-pressed={on} aria-label="Soundeffekte" title={on ? 'Sound ausschalten' : 'Sound einschalten'} className="grid size-11 place-items-center rounded-xl text-mute transition-colors hover:bg-white/8 hover:text-ink">{on ? <Volume2 className="size-5 text-lilac" aria-hidden /> : <VolumeX className="size-5" aria-hidden />}</button>
}

const NAV: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/dashboard', label: 'Zentrale', icon: Gauge },
  { to: '/kalender', label: 'Kalender', icon: CalendarDays },
  { to: '/einreichen', label: 'Einreichen', icon: Upload },
  { to: '/strafkasse', label: 'Kasse', icon: Coins },
  { to: '/team', label: 'Team', icon: Users },
]

/** Rahmen der angemeldeten App: Kopfzeile, am Handy Navigation unten. */
export function Shell({ children }: { children: ReactNode }) {
  const { profile, api } = useApp()
  const iconLink = ({ isActive }: { isActive: boolean }) => cx('grid size-11 place-items-center rounded-xl transition-colors hover:bg-white/8', isActive ? 'text-lilac' : 'text-mute hover:text-ink')
  return (
    <div className="relative min-h-dvh pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-16">
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-[radial-gradient(70rem_36rem_at_80%_-12%,rgb(110_44_220/0.26),transparent_70%),radial-gradient(50rem_30rem_at_-8%_100%,rgb(90_36_180/0.16),transparent_70%)]" />
      <header className="sticky top-0 z-30 border-b border-white/6 bg-void/85 pt-[env(safe-area-inset-top)]">
        <div className="wrap flex h-16 items-center justify-between gap-4">
          <Logo to="/dashboard" />
          <nav aria-label="Hauptnavigation" className="hidden gap-1 lg:flex">
            {NAV.map(({ to, label }) => (
              <NavLink key={to} to={to} className={({ isActive }) => cx('relative flex min-h-11 items-center px-4 text-[15px] font-medium transition-colors', isActive ? 'text-ink' : 'text-mute hover:text-ink')}>
                {({ isActive }) => <>{label}{isActive && <motion.span layoutId="nav-top" className="absolute inset-x-4 -bottom-[11px] h-[3px] rounded-full bg-violet shadow-[0_0_18px_3px_rgb(139_61_255/0.75)]" transition={{ duration: 0.5, ease: EASE }} />}</>}
              </NavLink>))}
          </nav>
          <div className="flex items-center">
            <SoundToggle />
            {profile?.role === 'admin' && <NavLink to="/admin" aria-label="Verwaltung" title="Verwaltung" className={iconLink}><Shield className="size-5" aria-hidden /></NavLink>}
            <NavLink to="/profil" aria-label="Profil" title="Profil" className={iconLink}><UserRound className="size-5" aria-hidden /></NavLink>
            <button type="button" onClick={() => void api.signOut()} aria-label="Abmelden" title="Abmelden" className="hidden size-11 place-items-center rounded-xl text-mute transition-colors hover:bg-white/8 hover:text-ink sm:grid"><LogOut className="size-5" aria-hidden /></button>
          </div>
        </div>
      </header>
      <main id="inhalt" className="wrap relative pt-7 sm:pt-11">{children}</main>
      <nav aria-label="Hauptnavigation" className="glass-blur fixed inset-x-0 bottom-0 z-40 border-t border-white/8 bg-coal/88 pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => cx('relative flex h-[70px] flex-col items-center justify-center gap-1 text-[12px] font-medium transition-colors', isActive ? 'text-ink' : 'text-mute')}>
              {({ isActive }) => <>
                {isActive && <motion.span layoutId="nav-bottom" className="absolute top-0 h-[3px] w-10 rounded-full bg-violet shadow-[0_0_18px_4px_rgb(139_61_255/0.8)]" transition={{ duration: 0.5, ease: EASE }} />}
                {to === '/einreichen' ? <span className="grid size-9 place-items-center rounded-xl bg-violet text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.4)]"><Icon className="size-5" aria-hidden /></span> : <Icon className={cx('size-[22px]', isActive && 'text-lilac')} aria-hidden />}
                {label}
              </>}
            </NavLink>))}
        </div>
      </nav>
    </div>
  )
}
