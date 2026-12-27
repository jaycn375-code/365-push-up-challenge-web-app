import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from 'framer-motion'
import { Dumbbell, ShieldCheck, Upload, Video, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { PublicStats } from '@/api/types'
import { Arena } from '@/components/cinematics/Arena'
import { GymFilm } from '@/components/cinematics/GymFilm'
import { Logo } from '@/components/shell/Shell'
import { CountUp, EASE, Reveal, cx } from '@/components/ui'
import { pushupsThrough, TOTAL_DAYS, TOTAL_PUSHUPS } from '@/lib/challenge'
import { euro, num } from '@/lib/format'
import { useApp } from '@/state/app'
import { MainAction } from './Hero'
import { Ramp } from './Ramp'

const H2 = 'display text-[clamp(2.2rem,7vw,4.6rem)]'

/* ---------- Tagesablauf: eine Treppe vor dem Film ---------- */
const STEPS: { icon: LucideIcon; title: string; text: string; h: string; bar: string }[] = [
  { icon: Dumbbell, title: 'Liegestütze machen', text: 'An Tag 120 sind das 120. An Tag 121 eine mehr.', h: 'lg:h-56', bar: '28%' },
  { icon: Video, title: 'Dabei filmen', text: 'Handy hinstellen, Aufnahme starten, loslegen.', h: 'lg:h-72', bar: '52%' },
  { icon: Upload, title: 'Video hochladen', text: 'Direkt vom Handy, am selben Tag bis Mitternacht.', h: 'lg:h-88', bar: '76%' },
  { icon: ShieldCheck, title: 'Admin prüft', text: 'Ein Mensch sieht sich dein Video an. Passt alles, zählt der Tag.', h: 'lg:h-104', bar: '100%' },
]
function DailyFlow() {
  return (
    <section aria-labelledby="ablauf" className="relative isolate overflow-hidden lg:flex lg:min-h-[min(100svh,980px)] lg:flex-col">
      <GymFilm name="plank" className="absolute inset-x-0 top-0 -z-10 h-[62svh] lg:h-full" />
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[62svh] bg-[linear-gradient(180deg,#07060b,rgb(7_6_11/0.35)_30%,rgb(7_6_11/0.35)_60%,#07060b)] lg:h-full lg:bg-[linear-gradient(180deg,#07060b,transparent_28%,transparent_70%,#07060b),linear-gradient(90deg,rgb(7_6_11/0.85),transparent_60%)]" />
      <div className="wrap pt-24 sm:pt-32"><Reveal><h2 id="ablauf" className={cx(H2, 'max-w-xl')}>So läuft ein Tag</h2><p className="mt-5 max-w-md text-balance text-frost sm:text-lg">Vier Schritte, im Studio oder im Wohnzimmer. Danach hast du bis morgen frei.</p></Reveal></div>
      <ol className="wrap mt-[26svh] flex flex-col gap-3 lg:mt-auto lg:flex-row lg:items-end lg:gap-0 lg:pt-16">
        {STEPS.map(({ icon: Icon, title, text, h, bar }, i) => (
          <motion.li key={title} className={cx('relative flex flex-1 gap-5 overflow-hidden rounded-xl bg-coal/95 p-5 lg:block lg:rounded-none lg:border-l lg:border-white/6 lg:bg-linear-to-b lg:from-raise/95 lg:to-coal/80 lg:p-7', h)}
            initial={{ opacity: 0, y: 70 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: 0.9, delay: i * 0.12, ease: EASE }}>
            <motion.span aria-hidden className="absolute inset-x-0 top-0 hidden h-[3px] origin-left bg-lilac shadow-[0_0_26px_4px_rgb(139_61_255/0.9)] lg:block" initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 0.8, delay: 0.35 + i * 0.16, ease: EASE }} />
            <span aria-hidden className="flex w-2 shrink-0 items-end self-stretch rounded-sm bg-white/6 lg:hidden"><motion.i className="w-full origin-bottom rounded-sm bg-violet" style={{ height: bar }} initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true }} transition={{ duration: 0.9, delay: 0.2, ease: EASE }} /></span>
            <div><Icon className="size-7 text-lilac" strokeWidth={1.75} aria-hidden /><h3 className="display mt-3 text-2xl lg:mt-5">{title}</h3><p className="mt-2 text-mute">{text}</p></div>
          </motion.li>
        ))}
      </ol>
    </section>
  )
}

