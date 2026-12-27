import { useReducedMotion, type MotionValue } from 'framer-motion'
import { useEffect, useRef } from 'react'
import type { DayStatus } from '@/api/types'
import { TOTAL_DAYS } from '@/lib/challenge'

/** 0 = ruhend, 1 = geliefert, 2 = Strafe/abgelehnt */
const lit = (s?: DayStatus) => (s === 'accepted' || s === 'submitted' || s === 'in_review' ? 1 : s === 'penalty' || s === 'rejected' ? 2 : 0)

interface Props {
  className?: string
  /** Status je Tag (Index 0 = Tag 1). Ohne Angabe leuchtet die ganze Arena. */
  statuses?: DayStatus[]
  /** Tagesnummer, die als weißer Pfeiler hervorgehoben wird. */
  today?: number
  /** Neigung: 0 = flach von der Seite, 1 = von oben. */
  tilt?: number
  /** Relative Höhe des höchsten Pfeilers. */
  rise?: number
  /** Mittelpunkt der Bodenellipse, relativ zur Fläche. */
  center?: [number, number]
  /** Radius relativ zur Breite. */
  radius?: number
  embers?: number
  intro?: boolean
  /** Sekunden, die nur Funken zu sehen sind, bevor die Pfeiler wachsen. */
  delay?: number
  /** Startwinkel. Mit `sway` pendelt die Arena darum, statt sich ganz zu drehen. */
  turn?: number
  sway?: boolean
  /** Zusätzliche Kameraneigung, z. B. aus der Scrollposition. */
  lift?: MotionValue<number>
}

/**
 * Das Jahr als Arena: 365 Lichtpfeiler im Kreis, jeder einen Schritt höher als der davor.
 * Ein violetter Lichtstrahl wandert darüber. Pausiert außerhalb des Bildes und im Hintergrund.
 */
