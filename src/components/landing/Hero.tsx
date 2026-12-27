import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { IS_DEMO } from '@/api'
import type { Clock } from '@/api/types'
import { Arena } from '@/components/cinematics/Arena'
import { GymFilm } from '@/components/cinematics/GymFilm'
import { Logo, SoundToggle } from '@/components/shell/Shell'
import { Button, EASE, LinkButton } from '@/components/ui'
import { addDays, berlinDate, START_INSTANT, TOTAL_PUSHUPS } from '@/lib/challenge'
import { num } from '@/lib/format'
import { useApp } from '@/state/app'
import { Countdown } from './Countdown'
import { filmPlayed, useFilm } from './useFilm'

/** Zeitpunkt, an dem in Berlin der angegebene Tag beginnt (Sommer- wie Winterzeit). */
export function berlinMidnight(iso: string) {
  const utc = Date.parse(`${iso}T00:00:00Z`)
  const summer = utc - 2 * 3_600_000
  return berlinDate(new Date(summer)) === iso ? summer : utc - 3_600_000
}

export function MainAction({ className }: { className?: string }) {
  const { session, clock } = useApp()
  if (session) return <LinkButton to="/dashboard" className={className}>Zur Zentrale</LinkButton>
  if (clock?.phase === 'finished') return <LinkButton to="/login" className={className}>Anmelden und Jahr ansehen</LinkButton>
  return <LinkButton to="/registrieren" className={className}>{clock?.phase === 'active' ? 'Jetzt einsteigen' : 'Platz sichern'}</LinkButton>
}

const Lead = ({ children }: { children: ReactNode }) => <p className="mb-3 text-[15px] text-frost sm:text-base">{children}</p>

function Status({ clock }: { clock: Clock | null }) {
  const { serverNow, refresh, error } = useApp()
  const reload = () => void refresh()
  const phase = clock?.phase ?? 'before'
  if (phase === 'finished') return (
    <><p className="display text-[clamp(2rem,8vw,4rem)]">Das Jahr ist voll</p>
      <p className="mt-3 max-w-md text-frost">Am 31. Dezember 2027 war Schluss. Wer jeden Tag dabei war, hat {num(TOTAL_PUSHUPS)} Liegestütze gemacht.</p></>
  )
  if (phase === 'active' && clock) return (
    <><p className="mb-5 flex flex-wrap items-baseline gap-x-5 gap-y-1"><span className="display text-[clamp(2.6rem,11vw,5rem)]">Tag {clock.day_number}</span><span className="text-lg text-frost sm:text-2xl">heute {clock.target === 1 ? '1 Liegestütz' : `${num(clock.target)} Liegestütze`}</span></p>
      <Lead>Zeit für dein Video, bis Mitternacht in Berlin</Lead>
      <Countdown key={clock.today} target={berlinMidnight(addDays(clock.today, 1))} now={serverNow} until="bis Mitternacht" days={false} onDone={reload} className="[--digit:clamp(2.1rem,9vw,3.6rem)]" /></>
  )
  return (
    <><Lead>Start am 1. Januar 2027 um 0 Uhr</Lead>
      <Countdown target={START_INSTANT} now={serverNow} until="bis zum Start" onDone={reload} className="[--digit:clamp(2.7rem,12.4vw,5.6rem)]" />
      {error && !clock && <p className="mt-4 flex flex-wrap items-center gap-3 text-sm text-frost">Der Server antwortet gerade nicht. Der Countdown folgt so lange deiner Geräteuhr.<Button variant="ghost" className="min-h-11 px-4 py-2" onClick={reload}>Erneut laden</Button></p>}</>
  )
}

const SWEEP: CSSProperties = { maskImage: 'linear-gradient(100deg, transparent 42%, #000 50%, transparent 58%)', maskSize: '300% 100%', maskPosition: '100% 0', maskRepeat: 'no-repeat' }
const Lit = ({ children }: { children: string }) => <>{children}<span aria-hidden data-cue="sweep" className="absolute inset-0 text-lilac [text-shadow:0_0_40px_rgb(139_61_255/0.9)]" style={SWEEP}>{children}</span></>

