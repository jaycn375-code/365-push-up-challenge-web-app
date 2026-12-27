import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { memo, useEffect, useRef, useState } from 'react'
import { EASE, cx } from '@/components/ui'
import { remaining } from '@/lib/challenge'

/** Eine Ziffer hinter einem Sichtfenster: die neue schiebt die alte nach oben hinaus. */
const Digit = memo(function Digit({ value }: { value: string }) {
  const still = useReducedMotion()
  return (
    <span className="relative inline-block h-[1em] w-[0.62em] overflow-hidden text-center">
      {still ? value : (
        <AnimatePresence initial={false}>
          <motion.span key={value} className="absolute inset-0" initial={{ y: '105%' }} animate={{ y: '0%' }} exit={{ y: '-105%' }} transition={{ duration: 0.42, ease: EASE }}>{value}</motion.span>
        </AnimatePresence>
      )}
    </span>
  )
})

const Unit = memo(function Unit({ value, one, many, first }: { value: number; one: string; many: string; first: boolean }) {
  return (
    <div className={cx('flex-1 sm:flex-none', !first && 'border-l border-white/18 pl-3 sm:pl-7')}>
      <div className="figure whitespace-nowrap text-[length:var(--digit)] text-white">{[...String(value).padStart(2, '0')].map((c, i, a) => <Digit key={a.length - i} value={c} />)}</div>
      <div className="mt-1.5 text-[13px] font-medium text-frost sm:text-[15px]">{value === 1 ? one : many}</div>
    </div>
  )
})

interface Props {
  target: number
  now: () => number
  /** Vorlesbarer Rahmen, z. B. „bis zum Start“. */
  until: string
  days?: boolean
  onDone: () => void
  className?: string
}
/** Taktet auf den Sekundenwechsel der Serverzeit. Nur geänderte Ziffern rendern neu. */
export function Countdown({ target, now, until, days = true, onDone, className }: Props) {
  const [left, setLeft] = useState(() => remaining(now(), target))
  const done = useRef(onDone); done.current = onDone
  useEffect(() => {
    let t = 0, tries = 0
    const tick = () => {
      const at = now(), r = remaining(at, target)
      setLeft(r)
      if (r.done) {
        // Der Server entscheidet über den neuen Tag; bis er ihn meldet, in wachsenden Abständen nachfragen.
        done.current()
        if (tries++ < 8) t = window.setTimeout(tick, 1500 * tries)
        return
      }
      t = window.setTimeout(tick, (((target - at) % 1000) + 1000) % 1000 || 1000)
    }
    tick()
    const back = () => { if (!document.hidden) { clearTimeout(t); tick() } }
    document.addEventListener('visibilitychange', back)
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', back) }
  }, [target, now])

  const short = !left.days && !left.hours && !left.minutes
  const say = short ? 'weniger als eine Minute' : [days && `${left.days} ${left.days === 1 ? 'Tag' : 'Tage'}`, `${left.hours} ${left.hours === 1 ? 'Stunde' : 'Stunden'}`, `${left.minutes} ${left.minutes === 1 ? 'Minute' : 'Minuten'}`].filter(Boolean).join(', ')
  return (
    <div role="timer" aria-live="off" className={className}>
      <span className="sr-only">{left.done ? `Die Zeit ${until} ist abgelaufen.` : `Noch ${say} ${until}`}</span>
      <div aria-hidden className="flex gap-3 sm:gap-7">
        {days && <Unit value={left.days} one="Tag" many="Tage" first />}
        <Unit value={left.hours} one="Stunde" many="Stunden" first={!days} />
        <Unit value={left.minutes} one="Minute" many="Minuten" first={false} />
        <Unit value={left.seconds} one="Sekunde" many="Sekunden" first={false} />
      </div>
    </div>
  )
}
