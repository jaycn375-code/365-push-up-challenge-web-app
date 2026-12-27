import { AnimatePresence, animate, motion, useInView, useMotionValue, useReducedMotion, useTransform } from 'framer-motion'
import { AlertTriangle, Check, Circle, CircleDashed, Clock3, Coins, Eye, LoaderCircle, X, type LucideIcon } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import type { DayStatus } from '@/api/types'
import { STATUS_LABEL } from '@/lib/challenge'
import { num } from '@/lib/format'
import { sound } from '@/lib/sound'

export const EASE = [0.16, 1, 0.3, 1] as const
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/* ---------- Schaltflächen ---------- */
type Variant = 'primary' | 'ghost' | 'quiet' | 'danger'
const VARIANT: Record<Variant, string> = {
  primary: 'bg-violet text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_10px_34px_-10px_rgb(139_61_255/0.9)] hover:bg-[#9a55ff] hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.45),0_12px_46px_-6px_rgb(139_61_255/1)]',
  ghost: 'border border-lilac/30 bg-white/4 text-ink hover:border-lilac/70 hover:bg-violet/15',
  quiet: 'text-mute hover:bg-white/6 hover:text-ink',
  danger: 'border border-stop/40 bg-stop/10 text-stop hover:bg-stop/20',
}
const btn = (v: Variant, className?: string) =>
  cx('group/btn relative inline-flex min-h-12 select-none items-center justify-center gap-2.5 overflow-hidden rounded-xl px-6 py-3 text-[15px] font-semibold transition-[background,box-shadow,border-color,transform,color] duration-300 ease-cine active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45', VARIANT[v], className)
const Shine = () => <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -translate-x-[160%] -skew-x-12 bg-linear-to-r from-transparent via-white/35 to-transparent group-hover/btn:animate-[sweep_0.9s_var(--ease-cine)]" />

export function Button({ variant = 'primary', busy, className, children, onClick, type = 'button', disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button type={type} disabled={disabled || busy} aria-busy={busy || undefined} className={btn(variant, className)} onClick={(e) => { sound.play('click'); onClick?.(e) }} {...rest}>
      {variant === 'primary' && <Shine />}
      {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
}
export function LinkButton({ variant = 'primary', to, className, children }: { variant?: Variant; to: string; className?: string; children: ReactNode }) {
  return <Link to={to} className={btn(variant, className)} onClick={() => sound.play('click')}>{variant === 'primary' && <Shine />}{children}</Link>
}

/* ---------- Flächen & Bewegung ---------- */
export function Panel({ className, children, as: Tag = 'section', ...rest }: { className?: string; children: ReactNode; as?: 'section' | 'div' | 'article' | 'li' } & Record<`aria-${string}`, string | undefined>) {
  return <Tag className={cx('glass p-5 sm:p-7', className)} {...rest}>{children}</Tag>
}

/** Blendet Inhalte beim Scrollen ein: Unschärfe → scharf. Inhalt steht immer im DOM. */
export function Reveal({ children, delay = 0, y = 28, className }: { children: ReactNode; delay?: number; y?: number; className?: string }) {
  const still = useReducedMotion()
  return (
    <motion.div className={className} initial={still ? false : { opacity: 0, y, filter: 'blur(10px)' }} whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }} viewport={{ once: true, margin: '0px 0px -8% 0px' }} transition={{ duration: 0.9, delay, ease: EASE }}>
      {children}
    </motion.div>
  )
}

/** Zählt animiert auf den Wert. Screenreader hören nur den Endwert. */
export function CountUp({ value, format = num, className }: { value: number; format?: (n: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const seen = useInView(ref, { once: true })
  const still = useReducedMotion()
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => format(Math.round(v)))
  useEffect(() => {
    if (!seen) return
    if (still) { mv.set(value); return }
    const c = animate(mv, value, { duration: 1.3, ease: EASE })
    return () => c.stop()
  }, [seen, value, still, mv])
  return <span ref={ref} className={className}><motion.span aria-hidden>{text}</motion.span><span className="sr-only">{format(value)}</span></span>
}

export function ProgressBar({ value, label, className }: { value: number; label: string; className?: string }) {
  const v = Math.max(0, Math.min(1, value))
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} className={cx('h-2.5 overflow-hidden rounded-full bg-white/8', className)}>
      <motion.div className="relative h-full origin-left rounded-full bg-linear-to-r from-violet to-lilac" initial={{ scaleX: 0 }} animate={{ scaleX: v }} transition={{ duration: 1.2, ease: EASE }} />
    </div>
  )
}

/* ---------- Status ---------- */
export const STATUS_STYLE: Record<DayStatus, { icon: LucideIcon; text: string; chip: string; dot: string }> = {
  not_started: { icon: CircleDashed, text: 'text-faint', chip: 'border-line bg-white/3 text-mute', dot: '#4a4160' },
  open: { icon: Circle, text: 'text-ink', chip: 'border-white/50 bg-white/10 text-ink', dot: '#ffffff' },
  submitted: { icon: Clock3, text: 'text-lilac', chip: 'border-lilac/50 bg-violet/20 text-frost', dot: '#b98aff' },
  in_review: { icon: Eye, text: 'text-wait', chip: 'border-wait/45 bg-wait/12 text-wait', dot: '#ffc861' },
  accepted: { icon: Check, text: 'text-go', chip: 'border-go/45 bg-go/12 text-go', dot: '#6ff2c0' },
  rejected: { icon: X, text: 'text-stop', chip: 'border-stop/50 bg-stop/12 text-stop', dot: '#ff6b81' },
  penalty: { icon: Coins, text: 'text-stop', chip: 'border-stop/60 bg-stop/20 text-stop', dot: '#ff6b81' },
}
export function StatusBadge({ status, className }: { status: DayStatus; className?: string }) {
  const s = STATUS_STYLE[status], Icon = s.icon
  return <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-[13px] font-semibold', s.chip, className)}><Icon className="size-3.5 shrink-0" aria-hidden />{STATUS_LABEL[status]}</span>
}

