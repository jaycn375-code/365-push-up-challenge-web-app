import { Clock3 } from 'lucide-react'
import { motion } from 'framer-motion'
import { useMemo, type ReactNode } from 'react'
import type { CalendarDay, Clock } from '@/api/types'
import { canSubmit, daysWord } from '@/components/calendar/dayInfo'
import { Arena } from '@/components/cinematics/Arena'
import { GymFilm } from '@/components/cinematics/GymFilm'
import { Button, CountUp, EASE, LinkButton, StatusBadge } from '@/components/ui'
import { START_INSTANT, TOTAL_DAYS, isDelivered, type Progress } from '@/lib/challenge'
import { dayLabel, num } from '@/lib/format'
import { berlinMidnightAfter, hms, useDesktop, useSecondsUntil } from './time'

const rise = (delay: number) => ({ initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.8, delay, ease: EASE } })

function Stage({ calendar, today, y = 0.67, children }: { calendar: CalendarDay[]; today: number; y?: number; children: ReactNode }) {
  const wide = useDesktop()
  const statuses = useMemo(() => calendar.map((d) => d.status), [calendar])
  return (
    <section className="relative -mt-7 flex min-h-[640px] flex-col pt-8 sm:-mt-11 lg:min-h-[660px] lg:justify-center lg:pt-0">
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 w-screen -translate-x-1/2 [mask-image:linear-gradient(180deg,#000_82%,transparent)]">
        <GymFilm name="gym" eager position="60% 50%" className="absolute inset-0 opacity-45" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(7_6_11/0.75),rgb(7_6_11/0.25)_45%,rgb(7_6_11/0.85)_78%)]" />
        <Arena key={wide ? 'w' : 'n'} className="relative size-full" statuses={statuses} today={today} center={wide ? [0.67, 0.68] : [0.5, y]} radius={wide ? 0.3 : 0.43} rise={wide ? 0.46 : 0.26} tilt={wide ? 0.3 : 0.26} embers={36} />
        <div className="absolute inset-0 hidden bg-[linear-gradient(90deg,var(--color-void)_18%,rgb(7_6_11/0.55)_42%,transparent_58%)] lg:block" />
      </div>
      <div className="relative flex flex-1 flex-col lg:max-w-[560px] lg:flex-none">{children}</div>
    </section>
  )
}
/** Hält am Handy Platz für die Arena frei, damit kein Text darauf liegt. */
const Gap = () => <div aria-hidden className="min-h-[250px] flex-1 lg:hidden" />

function Midnight({ iso, label }: { iso: string; label: string }) {
  const s = useSecondsUntil(berlinMidnightAfter(iso))
  return <p className="flex items-center gap-3"><Clock3 className="size-5 shrink-0 text-lilac" aria-hidden /><span role="timer" className="figure w-[4.3em] text-2xl">{hms(s)}</span><span className="text-mute">{label}</span></p>
}

