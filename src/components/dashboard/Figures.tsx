import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { CalendarDay, Phase, PoolSummary } from '@/api/types'
import { daysWord } from '@/components/calendar/dayInfo'
import { Button, CountUp, EASE, Notice, ProgressBar, cx } from '@/components/ui'
import { MILESTONES, TOTAL_DAYS, TOTAL_PUSHUPS, type Progress } from '@/lib/challenge'
import { euro, num } from '@/lib/format'
import { errorText, useApp } from '@/state/app'

const pct = (v: number) => new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: v < 0.1 ? 1 : 0 }).format(v)

/** Strecke des Jahres: akzeptiert, in Prüfung und offen auf einer Linie. */
export function Distance({ p, phase }: { p: Progress; phase: Phase }) {
  if (phase === 'before') return (
    <section aria-label="Die Strecke">
      <p><CountUp value={TOTAL_PUSHUPS} className="figure block text-6xl sm:text-8xl" /><span className="mt-3 block max-w-md text-mute sm:text-lg">Liegestütze liegen bis zum 31. Dezember vor dir. Die Hälfte davon kommt erst nach Tag 258.</span></p>
    </section>
  )
  const rest = TOTAL_PUSHUPS - p.acceptedPushups
  const seg = (v: number, c: string, delay: number) => v > 0 && <motion.span className={cx('h-full min-w-1 origin-left', c)} style={{ width: `${(v / TOTAL_PUSHUPS) * 100}%` }} initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 1.1, delay, ease: EASE }} />
  return (
    <section aria-label="Gesamtfortschritt">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <p>{phase === 'finished' ? <span className="figure block text-6xl sm:text-7xl">{pct(p.acceptedPushups / TOTAL_PUSHUPS)}</span> : <CountUp value={p.acceptedPushups} className="figure block text-6xl sm:text-7xl" />}<span className="mt-2 block text-mute">{phase === 'finished' ? `von ${num(TOTAL_PUSHUPS)} Liegestützen akzeptiert` : 'Liegestütze akzeptiert'}</span></p>
        <p className="sm:text-right"><span className="figure block text-3xl text-frost">{num(rest)}</span><span className="mt-1.5 block text-mute">{phase === 'finished' ? 'nicht akzeptiert' : `offen bis ${num(TOTAL_PUSHUPS)}`}</span></p>
      </div>
      <div aria-hidden className="mt-6 flex h-3 gap-[2px] overflow-hidden rounded-full bg-white/8">{seg(p.acceptedPushups, 'bg-violet', 0)}{seg(p.pendingPushups, 'bg-frost', 0.4)}</div>
      <div className="mt-4 flex flex-wrap justify-between gap-x-10 gap-y-2 text-[15px]">
        {p.pendingPushups > 0 ? <p className="flex items-center gap-2.5"><i aria-hidden className="h-3 w-3 rounded-[3px] bg-frost" /><span><strong>{num(p.pendingPushups)}</strong> <span className="text-mute">Liegestütze eingereicht oder in Prüfung</span></span></p> : <span className="text-mute">Kein Video wartet auf Prüfung.</span>}
        <p><strong>{num(p.acceptedDays)} von {TOTAL_DAYS}</strong> <span className="text-mute">{phase === 'finished' ? 'Tagen akzeptiert' : `Tagen, das sind ${pct(p.acceptedDays / TOTAL_DAYS)} der Tage und ${pct(p.acceptedPushups / TOTAL_PUSHUPS)} der Liegestütze`}</span></p>
      </div>
    </section>
  )
}

export function Streak({ p, phase }: { p: Progress; phase: Phase }) {
  const now = phase === 'finished' ? p.bestStreak : p.streak
  return (
    <section aria-labelledby="serie">
      <h2 id="serie" className="display text-2xl">{phase === 'finished' ? 'Beste Serie' : 'Serie'}</h2>
      <p className="mt-4 flex items-end gap-3"><CountUp value={now} className="figure text-7xl leading-[0.8]" /><span className="text-mute">{now === 1 ? 'Tag' : 'Tage'} in Folge eingereicht</span></p>
      {phase !== 'finished' && <>
        <ProgressBar value={p.bestStreak ? now / p.bestStreak : 0} label="Aktuelle Serie im Verhältnis zur besten" className="mt-5 h-1.5" />
        <p className="mt-3 text-[15px] text-mute">{phase === 'before' ? 'Beginnt mit deinem ersten Video.' : p.bestStreak === 0 ? 'Das nächste Video startet sie.' : now === p.bestStreak ? 'Das ist deine bisher längste.' : `Deine längste: ${daysWord(p.bestStreak)}.`}</p>
      </>}
    </section>
  )
}

