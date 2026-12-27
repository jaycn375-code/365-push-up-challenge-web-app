import { useState } from 'react'
import { useApp } from '@/state/app'
import { Empty, LoadError } from '@/components/admin/parts'
import { useLoad } from '@/components/admin/useLoad'
import { Button, Loader, cx } from '@/components/ui'
import { dayLabel, euro, timeLabel } from '@/lib/format'
import { PenaltyBadge, REASON_LABEL } from './PenaltyBadge'

const PAGE = 30
export function History({ scope }: { scope: 'mine' | 'all' }) {
  const { api, clock, settings } = useApp()
  const { data, error, reload } = useLoad(() => api.getPenalties(scope), clock)
  const [shown, setShown] = useState(PAGE)
  if (error && !data) return <LoadError error={error} retry={() => void reload()} />
  if (!data) return <Loader label="Buchungen werden geladen" />
  if (!data.length) {
    if (clock?.phase === 'before') return <Empty title="Noch keine Buchungen möglich">Die Challenge startet am 1. Januar 2027. Vorher gilt kein Tag als versäumt.</Empty>
    if (settings?.penalty_cents == null) return <Empty title="Keine Buchungen">Solange kein Betrag festgelegt ist, wird auch nichts gebucht.</Empty>
    return scope === 'mine' ? <Empty title="Keine einzige Strafe">Dein Konto ist sauber. Reich weiter jeden Tag dein Video ein, dann bleibt es so.</Empty> : <Empty title="Keine einzige Strafe">Bisher wurde für niemanden etwas gebucht.</Empty>
  }
  return (
    <>
      {error && <div className="mb-4"><LoadError error={error} retry={() => void reload()} /></div>}
      <ol className="border-t border-line">
        {data.slice(0, shown).map((p) => (
          <li key={p.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 border-b border-line py-4 md:grid-cols-[6.5rem_1.3fr_1.5fr_7rem_7rem]">
            <p className="figure text-xl">Tag {p.day_number}</p>
            <p className={cx('figure text-right text-xl md:order-4', p.status === 'waived' && 'text-mute line-through')}>{euro(p.amount_cents)}</p>
            <div className="md:order-2">
              {scope === 'all' && <p className="font-semibold wrap-anywhere">{p.display_name}</p>}
              <p className={scope === 'all' ? 'text-sm text-mute' : ''}>{dayLabel(p.day)}</p>
            </div>
            <div className="justify-self-end md:order-5"><PenaltyBadge status={p.status} /></div>
            <div className="col-span-2 text-sm text-mute md:order-3 md:col-span-1">
              <p className="text-ink md:text-base">{REASON_LABEL[p.reason]}</p>
              <p>Gebucht {timeLabel(p.created_at)}</p>
              {p.settled_at && p.status !== 'open' && <p>{p.status === 'paid' ? 'Bezahlt' : 'Erlassen'} {timeLabel(p.settled_at)}</p>}
            </div>
          </li>))}
      </ol>
      {shown < data.length && <Button variant="ghost" className="mt-5 w-full sm:w-auto" onClick={() => setShown((n) => n + PAGE)}>Weitere {Math.min(PAGE, data.length - shown)} anzeigen</Button>}
    </>
  )
}
