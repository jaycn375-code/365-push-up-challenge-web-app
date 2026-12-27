import type { DayStatus } from '@/api/types'
import { STATUS_STYLE, cx } from '@/components/ui'
import { STATUS_LABEL } from '@/lib/challenge'
import { PILLAR, STATUSES } from './dayInfo'

/** Legende und Filter in einem: jede Zeile zeigt Pfeiler, Symbol, Name und Anzahl. */
export function StatusFilter({ counts, value, onChange }: { counts: Record<DayStatus, number>; value: DayStatus | null; onChange: (s: DayStatus | null) => void }) {
  return (
    <section aria-label="Legende und Filter">
      <div className="flex min-h-11 items-center justify-between"><h2 className="text-[15px] font-semibold">Status</h2>
        {value && <button type="button" onClick={() => onChange(null)} className="min-h-11 px-2 text-sm font-semibold text-lilac hover:text-ink">Alle zeigen</button>}
      </div>
      <ul>
        {STATUSES.map((s) => {
          const Icon = STATUS_STYLE[s].icon, on = value === s
          return (
            <li key={s} className="border-t border-white/8">
              <button type="button" aria-pressed={on} disabled={!counts[s]} onClick={() => onChange(on ? null : s)}
                className={cx('flex min-h-12 w-full items-center gap-3 rounded-lg px-2 text-left text-[15px] transition-[background,opacity] duration-300 enabled:hover:bg-white/6 disabled:cursor-default', on && 'bg-violet/22', value && !on && 'opacity-60')}>
                <span aria-hidden className="h-6 w-2 rounded-[2px] border-t-[3px]" style={{ background: PILLAR[s].body, borderColor: PILLAR[s].cap }} />
                <Icon className={cx('size-4 shrink-0', STATUS_STYLE[s].text)} strokeWidth={2.4} aria-hidden />
                <span className={cx('flex-1', !counts[s] && 'text-mute')}>{STATUS_LABEL[s]}</span>
                <span className={cx('figure text-lg', !counts[s] && 'text-faint')}>{counts[s]}</span>
              </button>
            </li>)
        })}
      </ul>
    </section>
  )
}