function TodayHero({ clock, calendar, onOpen }: { clock: Clock; calendar: CalendarDay[]; onOpen: (n: number) => void }) {
  const n = clock.day_number, d = calendar[n - 1]!
  const send = canSubmit(d, n), last = n === TOTAL_DAYS
  const line = d.status === 'open' ? 'Dein Video für heute fehlt noch.'
    : d.status === 'submitted' ? 'Dein Video ist da und wartet auf die Prüfung.'
    : d.status === 'in_review' ? 'Dein Video wird gerade geprüft.'
    : d.status === 'accepted' ? (last ? 'Geschafft. Der letzte Nachweis ist akzeptiert.' : `Erledigt. Morgen sind es ${num(n + 1)}.`)
    : d.status === 'not_started' ? 'Heute zählt für dich noch nicht. Dein Start steht noch bevor.'
    : 'Dein Video wurde abgelehnt. Bis Mitternacht kannst du ein neues einreichen.'
  return (
    <Stage calendar={calendar} today={n}>
      <motion.p {...rise(0.05)} className="text-mute sm:text-lg">{dayLabel(d.day)}, Tag {n} von {TOTAL_DAYS}</motion.p>
      <h1 className="mt-2">
        <motion.span className="display block w-fit text-[clamp(8.5rem,40vw,17rem)] leading-[0.76] tracking-[-0.045em] [text-shadow:0_0_70px_rgb(139_61_255/0.55)]" initial={{ opacity: 0, scale: 1.25, filter: 'blur(22px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} transition={{ duration: 1.1, ease: EASE }} style={{ originX: 0, originY: 1 }}>{n}</motion.span>
        <motion.span {...rise(0.25)} className="display mt-5 block text-3xl sm:text-4xl">{n === 1 ? 'Liegestütz' : 'Liegestütze'} heute</motion.span>
      </h1>
      <Gap />
      <motion.div {...rise(0.4)} className="lg:mt-9">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><StatusBadge status={d.status} /><p>{line}</p></div>
        {d.review_note && send && <p className="mt-3 border-l-2 border-stop pl-3 text-mute">{d.review_note}</p>}
        <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
          {send ? <LinkButton to="/einreichen" className="min-h-14 px-8 text-base">{d.submission_id ? 'Neues Video einreichen' : 'Video einreichen'}</LinkButton>
            : <Button variant="ghost" className="min-h-14 px-8 text-base" onClick={() => onOpen(n)}>{isDelivered(d.status) ? 'Nachweis ansehen' : 'Tag ansehen'}</Button>}
          <Midnight iso={clock.today} label={send ? 'bis Mitternacht' : last ? 'bis zum Jahresende' : `bis Tag ${n + 1}`} />
        </div>
      </motion.div>
    </Stage>
  )
}

function BeforeHero({ calendar, onOpen }: { calendar: CalendarDay[]; onOpen: (n: number) => void }) {
  const s = useSecondsUntil(START_INSTANT)
  const days = Math.floor(s / 86400)
  return (
    <Stage calendar={calendar} today={1} y={0.55}>
      <motion.h1 {...rise(0.05)} className="display max-w-[11ch] text-[clamp(2.6rem,11vw,5.2rem)]">Am 1. Januar geht es los</motion.h1>
      <motion.div {...rise(0.2)} role="timer" aria-label="Zeit bis zum Start" className="mt-6 flex items-end gap-4">
        {days > 0 && <span className="figure text-[5.5rem] leading-[0.8] sm:text-[7.5rem]">{days}</span>}
        <span className="pb-0.5"><span className="block text-mute">{days > 0 ? (days === 1 ? 'Tag und' : 'Tage und') : 'Noch'}</span><span className="figure block text-3xl sm:text-4xl">{hms(s % 86400)}</span></span>
      </motion.div>
      <Gap />
      <motion.div {...rise(0.35)} className="lg:mt-9">
        <p className="max-w-md sm:text-lg">Der weiße Pfeiler ist dein erster Tag: ein Liegestütz. Danach kommt jeden Tag einer dazu.</p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row"><LinkButton to="/kalender" className="min-h-14 px-8">Jahr im Kalender ansehen</LinkButton><Button variant="ghost" className="min-h-14" onClick={() => onOpen(1)}>Tag 1 öffnen</Button></div>
      </motion.div>
    </Stage>
  )
}

function FinishedHero({ calendar, progress }: { calendar: CalendarDay[]; progress: Progress }) {
  const missed = calendar.filter((d) => d.status === 'open' || d.status === 'penalty' || d.status === 'rejected').length
  return (
    <Stage calendar={calendar} today={0} y={0.58}>
      <motion.h1 {...rise(0.05)} className="display text-4xl sm:text-5xl">Dein Jahr 2027</motion.h1>
      <motion.p {...rise(0.15)} className="mt-6"><CountUp value={progress.acceptedPushups} className="display block text-[clamp(4rem,19vw,8.5rem)] leading-[0.8] [text-shadow:0_0_70px_rgb(139_61_255/0.55)]" /><span className="mt-4 block text-lg sm:text-xl">Liegestütze, jede davon nachgewiesen</span></motion.p>
      <Gap />
      <motion.div {...rise(0.35)} className="lg:mt-9">
        <p className="max-w-md text-mute sm:text-lg"><strong className="text-ink">{daysWord(progress.acceptedDays)}</strong> akzeptiert, {missed === 0 ? 'keiner ausgelassen' : `${num(missed)} ohne gültigen Nachweis`}. Deine beste Serie: <strong className="text-ink">{daysWord(progress.bestStreak)}</strong>.</p>
        <LinkButton to="/kalender" className="mt-5 min-h-14 px-8">Jahr im Kalender ansehen</LinkButton>
      </motion.div>
    </Stage>
  )
}

export function Hero({ clock, calendar, progress, onOpen }: { clock: Clock; calendar: CalendarDay[]; progress: Progress; onOpen: (n: number) => void }) {
  if (clock.phase === 'before') return <BeforeHero calendar={calendar} onOpen={onOpen} />
  if (clock.phase === 'finished') return <FinishedHero calendar={calendar} progress={progress} />
  return <TodayHero key={clock.day_number} clock={clock} calendar={calendar} onOpen={onOpen} />
}
