import { motion } from 'framer-motion'
import type { TeamMember } from '@/api/types'
import { EASE, cx } from '@/components/ui'

/** Ein Pfeiler pro Person. Aktiv: leuchtet, wer heute eingereicht hat. Danach: Höhe = Anteil akzeptierter Tage. */
export function TodayGate({ team, myId, phase }: { team: TeamMember[]; myId?: string; phase: 'before' | 'active' | 'finished' }) {
  return (
    <div aria-hidden className="relative">
      <div className="pointer-events-none absolute inset-x-0 -bottom-6 h-16 bg-[radial-gradient(50%_50%_at_50%_50%,rgb(139_61_255/0.4),transparent)]" />
      <div className="relative flex h-44 items-end justify-center gap-[clamp(3px,1.2%,14px)] border-b border-lilac/40 sm:h-60">
        {team.map((m, i) => {
          const lit = phase === 'finished' || (phase === 'active' && m.today_done)
          const h = phase === 'finished' ? Math.max(2, (m.accepted_days / 365) * 100) : 100
          return (
            <motion.div key={m.id} className={cx('relative max-w-14 flex-1 origin-bottom rounded-t-[3px]', lit ? 'bg-[linear-gradient(90deg,#4a1b9c,#a35cff_32%,#f3e6ff_50%,#a35cff_68%,#4a1b9c)] shadow-[0_0_34px_-4px_rgb(139_61_255/0.75)]' : 'border border-b-0 border-lilac/40 bg-linear-to-t from-violet/40 to-violet/5 to-60%')}
              style={{ height: `${h}%` }} initial={{ scaleY: 0, opacity: 0 }} animate={{ scaleY: 1, opacity: 1 }} transition={{ duration: 0.9, delay: Math.min(i, 20) * 0.04, ease: EASE }}>
              {lit && <span className="absolute inset-x-0 top-0 h-[3px] bg-white" />}
              {m.id === myId && <span className="absolute inset-x-0 -bottom-3 mx-auto h-1 w-full max-w-10 rounded-full bg-white" />}
            </motion.div>)
        })}
      </div>
    </div>
  )
}
