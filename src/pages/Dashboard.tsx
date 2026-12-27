import { useCallback, useState } from 'react'
import '@/components/calendar/calendar.css'
import { DayDialog } from '@/components/calendar/DayDialog'
import { canSubmit, todayNumber } from '@/components/calendar/dayInfo'
import { CumulativeChart } from '@/components/dashboard/CumulativeChart'
import { DayRamp } from '@/components/dashboard/DayRamp'
import { Distance, FirstDay, Milestones, PenaltyAccount, Streak } from '@/components/dashboard/Figures'
import { Hero } from '@/components/dashboard/Hero'
import { MonthBalance } from '@/components/dashboard/MonthBalance'
import { useMilestones } from '@/components/dashboard/useMilestones'
import { Button, Loader, Notice, PageTitle, Panel, Reveal } from '@/components/ui'
import { isDelivered } from '@/lib/challenge'
import { useApp } from '@/state/app'

export default function Dashboard() {
  const { clock, calendar, progress, session, error, refresh } = useApp()
  const [open, setOpen] = useState<number | null>(null)
  const close = useCallback(() => setOpen(null), [])
  useMilestones(session?.user_id, progress?.acceptedDays, calendar?.at(-1))
  const failed = error && <Notice tone="error" action={<Button variant="ghost" onClick={() => void refresh()}>Erneut laden</Button>}>{error}</Notice>
  if (!clock || !calendar || !progress) return failed ? <><PageTitle title="Zentrale" />{failed}</> : <><h1 className="sr-only">Zentrale</h1><Loader label="Zentrale wird geladen" /></>

  const { phase } = clock, n = clock.day_number, today = todayNumber(clock)
  const from = phase === 'before' ? 0 : Math.max(0, n - 14)
  return (
    <>
      {failed && <div className="relative z-10 mb-10">{failed}</div>}
      <Hero clock={clock} calendar={calendar} progress={progress} onOpen={setOpen} />
      <div className="mt-14 space-y-14 sm:space-y-20 lg:mt-10">
        {phase === 'before' && <Reveal><FirstDay /></Reveal>}
        <Reveal><Distance p={progress} phase={phase} /></Reveal>
        <div className="grid gap-x-14 gap-y-14 lg:grid-cols-[7fr_5fr]">
          <Reveal>
            <Panel aria-labelledby="ausschnitt" className="h-full">
              <h2 id="ausschnitt" className="display mb-3 text-2xl">{phase === 'before' ? 'Die ersten 14 Tage' : phase === 'finished' ? 'Akzeptierte Tage je Monat' : n < 14 ? 'Deine ersten 14 Tage' : 'Letzte 14 Tage'}</h2>
              {phase === 'finished' ? <div className="mt-6"><MonthBalance calendar={calendar} /></div> : <DayRamp days={calendar.slice(from, from + 14)} today={today} onOpen={setOpen} />}
            </Panel>
          </Reveal>
          <Reveal delay={0.1} className="flex flex-col justify-between gap-12">
            <Streak p={progress} phase={phase} />
            <Milestones p={progress} phase={phase} possible={calendar.filter((d) => isDelivered(d.status) || d.status === 'not_started' || canSubmit(d, today)).length} />
          </Reveal>
        </div>
        <div className="grid gap-x-14 gap-y-14 lg:grid-cols-[8fr_4fr]">
          <Reveal>
            <section aria-labelledby="summe">
              <h2 id="summe" className="display mb-4 text-2xl">{phase === 'before' ? 'So wächst die Summe über das Jahr' : 'Liegestütze gesamt, Soll gegen Ist'}</h2>
              <CumulativeChart key={`${phase}${n}`} calendar={calendar} through={phase === 'before' ? 0 : n} />
            </section>
          </Reveal>
          <Reveal delay={0.1}><PenaltyAccount phase={phase} calendar={calendar} /></Reveal>
        </div>
      </div>
      <DayDialog day={open} onChange={setOpen} onClose={close} />
    </>
  )
}
