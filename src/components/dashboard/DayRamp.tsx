import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { CalendarDay } from '@/api/types'
import { PILLAR, pushups } from '@/components/calendar/dayInfo'
import { Button, STATUS_STYLE, StatusBadge, cx } from '@/components/ui'
import { STATUS_LABEL } from '@/lib/challenge'
import { dayLabel } from '@/lib/format'

/** Pfeiler für einen Ausschnitt von Tagen. Überfahren, Antippen oder Pfeiltasten wählen einen Tag. */
export function DayRamp({ days, today, onOpen }: { days: CalendarDay[]; today: number; onOpen: (n: number) => void }) {
  const end = days.at(-1)!.day_number, first = days[0]!.day_number
  const [sel, setSel] = useState(today || first)
  useEffect(() => setSel(today || first), [today, first])
  const box = useRef<HTMLDivElement>(null)
  const d = days.find((x) => x.day_number === sel) ?? days.at(-1)!
  const key = (e: KeyboardEvent) => {
    const n = ({ ArrowLeft: sel - 1, ArrowRight: sel + 1, Home: first, End: end } as Record<string, number>)[e.key]
    if (n === undefined) return
    e.preventDefault()
    const next = Math.max(first, Math.min(end, n))
    setSel(next); box.current?.querySelector<HTMLElement>(`[data-n="${next}"]`)?.focus()
  }
  const hover = (e: PointerEvent) => { const n = (e.target as HTMLElement).closest<HTMLElement>('[data-n]')?.dataset.n; if (n) setSel(+n) }
  return (
    <>
      <div className="flex min-h-[84px] flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="min-w-[190px] flex-1"><p className="font-semibold">{pushups(d.target)}</p><p className="text-sm text-mute">{dayLabel(d.day)}, Tag {d.day_number}</p></div>
        <div className="flex items-center"><StatusBadge status={d.status} /><Button variant="quiet" className="min-h-11 px-3 py-1" aria-label={`Details zu Tag ${d.day_number}`} onClick={() => onOpen(d.day_number)}>Details</Button></div>
      </div>
      <div ref={box} role="group" aria-label="Tage, mit Pfeiltasten wählbar" onKeyDown={key} onPointerOver={hover} className="mt-3 flex border-b border-line">
        {days.map((x, i) => {
          const on = x.day_number === d.day_number, now = x.day_number === today, Icon = STATUS_STYLE[x.status].icon, p = PILLAR[x.status]
          return (
            <button key={x.day} type="button" data-n={x.day_number} tabIndex={on ? 0 : -1} aria-pressed={on} onFocus={() => setSel(x.day_number)} onClick={() => setSel(x.day_number)}
              aria-label={`Tag ${x.day_number}, ${pushups(x.target)}, ${STATUS_LABEL[x.status]}`} className="group flex h-[220px] flex-1 flex-col items-center justify-end gap-1.5 rounded-t-lg px-px">
              <Icon className={cx('size-3.5 sm:size-4', STATUS_STYLE[x.status].text)} strokeWidth={2.6} aria-hidden />
              <span aria-hidden className={cx('cal-ramp w-full max-w-6 rounded-t-[4px] border-t-[3px] transition-[filter] duration-200', on ? 'brightness-125' : !now && 'brightness-[0.72]')}
                style={{ '--i': i, height: `${Math.max(3, (x.target / end) * 150)}px`, background: now ? '#fff' : `linear-gradient(180deg, ${p.body}, color-mix(in srgb, ${p.body} 45%, #0f0d15))`, borderColor: now ? '#fff' : p.cap } as React.CSSProperties} />
              <span className={cx('figure whitespace-nowrap pb-1.5 text-[13px] sm:text-sm', end > 99 && (end - x.day_number) % 3 !== 0 && 'invisible sm:visible', on ? 'text-ink' : 'text-mute')}>{x.day_number}</span>
            </button>)
        })}
      </div>
    </>
  )
}