/* ---------- Gemeinsamer Stand ---------- */
function Together() {
  const { api, clock } = useApp()
  const [stats, setStats] = useState<PublicStats | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    api.getPublicStats().then((s) => { if (alive) { setStats(s); setFailed(false) } }, () => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [api, clock])
  const started = !!clock && clock.phase !== 'before'
  const people = stats?.participants ?? 0, goal = people * TOTAL_PUSHUPS
  const part = goal ? Math.min(1, stats!.pushups / goal) : 0
  return (
    <section aria-labelledby="gemeinsam" className="wrap py-24 sm:py-40">
      <Reveal><h2 id="gemeinsam" className="text-xl text-frost sm:text-2xl">{!people ? 'Gemeinsamer Stand' : started ? 'Zusammen geschafft und geprüft' : 'Unser gemeinsames Ziel'}</h2></Reveal>
      <div className="mt-4 min-h-52" aria-busy={!stats && !failed}>
        {failed ? <p className="text-mute">Der gemeinsame Stand ist gerade nicht abrufbar. Lade die Seite später noch einmal.</p>
          : !stats ? <p className="text-mute">Stand wird geladen</p>
            : people === 0 ? <><p className="display text-[clamp(2.4rem,9vw,6rem)]">Noch ist niemand dabei</p><p className="mt-5 max-w-lg text-mute sm:text-lg">Du kannst die erste Person sein. Pro Kopf liegen {num(TOTAL_PUSHUPS)} Liegestütze im Jahr an.</p></>
              : <>
                <p className="figure text-[clamp(3.6rem,17.5vw,14rem)] tracking-tight"><CountUp value={started ? stats.pushups : goal} /></p>
                <div role="img" aria-label={`${num(stats.pushups)} von ${num(goal)} Liegestützen`} className="relative mt-6 h-[3px] bg-line">
                  <motion.i className="absolute inset-0 origin-left bg-lilac shadow-[0_0_24px_3px_rgb(139_61_255/0.9)]" initial={{ scaleX: 0 }} whileInView={{ scaleX: Math.max(0.004, part) }} viewport={{ once: true }} transition={{ duration: 1.6, ease: EASE }} />
                </div>
                <dl className="mt-7 grid gap-x-12 gap-y-5 sm:flex">
                  <div><dd className="figure text-3xl">{num(people)}</dd><dt className="mt-1 text-mute">{people === 1 ? 'Person dabei' : 'Leute dabei'}</dt></div>
                  <div><dd className="figure text-3xl">{num(TOTAL_PUSHUPS)}</dd><dt className="mt-1 text-mute">Liegestütze Ziel pro Person</dt></div>
                  {started ? <><div><dd className="figure text-3xl">{num(goal)}</dd><dt className="mt-1 text-mute">Ziel zusammen</dt></div><div><dd className="figure text-3xl">{num(stats.accepted_days)}</dd><dt className="mt-1 text-mute">akzeptierte Videonachweise</dt></div></>
                    : <div className="max-w-xs text-mute sm:ml-auto">Gezählt wird ab dem 1. Januar 2027. Bis dahin steht hier bei allen die Null.</div>}
                </dl></>}
      </div>
    </section>
  )
}