export function Hero() {
  const { clock, session } = useApp()
  const ref = useRef<HTMLElement>(null)
  const still = useReducedMotion()
  const [first] = useState(() => !filmPlayed())
  useFilm(ref)
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const lift = useTransform(p, [0, 1], [0, 0.34])
  const film = useTransform(p, [0, 1], ['0%', still ? '0%' : '16%'])
  const text = useTransform(p, [0, 1], ['0%', still ? '0%' : '-22%'])
  return (
    <section ref={ref} aria-labelledby="titel" className="relative isolate flex flex-col overflow-hidden" style={{ minHeight: IS_DEMO ? 'calc(100svh - 74px)' : '100svh' }}>
      <motion.div aria-hidden className="absolute inset-0 -z-10" style={{ y: film }}>
        <GymFilm name="hero" portrait="hero-m" eager className="absolute inset-0" position="64% 50%" />
        <Arena className="absolute inset-0 size-full opacity-80" sway turn={0.12} tilt={0.13} rise={0.13} radius={0.47} center={[0.62, 0.85]} delay={0.8} intro={first} lift={lift} embers={60} />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(7_6_11/0.8),rgb(7_6_11/0.5)_44%,transparent_52%,transparent_60%,rgb(7_6_11/0.9)_88%,#07060b)] sm:bg-[linear-gradient(90deg,rgb(7_6_11/0.8),rgb(7_6_11/0.35)_42%,transparent_62%),linear-gradient(180deg,rgb(7_6_11/0.45),transparent_26%,transparent_74%,rgb(7_6_11/0.75)_94%,#07060b)]" />
      </motion.div>
      <div aria-hidden data-cue="dark" className="pointer-events-none absolute inset-0 -z-10 bg-void opacity-0" />
      <div aria-hidden data-cue="beam" className="pointer-events-none absolute inset-y-[-10%] left-0 -z-10 w-[34vw] min-w-56 bg-[linear-gradient(90deg,transparent,rgb(139_61_255/0.28)_40%,rgb(233_220_255/0.75)_50%,rgb(139_61_255/0.28)_60%,transparent)] opacity-0" />

      <header className="wrap relative z-10 flex h-18 shrink-0 items-center justify-between gap-3 pt-[env(safe-area-inset-top)]">
        <Logo />
        <div className="flex items-center gap-1"><SoundToggle /><LinkButton variant="ghost" to={session ? '/dashboard' : '/login'} className="min-h-11 bg-void/50 px-4 py-2">{session ? 'Zur Zentrale' : 'Anmelden'}</LinkButton></div>
      </header>
      <motion.div className="wrap flex flex-1 flex-col justify-between gap-8 pb-7 pt-3 sm:pb-11 sm:pt-5" style={{ y: text }}>
        <div>
          <h1 id="titel" className="display relative w-fit uppercase text-white [--t:min(44.5vw,27svh)] sm:[--t:min(27vw,34svh)]" style={{ fontSize: 'var(--t)', textShadow: '0 0 0.35em rgb(7 6 11 / 0.55)' }}>
            <span data-cue="title" className="relative -ml-[0.03em] block leading-[0.8]"><Lit>365</Lit></span>{' '}
            <span data-cue="title2" className="relative mt-[0.5em] block whitespace-nowrap text-[length:0.187em] leading-none tracking-[-0.01em]"><Lit>Push-up Challenge</Lit></span>
          </h1>
          <p data-cue="sub" className="mt-4 max-w-[20rem] text-balance text-[17px] font-medium text-ink sm:max-w-none sm:text-xl">365 Tage. Jeden Tag eine mehr. Keine Ausreden.</p>
        </div>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div data-cue="count">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={clock ? `${clock.phase}-${clock.day_number}` : 'before-0'} initial={{ opacity: 0, y: 24, filter: 'blur(10px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -18, filter: 'blur(10px)' }} transition={{ duration: 0.55, ease: EASE }}><Status clock={clock} /></motion.div>
            </AnimatePresence>
          </div>
          <div data-cue="cta" className="shrink-0"><MainAction className="w-full text-base sm:w-auto sm:px-10 lg:min-h-15 lg:text-lg" /></div>
        </div>
      </motion.div>
    </section>
  )
}
