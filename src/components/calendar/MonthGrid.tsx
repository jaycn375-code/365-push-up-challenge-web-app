import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'framer-motion'
import { memo, useEffect, useMemo, useRef, type CSSProperties, type KeyboardEvent } from 'react'
import type { CalendarDay, DayStatus } from '@/api/types'
import { EASE, STATUS_STYLE, cx } from '@/components/ui'
import { STATUS_LABEL, TOTAL_DAYS } from '@/lib/challenge'
import { dayLabel } from '@/lib/format'
import { MONTH_NAMES, PILLAR, pushups } from './dayInfo'

const WEEKDAYS = [['Mo', 'Montag'], ['Di', 'Dienstag'], ['Mi', 'Mittwoch'], ['Do', 'Donnerstag'], ['Fr', 'Freitag'], ['Sa', 'Samstag'], ['So', 'Sonntag']] as const
/** Montag = 0 */
const weekday = (iso: string) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7

const BORDER: Record<DayStatus, string> = {
  accepted: 'border-violet/45', submitted: 'border-lilac/70', in_review: 'border-wait/60', open: 'border-white/70',
  rejected: 'border-dashed border-stop', penalty: 'border-2 border-stop', not_started: 'border-white/7',
}

const DayCell = memo(function DayCell({ d, i, isToday, dim, tab }: { d: CalendarDay; i: number; isToday: boolean; dim: boolean; tab: boolean }) {
  const Icon = STATUS_STYLE[d.status].icon, p = PILLAR[d.status], idle = d.status === 'not_started'
  return (
    <button type="button" data-day={d.day_number} tabIndex={tab ? 0 : -1} aria-current={isToday ? 'date' : undefined}
      aria-label={`${dayLabel(d.day)}, Tag ${d.day_number}, ${pushups(d.target)}, ${STATUS_LABEL[d.status]}`}
      style={{ '--i': i, background: isToday ? undefined : `color-mix(in srgb, ${p.body} ${idle ? 0 : 24}%, #0f0d15)` } as CSSProperties}
      className={cx('cal-cell group relative flex h-[76px] w-full select-none flex-col justify-between overflow-hidden rounded-lg border p-1.5 text-left transition-[border-color,opacity,box-shadow] duration-300 hover:border-lilac hover:shadow-[0_0_26px_-6px_rgb(139_61_255/0.9)] sm:h-24 sm:rounded-xl sm:p-2.5 lg:h-[100px]',
        isToday ? 'border-white bg-white text-void shadow-[0_0_34px_-4px_rgb(233_220_255/0.75)]' : BORDER[d.status], dim && 'opacity-25')}>
      {!isToday && <span aria-hidden className="cal-fill absolute inset-x-0 bottom-0 border-t-2" style={{ '--i': i, height: `${Math.max(4, (d.target / TOTAL_DAYS) * 62)}%`, borderColor: p.cap, background: `linear-gradient(180deg, ${p.body}, color-mix(in srgb, ${p.body} 35%, #0f0d15))`, opacity: idle ? 0.75 : 0.85 } as CSSProperties} />}
      <span className="relative flex w-full items-start justify-between">
        <span className={cx('text-[13px] font-medium leading-none sm:text-sm', isToday ? 'text-void' : idle ? 'text-mute' : 'text-ink')}>{+d.day.slice(8)}</span>
        <span className={cx('-mr-0.5 -mt-0.5 grid size-[18px] place-items-center rounded-full bg-void sm:size-6', STATUS_STYLE[d.status].text)}><Icon className="size-3 sm:size-3.5" strokeWidth={2.6} aria-hidden /></span>
      </span>
      <span className="relative flex items-baseline justify-between gap-1">
        <span className={cx('figure text-[22px] sm:text-3xl', idle && !isToday && 'text-mute')}>{d.target}</span>
        {isToday && <span className="hidden text-[13px] font-bold sm:block">Heute</span>}
      </span>
    </button>
  )
})

interface Props {
  days: CalendarDay[]
  month: number
  /** Richtung des letzten Wechsels: 1 vorwärts, -1 zurück. */
  dir: number
  today: number
  active: number
  filter: DayStatus | null
  onMove: (n: number) => void
  onOpen: (n: number) => void
  onSwipe: (dir: 1 | -1) => void
}