/* ---------- Regeln ---------- */
const RULES: [string, string][] = [
  ['Zeitraum', 'Vom 1. Januar 2027 bis zum 31. Dezember 2027. Das sind 365 Tage am Stück.'],
  ['Tagesziel', 'Tag 1 ist ein Liegestütz, Tag 2 sind zwei, Tag 365 sind 365.'],
  ['Nachweis', 'Jeden Tag ein Video, hochgeladen bis Mitternacht Berliner Zeit.'],
  ['Prüfung', 'Admins sehen sich jedes Video selbst an und akzeptieren es oder lehnen es ab.'],
  ['Strafkasse', ''], // Text mit den aktuellen Beträgen, siehe feeText
  ['Privatsphäre', 'Deine Videos sehen nur du und die Admins. Öffentlich sind nur Gesamtzahlen ohne Namen.'],
]
function feeText(s: PublicStats | null) {
  if (!s?.penalty_cents) return 'Fehlt ein Nachweis, wird das in der Strafkasse gebucht. Automatisch abgebucht wird nichts.'
  const week = s.week_penalty_cents ? ` Fehlen sieben Tage am Stück, kommen ${euro(s.week_penalty_cents)} dazu.` : ''
  return `Ein Tag ohne Video kostet ${euro(s.penalty_cents)}.${week} Automatisch abgebucht wird nichts.`
}
function Rules() {
  const { api } = useApp()
  const [stats, setStats] = useState<PublicStats | null>(null)
  useEffect(() => {
    let alive = true
    api.getPublicStats().then((s) => { if (alive) setStats(s) }, () => {}) // ohne Zahlen bleibt der allgemeine Satz
    return () => { alive = false }
  }, [api])
  return (
    <section aria-labelledby="regeln" className="border-y border-white/6 bg-coal">
      <div className="wrap grid gap-10 py-24 sm:py-36 lg:grid-cols-[5fr_7fr] lg:gap-20">
        <div><Reveal className="lg:sticky lg:top-28"><h2 id="regeln" className={H2}>Die Regeln</h2><p className="mt-5 max-w-sm text-mute sm:text-lg">Sie gelten für alle gleich, von Tag 1 bis Tag 365.</p></Reveal></div>
        <dl>{RULES.map(([t, d], i) => (
          <motion.div key={t} className="relative py-6 sm:grid sm:grid-cols-[11rem_1fr] sm:gap-6 sm:py-8" initial={{ opacity: 0, x: 40 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, margin: '0px 0px -12% 0px' }} transition={{ duration: 0.8, ease: EASE }}>
            {i > 0 && <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-line" />}
            <dt className="display text-2xl">{t}</dt><dd className="mt-2 text-[17px] text-mute sm:mt-0">{t === 'Strafkasse' ? feeText(stats) : d}</dd>
          </motion.div>))}
        </dl>
      </div>
    </section>
  )
}

/* ---------- Motivation: Januar gegen Dezember ---------- */
const JAN = pushupsThrough(31), DEC = TOTAL_PUSHUPS - pushupsThrough(TOTAL_DAYS - 31)
function Pillar({ p, from, share, label, value }: { p: MotionValue<number>; from: number; share: number; label: string; value: number }) {
  const still = useReducedMotion()
  const grow = useTransform(p, [from, from + 0.42], [still ? 1 : 0, 1], { clamp: true })
  const ride = useTransform(grow, (v) => `${(1 - v) * 100}%`)
  return (
    <div className="flex h-full flex-1 flex-col justify-end sm:max-w-72">
      <motion.div style={{ opacity: useTransform(grow, [0, 0.3], [still ? 1 : 0, 1]) }}><p className="figure text-[clamp(2.6rem,11vw,4.8rem)] lg:text-[clamp(2.6rem,6vw,4.8rem)]">{num(value)}</p><p className="mb-4 mt-1 text-frost">{label}</p></motion.div>
      <div className="overflow-hidden" style={{ height: `${share * 62}%` }}><motion.div className="h-full border-t-[3px] border-white bg-linear-to-b from-violet to-violet/30" style={{ y: ride }} /></div>
    </div>
  )
}
function OneMore() {
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end end'] })
  return (
    <section ref={ref} aria-labelledby="eine-mehr" className="relative isolate overflow-hidden">
      <GymFilm name="gym" className="absolute inset-0 -z-10" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,#0f0d15,rgb(7_6_11/0.5)_35%,rgb(7_6_11/0.55)_70%,#07060b)]" />
      <div className="wrap flex min-h-[110svh] flex-col pt-24 sm:pt-36 lg:flex-row lg:gap-16">
        <Reveal className="lg:flex-1"><h2 id="eine-mehr" className="display text-[clamp(3.2rem,13vw,7.5rem)] leading-[0.88]">Nur eine mehr</h2>
          <p className="mt-7 max-w-md text-lg text-frost sm:text-xl">Der Unterschied zu gestern ist immer genau ein Liegestütz. Trotzdem machst du allein im Dezember rund {Math.round(DEC / JAN)}-mal so viele wie im Januar.</p></Reveal>
        <div className="mt-14 flex h-[30rem] items-end gap-5 sm:gap-10 lg:mt-auto lg:h-[88svh] lg:flex-1"><Pillar p={scrollYProgress} from={0.4} share={JAN / DEC} label="im Januar" value={JAN} /><Pillar p={scrollYProgress} from={0.5} share={1} label="im Dezember" value={DEC} /></div>
      </div>
    </section>
  )
}

/* ---------- Schluss ---------- */
function Closing() {
  const { clock, session } = useApp()
  const line = clock?.phase === 'active' ? `Heute ist Tag ${clock.day_number}` : clock?.phase === 'finished' ? '365 Tage sind durch' : 'Tag 1 kommt'
  const sub = clock?.phase === 'active' ? 'Du kannst noch dazukommen. Nach der Freischaltung durch einen Admin geht es los.' : clock?.phase === 'finished' ? 'Dein Kalender und deine Zahlen bleiben in der Zentrale.' : 'Leg jetzt dein Konto an. Ein Admin schaltet dich frei, am 1. Januar machst du deinen ersten Liegestütz.'
  return (
    <section aria-labelledby="schluss" className="relative isolate flex min-h-[92svh] flex-col overflow-hidden">
      <GymFilm name="chalk" className="absolute inset-0 -z-20" />
      <div aria-hidden className="absolute inset-0 -z-20 bg-[linear-gradient(180deg,#07060b,rgb(7_6_11/0.5)_40%,rgb(7_6_11/0.6)_70%,#07060b)]" />
      <Arena className="absolute inset-0 -z-10 size-full opacity-80" sway turn={-0.3} tilt={0.42} rise={0.24} radius={0.46} center={[0.5, 0.7]} embers={30} />
      <div className="wrap pt-24 text-center sm:pt-32"><Reveal>
        <h2 id="schluss" className="display text-[clamp(3rem,12vw,8rem)] [text-shadow:0_0_0.4em_#07060b]">{line}</h2>
        <p className="mx-auto mt-5 max-w-lg text-frost sm:text-lg">{sub}</p><MainAction className="mt-8 px-10 text-base lg:min-h-15 lg:text-lg" />
      </Reveal></div>
      <footer className="wrap mt-auto flex flex-wrap items-center justify-between gap-x-8 gap-y-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-40">
        <Logo /><nav aria-label="Fußzeile" className="flex gap-2">{(session ? [['/dashboard', 'Zur Zentrale']] : [['/login', 'Anmelden'], ['/registrieren', 'Registrieren']]).map(([to, l]) => <Link key={to} to={to!} className="flex min-h-11 items-center rounded-lg bg-void/60 px-4 text-[15px] font-medium text-frost transition-colors hover:text-white">{l}</Link>)}</nav>
      </footer>
    </section>
  )
}

export default function Below() { return <><Ramp /><DailyFlow /><Together /><Rules /><OneMore /><Closing /></> }
