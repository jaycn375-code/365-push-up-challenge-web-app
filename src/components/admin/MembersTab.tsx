import { useState } from 'react'
import type { Profile } from '@/api/types'
import { Button, Loader, cx, useToast } from '@/components/ui'
import { berlinDate } from '@/lib/challenge'
import { dayLabel, initials } from '@/lib/format'
import { errorText, useApp } from '@/state/app'
import { LoadError, useConfirm } from './parts'

/** Wer schon einmal freigeschaltet war, hat einen Starttag und gilt danach als gesperrt, nicht als wartend. */
export const isWaiting = (p: Profile) => !p.approved && !p.starts_on
const date = (iso: string) => dayLabel(iso, { day: 'numeric', month: 'long', year: 'numeric' })
interface List { data: Profile[] | null; error: string | null; reload: () => Promise<Profile[] | null> }

export function MembersTab({ list }: { list: List }) {
  const { api, clock, session, refresh } = useApp()
  const toast = useToast()
  const [ask, dialog] = useConfirm()
  const [busy, setBusy] = useState<string | null>(null)
  const started = clock ? clock.phase !== 'before' : false

  const save = async (p: Profile, patch: { approved?: boolean; role?: Profile['role'] }, message: string) => {
    await api.adminUpdateProfile(p.id, patch)
    toast(message)
    await Promise.all([list.reload(), p.id === session?.user_id ? refresh() : null])
  }
  const approve = async (p: Profile) => {
    setBusy(p.id)
    try { await save(p, { approved: true }, `${p.display_name} ist freigeschaltet.`) } catch (e) { toast(errorText(e), 'error') } finally { setBusy(null) }
  }
  const block = (p: Profile) => ask({ title: `${p.display_name} sperren?`, danger: true, action: 'Zugang sperren', run: () => save(p, { approved: false }, `${p.display_name} ist gesperrt.`),
    body: <><p>Ohne Freischaltung sind keine Videos und kein Zugriff auf Team und Kasse möglich.{p.id === session?.user_id && ' Das betrifft dich selbst.'}</p>{started && <p>Bis gestern versäumte Tage werden vorher noch gebucht, sofern ein Betrag festgelegt ist. Beim erneuten Freischalten zählt die Challenge erst ab diesem Tag weiter.</p>}</> })
  const role = (p: Profile) => p.role === 'admin'
    ? ask({ title: 'Adminrechte entziehen?', danger: true, action: 'Rechte entziehen', run: () => save(p, { role: 'participant' }, `${p.display_name} ist kein Admin mehr.`), body: <p>{p.id === session?.user_id ? 'Du verlierst sofort den Zugang zur Verwaltung und kannst dir die Rechte nicht selbst zurückgeben.' : `${p.display_name} kann danach keine Videos mehr prüfen und nichts mehr verwalten.`}</p> })
    : ask({ title: `${p.display_name} zum Admin machen?`, action: 'Zum Admin machen', run: () => save(p, { role: 'admin' }, `${p.display_name} ist jetzt Admin.`), body: <p>Admins sehen alle Videos, entscheiden über Strafen und verwalten Teilnehmer, dich eingeschlossen.</p> })

  if (!list.data) return list.error ? <LoadError error={list.error} retry={() => void list.reload()} /> : <Loader label="Teilnehmer werden geladen" />
  const waiting = list.data.filter(isWaiting), blocked = list.data.filter((p) => !p.approved && p.starts_on), active = list.data.filter((p) => p.approved)
  const group = (title: string, people: Profile[], text?: string) => people.length > 0 && (
    <section aria-label={title} className="mb-10">
      <h3 className="text-lg font-semibold">{title} <span className="figure text-mute">{people.length}</span></h3>
      {text && <p className="mt-1 max-w-2xl text-sm text-mute">{text}</p>}
      <ul className="mt-3 border-t border-line">
        {people.map((p) => (
          <li key={p.id} className="grid items-center gap-x-6 gap-y-3 border-b border-line py-4 md:grid-cols-[1fr_auto]">
            <div className="flex items-center gap-4">
              <span aria-hidden className={cx('figure grid h-14 w-11 shrink-0 place-items-center rounded-t-md border-b-2 text-lg', p.approved ? 'border-lilac bg-violet/35' : 'border-wait bg-wait/12 text-wait')}>{initials(p.display_name)}</span>
              <div>
                <p className="font-semibold wrap-anywhere">{p.display_name}{p.id === session?.user_id && <span className="ml-2 text-sm font-medium text-lilac">dein Konto</span>}{p.role === 'admin' && <span className="ml-2 inline-block rounded-md border border-lilac/50 px-2 text-[13px] text-frost">Admin</span>}</p>
                <p className="text-sm text-mute">Registriert am {date(berlinDate(new Date(p.created_at)))}{p.approved && p.starts_on && clock && p.starts_on > clock.start_date && `, zählt ab ${date(p.starts_on)}`}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 md:justify-end">
              {p.approved ? <>
                <Button variant="ghost" className="flex-1 px-4 md:flex-none" onClick={() => role(p)}>{p.role === 'admin' ? 'Rechte entziehen' : 'Zum Admin machen'}</Button>
                <Button variant="quiet" className="px-4" onClick={() => block(p)}>Sperren</Button>
              </> : <Button className="flex-1 md:flex-none" busy={busy === p.id} disabled={!!busy} onClick={() => void approve(p)}>{p.starts_on ? 'Wieder freischalten' : 'Freischalten'}</Button>}
            </div>
          </li>))}
      </ul>
    </section>)
  return (
    <>
      {dialog}
      {list.error && <div className="mb-5"><LoadError error={list.error} retry={() => void list.reload()} /></div>}
      {group('Warten auf Freischaltung', waiting, started ? 'Die Challenge zählt für neue Teilnehmer ab dem Tag der Freischaltung.' : 'Schalte alle rechtzeitig vor dem 1. Januar 2027 frei, dann zählt für jeden das ganze Jahr.')}
      {group('Dabei', active)}
      {group('Gesperrt', blocked)}
    </>
  )
}
