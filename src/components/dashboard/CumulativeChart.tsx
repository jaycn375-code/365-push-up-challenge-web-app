import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { CalendarDay } from '@/api/types'
import { MONTH_NAMES } from '@/components/calendar/dayInfo'
import { cx } from '@/components/ui'
import { TOTAL_DAYS, pushupsThrough } from '@/lib/challenge'
import { dayLabel, num } from '@/lib/format'

const H = 300, L = 56, R = 14, T = 14, B = 46
const nice = (max: number, count: number) => {
  const raw = max / count, p = 10 ** Math.floor(Math.log10(raw))
  return Math.max(1, [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw && Number.isInteger(s)) ?? 10 * p)
}
const ticks = (max: number, step: number) => Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step)

/** Kumulierte Liegestütze: Soll als gestrichelte Bezugslinie, Ist als Fläche mit Linie. */
export function CumulativeChart({ calendar, through }: { calendar: CalendarDay[]; through: number }) {
  const [full, setFull] = useState(through === 0 || through === TOTAL_DAYS)
  const [sel, setSel] = useState<number | null>(null)
  const [w, setW] = useState(640)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!box.current) return
    const o = new ResizeObserver(([e]) => { if (e) setW(Math.round(e.contentRect.width)) })
    o.observe(box.current)
    return () => o.disconnect()
  }, [])
  const is = useMemo(() => { let sum = 0; return [0, ...calendar.map((d) => (sum += d.status === 'accepted' ? d.target : 0))] }, [calendar])

  const maxDay = full ? TOTAL_DAYS : Math.max(7, through)
  const maxY = pushupsThrough(maxDay)
  const stepY = nice(maxY, 4), top = Math.ceil(maxY / stepY) * stepY
  const x = (d: number) => L + (d / maxDay) * (w - L - R), y = (v: number) => T + (1 - v / top) * (H - T - B)
  const shown = Math.min(through, maxDay)
  const path = (f: (d: number) => number, to: number) => { let s = ''; for (let d = 0; d <= to; d++) s += `${d ? 'L' : 'M'}${x(d).toFixed(1)},${y(f(d)).toFixed(1)}`; return s }
  const ist = path((d) => is[d]!, shown)
  const cur = sel === null ? null : Math.min(sel, maxDay)
  const at = cur ?? (shown || maxDay)

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setSel(Math.max(1, Math.min(maxDay, Math.round(((e.clientX - r.left - L) / (r.width - L - R)) * maxDay))))
  }
  const key = (e: KeyboardEvent) => {
    const n = ({ ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, PageUp: at + 30, PageDown: at - 30, Home: 1, End: maxDay } as Record<string, number>)[e.key]
    if (n === undefined) { if (e.key === 'Escape') setSel(null); return }
    e.preventDefault(); setSel(Math.max(1, Math.min(maxDay, n)))
  }
  const text = (d: number) => `Tag ${d}: Soll ${num(pushupsThrough(d))}${d <= through ? `, akzeptiert ${num(is[d]!)}` : ''}`
  const range = (v: boolean, label: string) => <button type="button" aria-pressed={full === v} onClick={() => { setFull(v); setSel(null) }} className={cx('min-h-11 rounded-lg px-4 text-sm font-semibold transition-colors duration-300', full === v ? 'bg-violet/25 text-ink' : 'text-mute hover:text-ink')}>{label}</button>

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <ul className="flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
          {through > 0 && <li className="flex items-center gap-2.5"><svg width="22" height="8" aria-hidden><path d="M0 4H22" stroke="#8b3dff" strokeWidth="3" /></svg><span className="text-mute">Akzeptiert</span></li>}
          <li className="flex items-center gap-2.5"><svg width="22" height="8" aria-hidden><path d="M0 4H22" stroke="#aaa1bd" strokeWidth="2" strokeDasharray="6 4" /></svg><span className="text-mute">Soll</span></li>
        </ul>
        {through > 0 && through < TOTAL_DAYS && <div role="group" aria-label="Zeitraum" className="flex rounded-xl border border-line p-0.5">{range(false, 'Bis heute')}{range(true, 'Ganzes Jahr')}</div>}
      </div>
      <div ref={box} role="slider" tabIndex={0} aria-label="Kumulierte Liegestütze nach Tag" aria-valuemin={1} aria-valuemax={maxDay} aria-valuenow={at} aria-valuetext={text(at)}
        onKeyDown={key} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setSel((s) => s ?? at) }} onBlur={() => setSel(null)} onPointerDown={point} onPointerMove={point} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setSel(null) }}
        className="relative cursor-crosshair touch-pan-y select-none" style={{ height: H }}>
        <svg width={w} height={H} className="block overflow-visible" aria-hidden>
          <defs><linearGradient id="ist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8b3dff" stopOpacity="0.32" /><stop offset="1" stopColor="#8b3dff" stopOpacity="0.02" /></linearGradient></defs>
          {ticks(top, stepY).map((v) => <g key={v}><path d={`M${L},${y(v)}H${w - R}`} stroke={v ? '#241e33' : '#4a4160'} /><text x={L - 9} y={y(v) + 4.5} textAnchor="end" className="fill-mute text-[13px] tabular-nums">{num(v)}</text></g>)}
          {ticks(maxDay, nice(maxDay, w < 480 ? 4 : 8)).filter(Boolean).map((d) => <text key={d} x={x(d)} y={H - B + 20} textAnchor="middle" className="fill-mute text-[13px] tabular-nums">{d}</text>)}
          <text x={(L + w - R) / 2} y={H - 4} textAnchor="middle" className="fill-mute text-[13px]">Tag der Challenge</text>
          {shown > 0 && <path d={`${ist}L${x(shown)},${y(0)}L${x(0)},${y(0)}Z`} fill="url(#ist)" />}
          <path d={path(pushupsThrough, maxDay)} fill="none" stroke="#aaa1bd" strokeWidth="1.5" strokeDasharray="6 4" />
          {shown > 0 && <><path d={ist} fill="none" stroke="#8b3dff" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" /><circle cx={x(shown)} cy={y(is[shown]!)} r="5" fill="#fff" stroke="#0f0d15" strokeWidth="2" /></>}
          {cur !== null && <><path d={`M${x(cur)},${T}V${H - B}`} stroke="#b98aff" /><circle cx={x(cur)} cy={y(pushupsThrough(cur))} r="4.5" fill="#aaa1bd" stroke="#0f0d15" strokeWidth="2" />{cur <= through && <circle cx={x(cur)} cy={y(is[cur]!)} r="4.5" fill="#8b3dff" stroke="#0f0d15" strokeWidth="2" />}</>}
        </svg>
        {cur !== null && (
          <div className="pointer-events-none absolute top-0 w-[184px] rounded-xl border border-lilac/30 bg-raise px-3.5 py-2.5 text-sm shadow-2xl" style={{ left: Math.max(0, Math.min(w - 184, x(cur) > w / 2 ? x(cur) - 198 : x(cur) + 14)) }}>
            <p className="mb-1 text-[13px] text-mute">Tag {cur}, {dayLabel(calendar[cur - 1]!.day, { day: 'numeric', month: 'short' })}</p>
            {cur <= through && <p className="flex items-center gap-2"><i className="h-[3px] w-3.5 bg-violet" /><strong className="tabular-nums">{num(is[cur]!)}</strong><span className="text-mute">akzeptiert</span></p>}
            <p className="flex items-center gap-2"><i className="w-3.5 border-t-2 border-dashed border-mute" /><strong className="tabular-nums">{num(pushupsThrough(cur))}</strong><span className="text-mute">Soll</span></p>
          </div>)}
      </div>
      <details className="mt-3 text-[15px]">
        <summary className="w-fit cursor-pointer py-2.5 font-medium text-mute hover:text-ink">Werte als Tabelle</summary>
        <table className="mt-1 w-full max-w-md tabular-nums">
          <thead><tr className="text-left text-sm text-mute"><th className="py-2 font-medium">Stand Monatsende</th><th className="text-right font-medium">Soll</th><th className="text-right font-medium">Akzeptiert</th></tr></thead>
          <tbody>{calendar.filter((d, i) => calendar[i + 1]?.day.slice(5, 7) !== d.day.slice(5, 7)).map((d, i, a) => {
            const begun = (a[i - 1]?.day_number ?? 0) < through
            return <tr key={d.day} className="border-t border-white/8"><th scope="row" className="py-2 text-left font-normal">{MONTH_NAMES[i]}</th><td className="text-right">{num(pushupsThrough(d.day_number))}</td><td className="text-right">{begun ? num(is[Math.min(through, d.day_number)]!) : <span className="text-mute">offen</span>}</td></tr>
          })}</tbody>
        </table>
      </details>
    </>
  )
}