export function Arena({ className, statuses, today = 0, tilt = 0.3, rise = 0.5, center = [0.5, 0.66], radius = 0.42, embers = 46, intro = true, delay = 0, turn = -1.1, sway = false, lift }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const still = useReducedMotion()
  const props = useRef({ statuses, today, tilt, rise, center, radius, turn, sway, lift })
  props.current = { statuses, today, tilt, rise, center, radius, turn, sway, lift }
  const redraw = useRef<() => void>(() => {})

  useEffect(() => {
    const cv = ref.current
    const g = cv?.getContext('2d')
    if (!cv || !g) return
    let w = 0, h = 0, raf = 0, visible = true, px = 0, py = 0, tx = 0, ty = 0, last = 0
    const small = matchMedia('(max-width: 700px)').matches
    const start = performance.now()
    const order = Array.from({ length: TOTAL_DAYS }, (_, i) => i)
    const depth = new Float32Array(TOTAL_DAYS)
    const dust = Array.from({ length: small ? Math.round(embers / 2) : embers }, (_, i) => ({ a: i * 2.399, r: 0.15 + ((i * 0.618) % 1) * 1.05, s: 0.02 + ((i * 0.37) % 1) * 0.05, p: (i * 0.71) % 1, z: 0.6 + ((i * 0.53) % 1) * 1.5 }))

    const draw = (t: number) => {
      const { statuses, today, tilt, rise, center, radius, turn, sway, lift } = props.current
      const time = still ? 20 : (t - start) / 1000
      const grow = still || !intro ? 1 : Math.max(0, Math.min(1, (time - delay) / 2.6))
      const air = still || !intro ? 1 : Math.min(1, time / 0.7)
      px += (tx - px) * 0.05; py += (ty - py) * 0.05
      const R = Math.min(w * radius, h * 0.95), cx = w * center[0] - px * 18, cy = h * center[1] - py * 10
      const k = tilt + py * 0.03 + (lift?.get() ?? 0), H = h * rise
      const rot = (sway ? Math.sin(time * 0.07) * 0.22 : time * 0.035) + px * 0.12 + turn
      const beam = (time * 0.55) % (Math.PI * 2)
      g.clearRect(0, 0, w, h)
      g.globalCompositeOperation = 'lighter'

      // Bodenlicht
      const floor = g.createRadialGradient(cx, cy, 0, cx, cy, R * 1.25)
      floor.addColorStop(0, `rgba(120,50,240,${0.3 * grow})`); floor.addColorStop(0.55, `rgba(80,30,170,${0.13 * grow})`); floor.addColorStop(1, 'rgba(0,0,0,0)')
      g.save(); g.translate(cx, cy); g.scale(1, k); g.translate(-cx, -cy); g.fillStyle = floor; g.fillRect(cx - R * 1.3, cy - R * 1.3, R * 2.6, R * 2.6); g.restore()

      for (let i = 0; i < TOTAL_DAYS; i++) depth[i] = Math.sin((i / TOTAL_DAYS) * Math.PI * 2 + rot)
      order.sort((a, b) => depth[a]! - depth[b]!)
      // Pfeiler decken normal: additiv würden Überlagerungen ins Rosa kippen.
      g.globalCompositeOperation = 'source-over'
      const bw = Math.max(1, ((Math.PI * 2 * R) / TOTAL_DAYS) * 0.52)
      for (const i of order) {
        const a = (i / TOTAL_DAYS) * Math.PI * 2 + rot, d = (depth[i]! + 1) / 2
        const reveal = Math.max(0, Math.min(1, grow * 1.9 - (i / TOTAL_DAYS) * 0.9)), ease = 1 - (1 - reveal) ** 3
        if (!ease) continue
        const x = cx + Math.cos(a) * R, y = cy + depth[i]! * R * k
        const scale = 0.62 + d * 0.38
        const hh = (3 + (i / TOTAL_DAYS) * H) * scale * ease
        let diff = Math.abs(((i / TOTAL_DAYS) * Math.PI * 2 - beam + Math.PI * 3) % (Math.PI * 2) - Math.PI)
        diff = Math.max(0, 1 - diff / 0.34)
        const state = statuses ? lit(statuses[i]) : 1, isToday = i + 1 === today
        const base = isToday ? 1 : state ? 0.3 + d * 0.5 : 0.1 + d * 0.12
        const wd = bw * scale * (isToday ? 2 : 1)
        g.fillStyle = isToday ? '#ffffff' : state === 2 ? '#ff5470' : statuses && !state ? '#6d5b96' : i % 2 ? '#8b3dff' : '#9d5bff'
        g.globalAlpha = Math.min(1, base + diff * 0.3)
        g.fillRect(x - wd / 2, y - hh, wd, hh)
        // Spiegelung am Boden
        g.globalAlpha = (0.04 + d * 0.1) * (state || isToday ? 1 : 0.4)
        g.fillRect(x - wd / 2, y + 2, wd, hh * 0.24)
        // Lichtkante oben
        g.fillStyle = '#fff'
        g.globalAlpha = Math.min(1, (0.16 + d * 0.5) * (state || isToday ? 1 : 0.35) + diff)
        g.fillRect(x - wd / 2, y - hh, wd, Math.max(1.2, 2 * scale))
        if (diff > 0.05) { g.fillStyle = '#c9a6ff'; g.globalAlpha = diff * 0.22; g.fillRect(x - wd * 1.5, y - hh, wd * 3, hh) }
      }

      g.globalCompositeOperation = 'lighter'
      for (const p of dust) {
        const life = (p.p + time * p.s) % 1, a = p.a + time * 0.03
        g.globalAlpha = Math.sin(life * Math.PI) * 0.7 * air
        g.fillStyle = p.z > 1.6 ? '#fff' : '#b98aff'
        const s = p.z * (small ? 0.9 : 1.2)
        g.fillRect(cx + Math.cos(a) * R * p.r, cy + Math.sin(a) * R * p.r * k - life * h * 0.6, s, s)
      }
      g.globalAlpha = 1
    }
    const loop = (t: number) => { raf = requestAnimationFrame(loop); if (small && t - last < 30) return; last = t; draw(t) }
    const sync = () => { cancelAnimationFrame(raf); raf = 0; if (!visible || document.hidden) return; if (still) draw(performance.now()); else raf = requestAnimationFrame(loop) }
    redraw.current = () => { if (still) draw(performance.now()) }
    const size = new ResizeObserver(() => {
      const dpr = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75)
      w = cv.clientWidth; h = cv.clientHeight
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr)
      g.setTransform(dpr, 0, 0, dpr, 0, 0); draw(performance.now())
    })
    const seen = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; sync() })
    const move = (e: PointerEvent) => { if (e.pointerType === 'mouse') { tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1 } }
    size.observe(cv); seen.observe(cv)
    document.addEventListener('visibilitychange', sync)
    if (!still) window.addEventListener('pointermove', move, { passive: true })
    return () => { cancelAnimationFrame(raf); size.disconnect(); seen.disconnect(); document.removeEventListener('visibilitychange', sync); window.removeEventListener('pointermove', move) }
  }, [still, embers, intro, delay])

  useEffect(() => redraw.current(), [statuses, today])
  return <canvas ref={ref} className={className} aria-hidden="true" />
}
