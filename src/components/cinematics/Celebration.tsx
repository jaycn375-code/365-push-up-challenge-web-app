import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Arena } from '@/components/cinematics/Arena'
import { Button, CountUp, EASE } from '@/components/ui'
import { TOTAL_DAYS, TOTAL_PUSHUPS } from '@/lib/challenge'
import { num } from '@/lib/format'
import { sound } from '@/lib/sound'
import { useApp } from '@/state/app'

/** success: Nachweis eingereicht · milestone: value = Anzahl akzeptierter Tage · finale: Tag 365 */
export interface Celebration { kind: 'success' | 'milestone' | 'finale'; value: number; text?: string }
type Item = Celebration & { id: number }
const Ctx = createContext<(c: Celebration) => void>(() => {})
export const useCelebrate = () => useContext(Ctx)

const HOLD = { success: 2100, milestone: 4200 }
const FULL = 'fixed inset-0 z-65'
const sentence = (c: Celebration) => c.text ?? (c.kind === 'success' ? 'Nachweis eingereicht' : c.kind === 'milestone' ? `${num(c.value)} akzeptierte Tage` : 'Das Jahr ist voll')

/** Funken, die einmal von der Pfeilerspitze wegfliegen. */
function Sparks({ n, reach, delay }: { n: number; reach: number; delay: number }) {
  return <>{Array.from({ length: n }, (_, i) => {
    const a = -Math.PI * (0.08 + (0.84 * ((i * 0.618) % 1))), r = reach * (0.45 + ((i * 0.37) % 1) * 0.55)
    return <motion.i key={i} className="absolute left-1/2 top-0 size-1 rounded-full bg-frost" initial={{ x: 0, y: 0, opacity: 0 }} animate={{ x: Math.cos(a) * r, y: [0, Math.sin(a) * r, Math.sin(a) * r * 0.7], opacity: [0, 1, 0] }} transition={{ duration: 1.3, delay: delay + (i % 5) * 0.03, ease: 'easeOut' }} />
  })}</>
}

function Success({ item }: { item: Item }) {
  const still = useReducedMotion()
  return (
    <motion.div className={`${FULL} pointer-events-none grid place-items-center`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
      <div className="absolute inset-0 bg-[radial-gradient(22rem_26rem_at_50%_50%,rgb(7_6_11/0.97)_35%,rgb(7_6_11/0.7)_65%,transparent)]" />
      <div className="relative flex flex-col items-center">
        <div className="relative flex h-56 flex-col items-center justify-end">
          {!still && <motion.span className="absolute bottom-0 h-56 w-72 bg-[radial-gradient(50%_50%_at_50%_100%,rgb(139_61_255/0.75),transparent)]" initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: [0, 1, 0.35], scale: 1.25 }} transition={{ duration: 0.9, delay: 0.3 }} />}
          <div className="relative">
            {!still && <Sparks n={12} reach={120} delay={0.45} />}
            <motion.span className="relative mb-3 grid size-14 place-items-center rounded-full bg-white text-void" initial={still ? false : { scale: 0, y: 90 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 19, delay: 0.18 }}><Check className="size-8" strokeWidth={3} /></motion.span>
          </div>
          <motion.span className="h-32 w-7 origin-bottom border-t-[3px] border-white bg-linear-to-b from-violet to-violet/20" initial={still ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.65, ease: EASE }} />
        </div>
        <motion.p className="display mt-5 max-w-xs px-4 text-center text-2xl" initial={still ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.35, ease: EASE }}>{sentence(item)}</motion.p>
      </div>
    </motion.div>
  )
}

const STAIRS = Array.from({ length: 41 }, (_, i) => i)
function Milestone({ item, onClose }: { item: Item; onClose: () => void }) {
  const still = useReducedMotion()
  return (
    <motion.div className={`${FULL} grid cursor-pointer place-items-center overflow-hidden bg-void/97`} onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
      {/* Die Pfeiler laufen auf die Mitte zu, der höchste trägt die Zahl. */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 flex h-[46%] items-end justify-center gap-[0.55vw]">
        {STAIRS.map((i) => { const d = Math.abs(i - 20) / 20; return <motion.i key={i} className={`w-[1.4vw] origin-bottom border-t-2 border-white ${i === 20 ? 'bg-white' : 'bg-violet'}`} style={{ height: `${100 - d * 82}%`, opacity: 1 - d * 0.7 }} initial={still ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.9, delay: 0.1 + d * 0.5, ease: EASE }} /> })}
      </div>
      {!still && <motion.div aria-hidden className="absolute inset-0 bg-[radial-gradient(60%_45%_at_50%_55%,rgb(139_61_255/0.55),transparent)]" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0.45] }} transition={{ duration: 1.5, delay: 0.55 }} />}
      <div className="relative -mt-[34svh] px-6 text-center">
        {!still && <div aria-hidden className="absolute left-1/2 top-1/2"><Sparks n={24} reach={280} delay={0.8} /></div>}
        <motion.p className="figure text-[clamp(7rem,34vw,17rem)] text-white [text-shadow:0_0_60px_rgb(139_61_255/0.8)]" initial={still ? false : { opacity: 0, scale: 1.5, filter: 'blur(24px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} transition={{ duration: 0.8, delay: 0.25, ease: EASE }}>{num(item.value)}</motion.p>
        <motion.p className="display mt-1 text-2xl sm:text-4xl" initial={still ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.7, ease: EASE }}>{sentence(item)}</motion.p>
      </div>
      <button type="button" onClick={onClose} aria-label="Schließen" className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] grid size-12 place-items-center rounded-xl text-frost hover:bg-white/10"><X className="size-6" aria-hidden /></button>
    </motion.div>
  )
}