/* ---------- Formular ---------- */
export function Field({ label, hint, error, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  const auto = useId(), id = rest.id ?? auto
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-mute">{label}</label>
      <input {...rest} id={id} aria-invalid={!!error || undefined} aria-describedby={error || hint ? `${id}-h` : undefined}
        className="h-13 w-full rounded-xl border border-line bg-black/40 px-4 text-base text-ink outline-none transition-[border-color,box-shadow] duration-300 placeholder:text-faint focus:border-lilac focus:shadow-[0_0_0_4px_rgb(139_61_255/0.22)] aria-invalid:border-stop" />
      {(error || hint) && <p id={`${id}-h`} className={cx('mt-1.5 text-sm', error ? 'text-stop' : 'text-faint')}>{error ?? hint}</p>}
    </div>
  )
}

/* ---------- Zustände ---------- */
export function Notice({ tone = 'info', children, action }: { tone?: 'info' | 'error' | 'success'; children: ReactNode; action?: ReactNode }) {
  const c = tone === 'error' ? 'border-stop/40 bg-stop/10' : tone === 'success' ? 'border-go/40 bg-go/10' : 'border-lilac/25 bg-violet/10'
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 text-[15px]', c)}>
      {tone === 'error' && <AlertTriangle className="size-5 shrink-0 text-stop" aria-hidden />}{tone === 'success' && <Check className="size-5 shrink-0 text-go" aria-hidden />}
      <div className="flex-1 basis-56">{children}</div>{action}
    </div>
  )
}
/** Ladeanzeige: fünf Pfeiler, jeder eine Stufe höher. */
export function Loader({ label = 'Wird geladen' }: { label?: string }) {
  return (
    <div role="status" className="grid min-h-[50dvh] place-items-center">
      <div className="flex h-14 items-end gap-1.5" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => <motion.i key={i} className="w-2 origin-bottom rounded-sm bg-lilac" style={{ height: `${28 + i * 18}%` }} animate={{ scaleY: [0.35, 1, 0.35], opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.3, repeat: Infinity, delay: i * 0.12, ease: 'easeInOut' }} />)}
      </div>
      <span className="sr-only">{label}</span>
    </div>
  )
}
export function PageTitle({ title, children, aside }: { title: string; children?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 sm:mb-10">
      <div className="max-w-2xl"><h1 className="display text-[clamp(2.1rem,6vw,3.6rem)]">{title}</h1>{children && <p className="mt-3 text-mute sm:text-lg">{children}</p>}</div>{aside}
    </header>
  )
}

/* ---------- Dialog ---------- */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const close = useRef(onClose); close.current = onClose
  const id = useId()
  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    box.current?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close.current() }
      if (e.key !== 'Tab' || !box.current) return
      const f = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),textarea,select,video[controls]')]
      const first = f[0], last = f.at(-1)
      if (!first || !last) return
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = overflow; before?.focus?.() }
  }, [open])
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid items-end bg-void/80 sm:place-items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
          <motion.div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id}
            className={cx('glass max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-b-none bg-coal p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] outline-none sm:rounded-b-panel sm:p-8', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}
            initial={{ y: 60, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ duration: 0.45, ease: EASE }}>
            <div className="mb-5 flex items-start justify-between gap-4">
              <h2 id={id} className="display text-2xl sm:text-3xl">{title}</h2>
              <button type="button" onClick={onClose} aria-label="Schließen" className="-mr-2 -mt-2 grid size-12 shrink-0 place-items-center rounded-xl text-mute transition-colors hover:bg-white/8 hover:text-ink"><X className="size-5" aria-hidden /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>, document.body)
}

/* ---------- Kurzmeldungen ---------- */
type Toast = { id: number; text: string; tone: 'success' | 'error' }
const ToastCtx = createContext<(text: string, tone?: Toast['tone']) => void>(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([])
  const seq = useRef(0)
  const push = useCallback((text: string, tone: Toast['tone'] = 'success') => {
    const id = ++seq.current
    setList((l) => [...l.slice(-2), { id, text, tone }])
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), tone === 'error' ? 7000 : 4200)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 top-[calc(4.75rem+env(safe-area-inset-top))] z-60 flex flex-col items-center gap-2 lg:bottom-8 lg:top-auto">
        <AnimatePresence>{list.map((t) => (
          <motion.div key={t.id} layout initial={{ opacity: 0, y: -16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.4, ease: EASE }} className="glass flex max-w-md items-center gap-3 bg-raise px-5 py-3.5 text-[15px]">
            {t.tone === 'success' ? <Check className="size-5 shrink-0 text-go" aria-hidden /> : <AlertTriangle className="size-5 shrink-0 text-stop" aria-hidden />}{t.text}
          </motion.div>))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  )
}
