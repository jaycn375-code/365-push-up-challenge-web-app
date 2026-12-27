import { MONTH_NAMES, byMonth } from '@/components/calendar/dayInfo'
import type { CalendarDay } from '@/api/types'

/** Akzeptierte Tage je Monat für die Jahresbilanz. */
export function MonthBalance({ calendar }: { calendar: CalendarDay[] }) {
  return (
    <>
    <p className="mb-5 text-[15px] text-mute">Rote Felder: abgelehnt oder mit Strafe gebucht. Graue Felder: nicht akzeptiert.</p>
    <ul className="space-y-2.5">
      {byMonth(calendar).map((days, i) => {
        const ok = days.filter((d) => d.status === 'accepted').length
        return (
          <li key={i} className="grid grid-cols-[5.6rem_1fr_3.6rem] items-center gap-3 text-[15px]">
            <span className="text-mute">{MONTH_NAMES[i]}</span>
            <span aria-hidden className="flex h-4 gap-[2px]">{days.map((d) => <i key={d.day} className="flex-1 rounded-[1px]" style={{ background: d.status === 'accepted' ? '#8b3dff' : d.status === 'penalty' || d.status === 'rejected' ? '#ff6b81' : '#322b44' }} />)}</span>
            <span className="text-right tabular-nums">{ok}<span className="text-mute"><span aria-hidden>/</span><span className="sr-only"> von </span>{days.length}</span></span>
          </li>)
      })}
    </ul>
    </>
  )
}
