import { useState } from 'react'
import type { Penalty, PenaltyStatus } from '@/api/types'
import { PenaltyBadge, REASON_LABEL } from '@/components/penalties/PenaltyBadge'
import { Button, Loader, useToast } from '@/components/ui'
import { dayLabel, euro, timeLabel } from '@/lib/format'
import { errorText, useApp } from '@/state/app'
import { Empty, LoadError, Segmented, useConfirm } from './parts'
import { groupBy } from './groupBy'
import { useLoad } from './useLoad'

const FILTERS: { value: PenaltyStatus; label: string }[] = [{ value: 'open', label: 'Offen' }, { value: 'paid', label: 'Bezahlt' }, { value: 'waived', label: 'Erlassen' }]
const PAGE = 15
const sum = (l: Penalty[]) => l.reduce((a, p) => a + p.amount_cents, 0)

export function PenaltiesTab() {
  const { api, clock, session, settings, refresh } = useApp()
  const toast = useToast()
  const [ask, dialog] = useConfirm()
  const { data, error, reload } = useLoad(() => api.getPenalties('all'), clock)
  const [filter, setFilter] = useState<PenaltyStatus>('open')
  const [busy, setBusy] = useState<string | null>(null)
  const [shown, setShown] = useState(PAGE)

  const sync = async (list: Penalty[]) => { await Promise.all([reload(), list.some((p) => p.user_id === session?.user_id) ? refresh() : null]) }
  const set = async (list: Penalty[], status: PenaltyStatus, message: string) => {
    try { for (const p of list) await api.adminSetPenaltyStatus(p.id, status); toast(message) } finally { await sync(list) }
  }
  const what = (p: Penalty) => `Tag ${p.day_number} von ${p.display_name}`
  const pay = async (p: Penalty) => {
    setBusy(p.id)
    try { await set([p], 'paid', `${what(p)} ist bezahlt.`) } catch (e) { toast(errorText(e), 'error') } finally { setBusy(null) }
  }
  const waive = (p: Penalty) => ask({ title: 'Strafe erlassen?', body: <p>{what(p)}: {euro(p.amount_cents)} zählen dann nicht mehr zur Kasse. Du kannst die Buchung später wieder öffnen.</p>, action: 'Strafe erlassen', danger: true, run: () => set([p], 'waived', `${what(p)} ist erlassen.`) })
  const reopen = (p: Penalty) => ask({ title: 'Wieder öffnen?', body: <p>{what(p)}: {euro(p.amount_cents)} gelten dann wieder als offen. Der bisherige Zeitpunkt „{p.status === 'paid' ? 'bezahlt' : 'erlassen'}“ geht verloren.</p>, action: 'Wieder öffnen', run: () => set([p], 'open', `${what(p)} ist wieder offen.`) })
  const payAll = (list: Penalty[]) => ask({ title: 'Alles bezahlt?', body: <p>{list[0]!.display_name} hat {euro(sum(list))} für {list.length} Fehltage bezahlt? Alle {list.length} Buchungen werden als bezahlt markiert.</p>, action: 'Alle als bezahlt markieren', run: () => set(list, 'paid', `${euro(sum(list))} von ${list[0]!.display_name} sind bezahlt.`) })

  if (!data) return error ? <LoadError error={error} retry={() => void reload()} /> : <Loader label="Strafen werden geladen" />
  const by = (s: PenaltyStatus) => data.filter((p) => p.status === s)
  const rows = by(filter)
  // Gezahlt wird meist gesammelt, deshalb nach Person gruppiert; höchste Summe zuerst.
  const groups = [...groupBy(rows, (p) => p.user_id).values()].sort((a, b) => sum(b) - sum(a) || a[0]!.display_name.localeCompare(b[0]!.display_name, 'de'))
  return (
    <>
      {dialog}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Segmented label="Strafen filtern" value={filter} onChange={(v) => { setFilter(v); setShown(PAGE) }} options={FILTERS.map((f) => ({ ...f, count: by(f.value).length }))} />
        <p className="text-mute">Zusammen <span className="figure ml-1 text-2xl text-ink">{euro(sum(rows))}</span></p>
      </div>
      {error && <div className="mt-4"><LoadError error={error} retry={() => void reload()} /></div>}
      {!rows.length ? <div className="mt-6">{
        clock?.phase === 'before' ? <Empty title="Noch keine Strafen möglich">Vor dem 1. Januar 2027 gilt kein Tag als versäumt.</Empty>
          : !data.length && settings?.penalty_cents == null ? <Empty title="Keine Buchungen">Der Betrag pro Fehltag ist noch nicht festgelegt. Du kannst ihn unter Einstellungen setzen.</Empty>
            : <Empty title={filter === 'open' ? 'Nichts offen' : filter === 'paid' ? 'Noch nichts bezahlt' : 'Nichts erlassen'} />}</div>
        : groups.slice(0, shown).map((g) => (
          <section key={g[0]!.user_id} aria-label={`Strafen von ${g[0]!.display_name}`} className="mt-9">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pb-3">
              <h3 className="text-lg font-semibold wrap-anywhere">{g[0]!.display_name}<span className="figure ml-3 whitespace-nowrap text-xl text-mute">{euro(sum(g))}</span></h3>
              {filter === 'open' && g.length > 1 && <Button variant="ghost" className="w-full sm:w-auto" onClick={() => payAll(g)}>Alle {g.length} als bezahlt markieren</Button>}
            </div>
            <ul className="border-t border-line">
              {g.map((p) => (
                <li key={p.id} className="grid items-center gap-x-6 gap-y-3 border-b border-line py-4 md:grid-cols-[1fr_auto_auto]">
                  <div>
                    <p><span className="figure mr-3 text-xl">Tag {p.day_number}</span>{dayLabel(p.day)}</p>
                    <p className="mt-1 text-sm text-mute">{REASON_LABEL[p.reason]}, gebucht {timeLabel(p.created_at)}{p.settled_at && p.status !== 'open' && `, ${p.status === 'paid' ? 'bezahlt' : 'erlassen'} ${timeLabel(p.settled_at)}`}</p>
                  </div>
                  <div className="flex items-center gap-4"><span className="figure text-xl">{euro(p.amount_cents)}</span><PenaltyBadge status={p.status} /></div>
                  <div className="flex gap-2 md:w-80 md:justify-end">
                    {p.status === 'open' ? <>
                      <Button className="flex-1 px-4 md:flex-none" busy={busy === p.id} disabled={!!busy} onClick={() => void pay(p)}>Als bezahlt markieren</Button>
                      <Button variant="quiet" className="px-4" disabled={!!busy} onClick={() => waive(p)}>Erlassen</Button>
                    </> : <Button variant="ghost" className="flex-1 md:flex-none" onClick={() => reopen(p)}>Wieder öffnen</Button>}
                  </div>
                </li>))}
            </ul>
          </section>))}
      {shown < groups.length && <Button variant="ghost" className="mt-6 w-full sm:w-auto" onClick={() => setShown((n) => n + PAGE)}>Weitere Personen anzeigen</Button>}
    </>
  )
}
