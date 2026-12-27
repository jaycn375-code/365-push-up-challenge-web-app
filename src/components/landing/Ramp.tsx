import { animate, useInView, useReducedMotion } from 'framer-motion'
import { Minus, Plus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { cx } from '@/components/ui'
import { dateOfDay, pushupsThrough, TOTAL_DAYS } from '@/lib/challenge'
import { dayLabel, num } from '@/lib/format'
import { useApp } from '@/state/app'

const count = (n: number) => (n === 1 ? '1 Liegestütz' : `${num(n)} Liegestütze`)
const STEP = 'grid size-12 place-items-center rounded-xl border border-lilac/30 bg-white/4 transition-colors hover:border-lilac/70 hover:bg-violet/15 disabled:opacity-40'

/** Das Jahr als Rampe zum Anfassen: ziehen, tippen oder Pfeiltasten. */
export function Ramp() {
  const { clock } = useApp()
  const still = useReducedMotion()
  const box = useRef<HTMLDivElement>(null)
  const seen = useInView(box, { once: true, amount: 0.45 })
  const [day, setDay] = useState(1)
  const touched = useRef(false)
  const goal = clock?.phase === 'active' ? clock.day_number : clock?.phase === 'finished' ? TOTAL_DAYS : 100
  const thin = useMemo(() => matchMedia('(max-width: 700px)').matches, [])
  const bars = useMemo(() => {
    const s = thin ? 4 : 1
    let d = ''
    for (let i = 0; i < TOTAL_DAYS; i += s) { const h = 1.5 + ((i + s) / TOTAL_DAYS) * 98.5; d += `M${i} 100V${100 - h}h${s * 0.56}V100z` }
    return d
  }, [thin])

  // Fährt beim ersten Ansehen von selbst hoch, bis jemand übernimmt.
  useEffect(() => {
    if (!seen || touched.current) return
    if (still) { setDay(goal); return }
    const c = animate(1, goal, { duration: 2, ease: [0.4, 0, 0.1, 1], onUpdate: (v) => { if (!touched.current) setDay(Math.round(v)) } })
    return () => c.stop()
  }, [seen, still, goal])

  const set = (n: number) => { touched.current = true; setDay(Math.max(1, Math.min(TOTAL_DAYS, Math.round(n)))) }
  const point = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); set(((e.clientX - r.left) / r.width) * TOTAL_DAYS + 0.5) }
  const x = ((day - 0.5) / TOTAL_DAYS) * 100, top = 1.5 + (day / TOTAL_DAYS) * 98.5
  return (
    <section aria-labelledby="rampe" className="relative overflow-hidden pt-20 sm:pt-32">
      <div className="wrap">
        <h2 id="rampe" className="display max-w-3xl text-[clamp(2.2rem,7vw,4.6rem)]">Am ersten Tag eine. Am letzten 365.</h2>
        <p className="mt-5 max-w-xl text-mute sm:text-lg">Die Tagesnummer ist dein Ziel. Zieh über die Rampe und sieh nach, was an welchem Tag ansteht.</p>
        <div className="mt-10 flex flex-wrap items-end justify-between gap-x-10 gap-y-6 sm:mt-14">
          <div>
            <p className="text-lg text-frost">Tag {day}, {dayLabel(dateOfDay(day))}</p>
            <p className="mt-2 flex items-baseline gap-3"><span className="figure text-[clamp(4.6rem,20vw,9rem)] leading-[0.85] text-white">{day}</span><span className="text-lg text-mute sm:text-xl">{day === 1 ? 'Liegestütz' : 'Liegestütze'}</span></p>
          </div>
          <div className="flex basis-full items-end justify-between gap-6 sm:basis-auto">
            <div className="sm:text-right"><p className="text-mute">Bis dahin insgesamt</p><p className="figure mt-1 text-4xl text-lilac sm:text-5xl">{num(pushupsThrough(day))}</p></div>
            <div className="flex gap-2">
              <button type="button" aria-label="Ein Tag zurück" disabled={day === 1} onClick={() => set(day - 1)} className={STEP}><Minus className="size-5" aria-hidden /></button>
              <button type="button" aria-label="Ein Tag weiter" disabled={day === TOTAL_DAYS} onClick={() => set(day + 1)} className={STEP}><Plus className="size-5" aria-hidden /></button>
            </div>
          </div>
        </div>
      </div>
      <div ref={box} className="group relative mx-auto mt-6 h-[34svh] max-h-96 min-h-52 max-w-[1800px] cursor-ew-resize touch-pan-y select-none px-0"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); point(e) }} onPointerMove={(e) => { if (e.buttons || e.pointerType === 'touch') point(e) }}>
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-[radial-gradient(60%_100%_at_75%_100%,rgb(139_61_255/0.3),transparent)]" />
        <svg aria-hidden viewBox="0 0 365 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
          <clipPath id="rampe-bis"><rect x="0" y="0" width={day} height="100" /></clipPath>
          <path d={bars} fill="#3a2f55" /><path d={bars} fill="#8b3dff" clipPath="url(#rampe-bis)" />
        </svg>
        <div aria-hidden className="pointer-events-none absolute bottom-0 w-[3px] -translate-x-1/2 bg-white shadow-[0_0_26px_5px_rgb(185_138_255/0.9)]" style={{ left: `${x}%`, height: `${top}%` }}>
          <span className="absolute -top-2 left-1/2 size-4 -translate-x-1/2 rounded-full bg-white" />
        </div>
        <input type="range" min={1} max={TOTAL_DAYS} value={day} onChange={(e) => set(+e.target.value)} aria-label="Tag der Challenge" aria-valuetext={`Tag ${day}, ${dayLabel(dateOfDay(day))}: ${count(day)}, bis dahin ${num(pushupsThrough(day))}`}
          className={cx('pointer-events-none absolute inset-1 opacity-0', 'peer')} />
        <span aria-hidden className="pointer-events-none absolute inset-1 rounded-lg border-2 border-lilac opacity-0 peer-focus-visible:opacity-100" />
      </div>
    </section>
  )
}
