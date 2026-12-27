import { motion } from 'framer-motion'
import { Check, Circle } from 'lucide-react'
import { EASE, cx } from '@/components/ui'
import { num } from '@/lib/format'
import type { Ranked, SortKey } from './rank'

const days = (n: number) => `${num(n)} ${n === 1 ? 'Tag' : 'Tage'}`

/** Eine Bahn pro Person: Startlinie links, volles Programm rechts, dazwischen der Lichtstrahl. */
export function Lane({ m, sort, full, me, phase, index }: { m: Ranked; sort: SortKey; full: number; me: boolean; phase: 'before' | 'active' | 'finished'; index: number }) {
  const share = full ? Math.min(1, m[sort] / full) : 0
  return (
    <motion.li layout="position" transition={{ duration: 0.6, ease: EASE }} className={cx('relative grid items-center gap-x-6 gap-y-2.5 py-4 lg:grid-cols-[17rem_1fr_9rem]', me && 'before:absolute before:-inset-x-3 before:inset-y-0 before:-z-10 before:rounded-xl before:border before:border-lilac/35 before:bg-violet/12 sm:before:-inset-x-4')}>
      <div className="flex items-baseline gap-3">
        {phase !== 'before' && <span className="figure w-9 shrink-0 text-xl text-mute"><span className="sr-only">{m.shared ? 'Geteilter Platz ' : 'Platz '}</span>{m.rank}.</span>}
        <p className="flex-1 font-semibold leading-snug wrap-anywhere">{m.display_name}{me && <span className="ml-2 whitespace-nowrap text-sm font-medium text-lilac">deine Bahn</span>}</p>
        <p className="figure shrink-0 text-xl lg:hidden">{sort === 'streak' ? days(m.streak) : num(m.pushups)}</p>
      </div>
      <div aria-hidden className="relative">
        <div className="relative h-4 overflow-hidden rounded-[4px] bg-[repeating-linear-gradient(90deg,rgb(185_138_255/0.2)_0_1px,transparent_1px_calc(100%/24))] shadow-[inset_0_0_0_1px_rgb(185_138_255/0.16)]">
          <motion.div className="absolute inset-0" initial={{ x: '-100%' }} animate={{ x: `${(share - 1) * 100}%` }} transition={{ duration: 1.1, delay: Math.min(index, 12) * 0.05, ease: EASE }}>
            <div className={cx('size-full border-r-[3px] border-white', me ? 'bg-linear-to-r from-violet/40 via-lilac to-white' : 'bg-linear-to-r from-violet/20 to-violet')} />
          </motion.div>
          {share === 0 && <span className={cx('absolute inset-y-0 left-0 w-[4px]', me ? 'bg-white shadow-[0_0_14px_3px_rgb(185_138_255)]' : 'bg-lilac')} />}
        </div>
      </div>
      <p className="figure hidden text-right text-2xl lg:block">{sort === 'streak' ? days(m.streak) : num(m.pushups)}</p>
      {phase !== 'before' && (
        <p className={cx('flex flex-wrap gap-x-4 gap-y-1 pl-12 text-sm text-mute lg:col-span-2 lg:col-start-2 lg:pl-0')}>
          <span>{days(m.accepted_days)} akzeptiert</span>
          <span>{sort === 'streak' ? `${num(m.pushups)} Liegestütze` : `Serie ${days(m.streak)}`}</span>
          {phase === 'active' && <span className={cx('inline-flex items-center gap-1.5', m.today_done && 'text-go')}>{m.today_done ? <Check className="size-3.5" aria-hidden /> : <Circle className="size-3" aria-hidden />}{m.today_done ? 'Heute eingereicht' : 'Heute noch offen'}</span>}
        </p>)}
    </motion.li>
  )
}