/** Meilensteine als Treppe, Höhe im Verhältnis zur Tageszahl. `possible` = höchstens noch erreichbare akzeptierte Tage. */
export function Milestones({ p, phase, possible }: { p: Progress; phase: Phase; possible: number }) {
  const next = phase !== 'finished' && p.nextMilestone && p.nextMilestone <= possible ? p.nextMilestone : null, reached = MILESTONES.filter((m) => m <= p.acceptedDays).length
  return (
    <section aria-labelledby="meilenstein">
      <h2 id="meilenstein" className="display text-2xl">{next ? `Noch ${daysWord(next - p.acceptedDays)} bis Meilenstein ${next}` : reached === MILESTONES.length ? 'Alle Meilensteine erreicht' : `${reached} von ${MILESTONES.length} Meilensteinen erreicht`}</h2>
      <p className="mt-2 text-[15px] text-mute">Gezählt werden akzeptierte Tage.</p>
      <ol className="mt-5 flex items-end gap-1 sm:gap-1.5">
        {MILESTONES.map((m) => {
          const ok = m <= p.acceptedDays, isNext = m === next
          return (
            <li key={m} className="flex flex-1 flex-col items-center gap-2">
              <span aria-hidden className={cx('w-full rounded-t-[4px]', ok ? 'border-t-[3px] border-white bg-violet' : isNext ? 'border-2 border-b-0 border-dashed border-lilac bg-violet/25' : 'bg-line/70')} style={{ height: 8 + (m / TOTAL_DAYS) * 96 }} />
              <span className={cx('figure text-[13px] sm:text-sm', ok || isNext ? 'text-ink' : 'text-mute')}>{m}<span className="sr-only">{ok ? ' Tage, erreicht' : isNext ? ' Tage, als Nächstes' : ' Tage, nicht erreicht'}</span></span>
            </li>)
        })}
      </ol>
    </section>
  )
}

const Line = ({ label, children }: { label: string; children: ReactNode }) => <div className="flex items-baseline justify-between gap-4 border-t border-white/8 py-3.5"><dt className="text-mute">{label}</dt><dd className="figure text-2xl">{children}</dd></div>

export function PenaltyAccount({ phase, calendar }: { phase: Phase; calendar: CalendarDay[] }) {
  const { api, settings } = useApp()
  const [pool, setPool] = useState<PoolSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let alive = true
    api.getPool().then((p) => { if (alive) { setPool(p); setError(null) } }, (e: unknown) => { if (alive) setError(errorText(e)) })
    return () => { alive = false }
  }, [api, calendar, tries])
  const rate = settings?.penalty_cents ?? null, week = settings?.week_penalty_cents ?? null
  return (
    <section aria-labelledby="konto" className="flex h-full flex-col">
      <h2 id="konto" className="display text-2xl">Dein Strafkonto</h2>
      <p className="mt-2 text-[15px] text-mute">{phase === 'finished' ? 'Abrechnung deines Jahres.' : rate === null ? 'Der Betrag pro verpasstem Tag ist noch nicht festgelegt.' : phase === 'before' ? `Ab dem 1. Januar kostet jeder Tag ohne Video ${euro(rate)}.` : `Ein Tag ohne Video kostet ${euro(rate)}.`}{phase !== 'finished' && rate !== null && week !== null && ` Sieben Tage am Stück: ${euro(week)} zusätzlich.`}</p>
      {error ? <div className="mt-5"><Notice tone="error" action={<Button variant="ghost" className="min-h-11 py-2" onClick={() => setTries((t) => t + 1)}>Erneut laden</Button>}>{error}</Notice></div>
        : <dl className="mt-5" aria-busy={!pool}><Line label="Offen">{pool ? euro(pool.my_open_cents) : '…'}</Line><Line label="Bezahlt">{pool ? euro(pool.my_paid_cents) : '…'}</Line></dl>}
      <Link to="/strafkasse" className="group mt-3 flex min-h-12 w-fit items-center gap-2 pt-2 font-semibold text-lilac hover:text-ink">Strafkasse öffnen<ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden /></Link>
    </section>
  )
}

/** Ablauf des ersten Tages, nur vor dem Start. */
export function FirstDay() {
  const { settings } = useApp()
  const rate = settings?.penalty_cents ?? null
  const steps: [string, string, string][] = [
    ['1. Januar, 00:00', 'Tag 1 öffnet', 'Dein Ziel: ein Liegestütz.'],
    ['Bis 24:00', 'Du filmst und reichst ein', 'Das Video lädst du unter „Einreichen“ hoch.'],
    ['Danach', 'Ein Admin prüft', 'Erst akzeptierte Tage zählen zu deiner Summe.'],
    ['2. Januar, 00:00', 'Tag 2: zwei Liegestütze', rate === null ? 'Fehlt das Video von Tag 1, ist eine Strafe vorgesehen. Der Betrag steht noch nicht fest.' : `Fehlt das Video von Tag 1, werden ${euro(rate)} gebucht.`],
  ]
  return (
    <section aria-labelledby="ablauf">
      <h2 id="ablauf" className="display text-3xl sm:text-4xl">So läuft dein erster Tag</h2>
      <ol className="mt-7 grid gap-x-8 lg:grid-cols-4">
        {steps.map(([when, what, how], i) => (
          <li key={when} className="relative border-l-2 border-violet/50 pb-7 pl-5 last:pb-0 lg:flex lg:flex-col lg:border-l-0 lg:pb-0 lg:pl-0">
            <span aria-hidden className="mb-4 hidden rounded-t-[4px] border-t-[3px] border-white bg-linear-to-b from-violet to-violet/15 lg:mt-auto lg:block" style={{ height: 24 + i * 26 }} />
            <span aria-hidden className="absolute -left-[5px] top-2 size-2 rounded-full bg-white lg:hidden" />
            <p className="text-[15px] text-lilac">{when}</p><h3 className="mt-1 text-lg font-semibold">{what}</h3><p className="mt-1 text-[15px] text-mute lg:min-h-[4.7em]">{how}</p>
          </li>))}
      </ol>
    </section>
  )
}
