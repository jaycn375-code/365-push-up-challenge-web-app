import { useState } from 'react'
import { LoadError, Segmented } from '@/components/admin/parts'
import { useLoad } from '@/components/admin/useLoad'
import { History } from '@/components/penalties/History'
import { Vault } from '@/components/penalties/Vault'
import { CountUp, Loader, Reveal } from '@/components/ui'
import { euro } from '@/lib/format'
import { useApp } from '@/state/app'

export default function Penalties() {
  const { api, clock, settings, profile } = useApp()
  const { data: pool, error, reload } = useLoad(() => api.getPool(), clock)
  const [scope, setScope] = useState<'mine' | 'all'>('mine')
  const fee = settings?.penalty_cents ?? null
  const week = settings?.week_penalty_cents ?? null
  const before = clock?.phase === 'before'
  if (!pool && !error) return <Loader label="Kasse wird geladen" />
  return (
    <>
      <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[1fr_1.05fr] lg:items-center">
        <header className="lg:self-end">
          <h1 className="display text-[clamp(2.1rem,6vw,3.6rem)]">Strafkasse</h1>
          {pool && <>
            <p className="mt-5 text-mute lg:mt-9">In der gemeinsamen Kasse</p>
            <CountUp value={pool.total_cents} format={euro} className="figure mt-1 block text-[clamp(3.4rem,14vw,6.5rem)]" />
          </>}
          <p className="mt-3 max-w-md text-mute">{before ? 'Vor dem 1. Januar 2027 wird nichts gebucht.' : clock?.phase === 'finished' ? 'Die Challenge ist vorbei. Offene Beträge könnt ihr noch begleichen.' : 'Offene und bezahlte Strafen aller Teilnehmer zusammen.'}</p>
        </header>
        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">{pool ? <Vault paid={pool.paid_cents} open={pool.open_cents} penalty={fee} day={clock?.day_number ?? 0} /> : <LoadError error={error!} retry={() => void reload()} />}</div>
        <section aria-labelledby="anteil" className="lg:self-start">
          <h2 id="anteil" className="text-lg font-semibold">Dein Anteil</h2>
          {pool && (
            <dl className="mt-3 grid grid-cols-3 border-y border-line">
              {([['Gebucht', pool.my_total_cents], ['Bezahlt', pool.my_paid_cents], ['Offen', pool.my_open_cents]] as const).map(([k, v]) => (
                <div key={k} className="border-l border-line py-4 pl-3 first:border-0 first:pl-0 sm:pl-5"><dt className="text-sm text-mute">{k}</dt><dd className="figure mt-1.5 text-[clamp(1.25rem,5.6vw,1.8rem)]">{euro(v)}</dd></div>))}
            </dl>)}
          <div className="mt-5 grid gap-2 text-[15px] text-mute">
            <p className="text-ink">{fee === null ? 'Der Betrag pro Fehltag ist noch nicht festgelegt.' : <>Ein Fehltag kostet <strong>{euro(fee)}</strong>.{week !== null && <> Fehlen sieben Tage am Stück, kommen <strong>{euro(week)}</strong> dazu.</>}</>}</p>
            <p>Hier wird nichts automatisch abgebucht. Du zahlst direkt an eure Runde, ein Admin markiert die Zahlung danach von Hand.</p>
          </div>
        </section>
      </div>
      <Reveal className="mt-14 lg:mt-20">
        <section aria-labelledby="buchungen">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <h2 id="buchungen" className="display text-3xl">Buchungen</h2>
            {profile?.role === 'admin' && <Segmented label="Buchungen anzeigen von" value={scope} onChange={setScope} options={[{ value: 'mine', label: 'Meine' }, { value: 'all', label: 'Alle' }]} />}
          </div>
          <History key={scope} scope={scope} />
        </section>
      </Reveal>
    </>
  )
}
