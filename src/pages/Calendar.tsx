import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import type { CalendarDay, DayStatus } from '@/api/types'
import '@/components/calendar/calendar.css'
import { DayDialog } from '@/components/calendar/DayDialog'
import { MonthGrid } from '@/components/calendar/MonthGrid'
import { StatusFilter } from '@/components/calendar/StatusFilter'
import { YearRamp } from '@/components/calendar/YearRamp'
import { MONTH_NAMES, STATUSES, byMonth, daysWord, todayNumber } from '@/components/calendar/dayInfo'
import { Button, Loader, Notice, PageTitle } from '@/components/ui'
import { dayLabel, num } from '@/lib/format'
import { useApp } from '@/state/app'

const monthOf = (d?: CalendarDay) => (d ? +d.day.slice(5, 7) - 1 : 0)

function Year({ calendar, today }: { calendar: CalendarDay[]; today: number }) {
  const { clock } = useApp()
  const months = useMemo(() => byMonth(calendar), [calendar])
  const [active, setActive] = useState(today || 1)
  const [dir, setDir] = useState(1)
  const [filter, setFilter] = useState<DayStatus | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const month = monthOf(calendar[active - 1])
  const days = months[month]!

  const move = useCallback((n: number) => { setDir(n < active ? -1 : 1); setActive(n) }, [active])
  const goMonth = useCallback((m: number) => {
    const list = months[m]
    if (!list || m === month) return
    move((list.find((d) => d.day_number === today) ?? list[0]!).day_number)
  }, [months, month, move, today])
  const openDay = useCallback((n: number) => { setActive(n); setOpen(n) }, [])
  const change = useCallback((n: number) => { setOpen(n); move(n) }, [move])
  const close = useCallback(() => {
    setOpen(null)
    // Beim Blättern im Dialog kann die Ausgangszelle verschwunden sein.
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-day="${active}"]`)?.focus({ preventScroll: true }))
  }, [active])

  const counts = useMemo(() => {
    const c = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<DayStatus, number>
    for (const d of calendar) c[d.status]++
    return c
  }, [calendar])
  const accepted = days.filter((d) => d.status === 'accepted')
  const total = days.reduce((a, d) => a + d.target, 0), done = accepted.reduce((a, d) => a + d.target, 0)
  const hit = filter && !days.some((d) => d.status === filter) ? (calendar.find((d) => d.status === filter && d.day_number > active) ?? calendar.find((d) => d.status === filter)) : undefined

  const arrow = 'grid size-12 place-items-center rounded-xl text-mute transition-colors hover:bg-white/8 hover:text-ink disabled:opacity-30'
  return (
    <>
      <YearRamp months={months} month={month} today={today} filter={filter} onSelect={goMonth} />
      <div className="mt-7 grid gap-x-12 gap-y-8 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section aria-labelledby="monat">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id="monat" aria-live="polite" className="display text-[1.9rem] sm:text-4xl">{MONTH_NAMES[month]}</h2>
            <div className="flex items-center">
              {today > 0 && <Button variant="quiet" className="px-3 sm:px-4" onClick={() => move(today)}>Heute</Button>}
              <button type="button" className={arrow} aria-label="Voriger Monat" disabled={month === 0} onClick={() => goMonth(month - 1)}><ChevronLeft className="size-6" aria-hidden /></button>
              <button type="button" className={arrow} aria-label="Nächster Monat" disabled={month === 11} onClick={() => goMonth(month + 1)}><ChevronRight className="size-6" aria-hidden /></button>
            </div>
          </div>
          {hit && <div className="mb-3"><Notice action={<Button variant="ghost" className="min-h-11 py-2" onClick={() => move(hit.day_number)}>{dayLabel(hit.day, { day: 'numeric', month: 'long' })} zeigen</Button>}>In diesem Monat gibt es keinen Treffer.</Notice></div>}
          <MonthGrid days={days} month={month} dir={dir} today={today} active={active} filter={filter} onMove={move} onOpen={openDay} onSwipe={(d) => goMonth(month + d)} />
        </section>
        <aside className="lg:pt-1">
          <p className="text-mute"><span className="figure mb-1 block text-4xl text-ink">{num(done)}</span>von {num(total)} Liegestützen im {MONTH_NAMES[month]} akzeptiert, an {accepted.length} von {daysWord(days.length).replace('Tage', 'Tagen')}.</p>
          <div className="mt-6"><StatusFilter counts={counts} value={filter} onChange={setFilter} /></div>
        </aside>
      </div>
      <DayDialog day={open} onChange={change} onClose={close} />
      {clock?.phase === 'before' && <p className="mt-8 text-mute">Bis zum 1. Januar ist kein Tag offen und nichts versäumt.</p>}
    </>
  )
}

export default function Calendar() {
  const { calendar, clock, error, refresh } = useApp()
  if (!calendar || !clock) return error
    ? <><PageTitle title="Kalender" /><Notice tone="error" action={<Button variant="ghost" onClick={() => void refresh()}>Erneut laden</Button>}>{error}</Notice></>
    : <><h1 className="sr-only">Kalender</h1><Loader label="Kalender wird geladen" /></>
  const today = todayNumber(clock)
  return (
    <>
      <PageTitle title="Kalender 2027">Jeder Tag eine Stufe höher. Wähle einen Tag für Nachweis und Status.</PageTitle>
      {error && <div className="mb-6"><Notice tone="error" action={<Button variant="ghost" onClick={() => void refresh()}>Erneut laden</Button>}>{error}</Notice></div>}
      <Year key={`${clock.phase}${today}`} calendar={calendar} today={today} />
    </>
  )
}