function Finale({ item, onClose }: { item: Item; onClose: () => void }) {
  const { progress } = useApp()
  const still = useReducedMotion()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    box.current?.focus()
    // Der einzige Bedienpunkt ist „Schließen“: Tab bleibt dort.
    const key = (e: KeyboardEvent) => { if (e.key === 'Tab') { e.preventDefault(); box.current?.querySelector('button')?.focus() } }
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = overflow; before?.focus?.() }
  }, [])
  const show = (delay: number) => ({ initial: still ? false as const : { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.9, delay, ease: EASE } })
  return (
    <motion.div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="finale-titel" className={`${FULL} overflow-y-auto bg-void outline-none`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7 }}>
      <div aria-hidden className="fixed inset-0"><Arena className="absolute inset-0 size-full" today={TOTAL_DAYS} turn={0.35} tilt={0.34} rise={0.36} radius={0.46} center={[0.5, 0.7]} embers={90} delay={0.3} />
        {!still && <motion.div className="absolute inset-0 bg-[radial-gradient(70%_50%_at_50%_70%,rgb(233_220_255/0.55),rgb(139_61_255/0.4)_40%,transparent)]" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0] }} transition={{ duration: 2, delay: 2.2, times: [0, 0.25, 1] }} />}
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(7_6_11/0.75),transparent_50%,rgb(7_6_11/0.8))]" />
      </div>
      <div className="wrap relative flex min-h-dvh flex-col justify-between gap-10 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-14 text-center sm:pt-20">
        <div>
          <motion.h2 id="finale-titel" className="display text-[clamp(2.8rem,12vw,8rem)]" {...show(0.5)}>{sentence(item)}</motion.h2>
          <motion.dl className="mt-8 flex flex-wrap justify-center gap-x-14 gap-y-5" {...show(1.3)}>
            <div><dd className="figure text-5xl sm:text-7xl"><CountUp value={TOTAL_DAYS} /></dd><dt className="mt-1 text-frost">Tage</dt></div>
            <div><dd className="figure text-5xl sm:text-7xl"><CountUp value={TOTAL_PUSHUPS} /></dd><dt className="mt-1 text-frost">Liegestütze volles Ziel</dt></div>
          </motion.dl>
        </div>
        <motion.div {...show(2.2)}>
          {progress && <p className="mx-auto mb-6 max-w-md text-lg [text-shadow:0_0_14px_#07060b]">Von dir akzeptiert: {num(progress.acceptedDays)} {progress.acceptedDays === 1 ? 'Tag' : 'Tage'} mit {num(progress.acceptedPushups)} {progress.acceptedPushups === 1 ? 'Liegestütz' : 'Liegestützen'}.</p>}
          <Button onClick={onClose} className="min-w-52">Schließen</Button>
        </motion.div>
      </div>
    </motion.div>
  )
}

export function CelebrationProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<Item[]>([])
  const seq = useRef(0)
  const celebrate = useCallback((c: Celebration) => {
    const id = ++seq.current
    // Doppelte Auslösung (z. B. StrictMode) nicht zweimal feiern.
    setQueue((q) => (q.some((x) => x.kind === c.kind && x.value === c.value) ? q : [...q, { ...c, id }]))
  }, [])
  const item = queue[0]
  const id = item?.id, kind = item?.kind
  const close = useCallback(() => setQueue((q) => (q[0]?.id === id ? q.slice(1) : q)), [id])
  useEffect(() => {
    if (!kind) return
    sound.play(kind === 'success' ? 'success' : 'milestone')
    const t = kind === 'finale' ? 0 : window.setTimeout(close, HOLD[kind])
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && kind !== 'success') { e.stopPropagation(); close() } }
    document.addEventListener('keydown', key, true)
    return () => { clearTimeout(t); document.removeEventListener('keydown', key, true) }
  }, [id, kind, close])
  return (
    <Ctx.Provider value={celebrate}>
      {children}
      {createPortal(<>
        <div role="status" className="sr-only">{item && item.kind !== 'finale' ? (item.kind === 'milestone' ? `Meilenstein: ${num(item.value)} Tage. ${item.text ?? ''}` : sentence(item)) : ''}</div>
        <AnimatePresence mode="wait">
          {item?.kind === 'success' && <Success key={item.id} item={item} />}
          {item?.kind === 'milestone' && <Milestone key={item.id} item={item} onClose={close} />}
          {item?.kind === 'finale' && <Finale key={item.id} item={item} onClose={close} />}
        </AnimatePresence>
      </>, document.body)}
    </Ctx.Provider>
  )
}
