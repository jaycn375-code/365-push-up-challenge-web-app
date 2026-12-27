import { memo, useEffect, useRef } from 'react'
import type { CalendarDay, DayStatus } from '@/api/types'
import { cx } from '@/components/ui'
import { STATUS_LABEL, TOTAL_DAYS } from '@/lib/challenge'
import { MONTH_NAMES, PILLAR } from './dayInfo'

interface ItemProps { index: number; days: CalendarDay[]; current: boolean; today: number; filter: DayStatus | null; onSelect: (m: number) => void }

const MonthItem = memo(function MonthItem({ index, days, current, today, filter, onSelect }: ItemProps) {
  const hits = filter ? days.filter((d) => d.status === filter).length : 0
  const hasToday = days.some((d) => d.day_number === today)
  return (
    <button type="button" aria-pressed={current} onClick={() => onSelect(index)}
      aria-label={`${MONTH_NAMES[index]}${hasToday ? ', aktueller Monat' : ''}${filter ? `, ${hits} mal ${STATUS_LABEL[filter]}` : ''}`}
      className={cx('group relative flex w-[72px] shrink-0 flex-col justify-end rounded-xl px-1 pb-2 pt-3 transition-colors duration-300 lg:w-auto lg:flex-1', current ? 'bg-violet/18' : 'hover:bg-white/5')}>
      <svg viewBox={`0 0 ${days.length * 4} 100`} preserveAspectRatio="none" className="cal-ramp h-24 w-full sm:h-32 lg:h-40" style={{ '--i': index } as React.CSSProperties} aria-hidden>
        {days.map((d, i) => {
          const h = Math.max(2.5, (d.day_number / TOTAL_DAYS) * 100), now = d.day_number === today, c = PILLAR[d.status]
          return (
            <g key={d.day} opacity={filter && d.status !== filter ? 0.16 : 1}>
              <rect x={i * 4} y={100 - h} width={now ? 4 : 2.7} height={h} fill={now ? '#fff' : c.body} />
              <rect x={i * 4} y={100 - h} width={now ? 4 : 2.7} height={1.6} fill={now ? '#fff' : c.cap} />
            </g>)
        })}
      </svg>
      <span className={cx('mt-2 flex items-baseline justify-center gap-1.5 text-sm font-semibold', current ? 'text-ink' : 'text-mute group-hover:text-ink')}>
        {MONTH_NAMES[index]!.slice(0, 3)}{filter && <span className={cx('figure text-[13px]', hits ? 'text-lilac' : 'text-faint')}>{hits}</span>}
      </span>
      {current && <span className="absolute inset-x-3 bottom-0 h-[3px] rounded-full bg-violet" aria-hidden />}
    </button>
  )
})

/** Das Jahr als Rampe und zugleich Monatswahl. Am Handy seitlich scrollbar. */
export function YearRamp({ months, month, today, filter, onSelect }: { months: CalendarDay[][]; month: number; today: number; filter: DayStatus | null; onSelect: (m: number) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const first = useRef(true)
  useEffect(() => {
    const b = box.current, el = b?.children[month] as HTMLElement | undefined
    if (b && el) b.scrollTo({ left: el.offsetLeft - (b.clientWidth - el.offsetWidth) / 2, behavior: first.current ? 'auto' : 'smooth' })
    first.current = false
  }, [month])
  return (
    <div ref={box} role="group" aria-label="Monat wählen" className="no-bar relative -mx-[18px] flex overflow-x-auto px-[18px] py-1 lg:mx-0 lg:px-0">
      {months.map((days, i) => <MonthItem key={i} index={i} days={days} current={i === month} today={today} filter={filter} onSelect={onSelect} />)}
    </div>
  )
}