export function MonthGrid({ days, month, dir, today, active, filter, onMove, onOpen, onSwipe }: Props) {
  const still = useReducedMotion()
  const box = useRef<HTMLDivElement>(null)
  const swipe = useDragControls()
  const focus = useRef(false)
  const dragged = useRef(false)
  const weeks = useMemo(() => {
    const slots: (CalendarDay | null)[] = [...Array<null>(days[0] ? weekday(days[0].day) : 0).fill(null), ...days]
    while (slots.length % 7) slots.push(null)
    return Array.from({ length: slots.length / 7 }, (_, i) => slots.slice(i * 7, i * 7 + 7))
  }, [days])
  // Erst nach dem Rendern existiert die Zelle, auch wenn der Monat gewechselt hat.
  useEffect(() => {
    if (!focus.current) return
    focus.current = false
    box.current?.querySelector<HTMLElement>(`[data-day="${active}"]`)?.focus()
  }, [active])

  const key = (e: KeyboardEvent) => {
    const n = +((e.target as HTMLElement).closest<HTMLElement>('[data-day]')?.dataset.day ?? 0)
    const d = days.find((x) => x.day_number === n)
    if (!d) return
    const wd = weekday(d.day), dom = +d.day.slice(8)
    const last = days.at(-1)!.day_number
    const target = ({
      ArrowLeft: n - 1, ArrowRight: n + 1, ArrowUp: n - 7, ArrowDown: n + 7, Home: n - wd, End: n + 6 - wd,
      PageUp: month ? days[0]!.day_number - 1 - Math.max(0, new Date(Date.UTC(2027, month, 0)).getUTCDate() - dom) : n,
      PageDown: month < 11 ? last + Math.min(dom, new Date(Date.UTC(2027, month + 2, 0)).getUTCDate()) : n,
    } as Record<string, number>)[e.key]
    if (target === undefined) return
    e.preventDefault()
    const next = Math.max(1, Math.min(TOTAL_DAYS, target))
    if (next !== n) { focus.current = true; onMove(next) }
  }

  return (
    <div ref={box} className="-mx-3 overflow-x-clip px-1 pb-1 sm:mx-0 sm:px-0" onKeyDown={key}
      onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation() } }}
      onClick={(e) => { const n = (e.target as HTMLElement).closest<HTMLElement>('[data-day]')?.dataset.day; if (n) onOpen(+n) }}>
      <AnimatePresence mode="popLayout" initial={false} custom={dir}>
        <motion.div key={month} custom={dir}
          variants={{ enter: (d: number) => ({ x: still ? 0 : `${d * 55}%`, opacity: 0 }), show: { x: 0, opacity: 1 }, leave: (d: number) => ({ x: still ? 0 : `${d * -55}%`, opacity: 0 }) }}
          initial="enter" animate="show" exit="leave" transition={{ duration: 0.45, ease: EASE }}
          // Der Griff wird von Hand gestartet, weil die Geste auf den Tagesknöpfen beginnt.
          drag="x" dragListener={false} dragControls={swipe} onPointerDown={(e) => { if (e.pointerType !== 'mouse') swipe.start(e) }} className="touch-pan-y"
          dragDirectionLock dragConstraints={{ left: 0, right: 0 }} dragElastic={0.35}
          onDragStart={() => { dragged.current = true }}
          onDragEnd={(_, i) => {
            setTimeout(() => { dragged.current = false }, 60)
            if (Math.abs(i.offset.x) > 70 || Math.abs(i.velocity.x) > 450) onSwipe(i.offset.x < 0 ? 1 : -1)
          }}>
          <table role="grid" aria-label={`${MONTH_NAMES[month]} 2027`} className="w-full table-fixed border-separate border-spacing-[2px] sm:border-spacing-1.5">
            <thead><tr>{WEEKDAYS.map(([s, l]) => <th key={s} scope="col" abbr={l} className="pb-1 text-[13px] font-medium text-mute">{s}</th>)}</tr></thead>
            <tbody>
              {weeks.map((w, r) => <tr key={r}>{w.map((d, c) => <td key={c} role="gridcell" className="p-0">
                {d && <DayCell d={d} i={r * 7 + c} isToday={d.day_number === today} dim={!!filter && d.status !== filter} tab={d.day_number === active} />}
              </td>)}</tr>)}
            </tbody>
          </table>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
