import { memo } from 'react'
import { cx } from '@/components/ui'

const COUNT = 61
const BARS = Array.from({ length: COUNT }, (_, i) => i)
export type Glow = 'idle' | 'armed' | 'run' | 'violet' | 'wait' | 'go'
const FILL: Record<Glow, string> = { idle: '#8b3dff', armed: '#8b3dff', run: '#8b3dff', violet: '#8b3dff', wait: '#c98f2c', go: '#2fbf8c' }

/**
 * Die Rampe als Anzeige: `base` hebt die Pfeiler matt an (Video wird verkleinert),
 * `fill` lässt sie von links nach rechts aufleuchten (Upload). Die Vorderkante ist weiß.
 */
export const Ramp = memo(function Ramp({ base = 0, fill = 0, glow = 'idle', className }: { base?: number; fill?: number; glow?: Glow; className?: string }) {
  const lit = Math.round(fill * COUNT), dim = Math.round(base * COUNT)
  const color = FILL[glow]
  return (
    <div aria-hidden className={cx('pointer-events-none relative flex items-end gap-[2px] sm:gap-[5px]', className)}>
      {fill > 0 && glow !== 'run' && <div className="absolute inset-0" style={{ background: `radial-gradient(60% 90% at 70% 100%, ${color}, transparent)`, opacity: 0.4 }} />}
      {BARS.map((i) => {
        const on = i < lit, half = i < dim
        const edge = glow === 'run' && i === (fill > 0 ? lit : dim) - 1
        const height = on || half ? 1 : glow === 'armed' ? 0.62 : 0.12
        return (
          <i key={i} className="relative flex-1 overflow-hidden rounded-t-[2px] bg-white/7" style={{ height: `${7 + (i / (COUNT - 1)) * 93}%` }}>
            <b className="absolute inset-0 origin-bottom transition-[transform,opacity] duration-500 ease-cine motion-reduce:!delay-0"
              style={{ background: edge ? '#fff' : `linear-gradient(180deg, #fff 0 3px, ${color} 3px)`, transform: `scaleY(${height})`, opacity: on || edge ? 1 : half ? 0.38 : glow === 'armed' ? 0.75 : 0.5, transitionDelay: glow === 'run' ? undefined : `${i * 9}ms` }} />
          </i>
        )
      })}
    </div>
  )
})
