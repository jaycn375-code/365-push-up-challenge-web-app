import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Button, Field, Loader, Notice, useToast } from '@/components/ui'
import { bytes, dayLabel, euro } from '@/lib/format'
import { errorText, useApp } from '@/state/app'
import { Empty, LoadError, Switch, useConfirm } from './parts'
import { centsToInput, parseEuro } from './parseEuro'
import { groupBy } from './groupBy'
import { useLoad } from './useLoad'

function Block({ title, text, children }: { title: string; text: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-x-12 gap-y-5 border-t border-line py-8 first-of-type:border-0 first-of-type:pt-0 md:grid-cols-[18rem_1fr]">
      <div><h3 className="text-lg font-semibold">{title}</h3><div className="mt-1 text-sm text-mute">{text}</div></div>
      <div className="max-w-xl">{children}</div>
    </section>
  )
}

function FeeForm({ current }: { current: number | null }) {
  const { api, clock, refresh } = useApp()
  const toast = useToast()
  const [ask, dialog] = useConfirm()
  const [text, setText] = useState(current === null ? '' : centsToInput(current))
  const [error, setError] = useState<string>()
  const before = clock?.phase === 'before'
  const save = async (cents: number | null) => {
    await api.adminUpdateSettings({ penalty_cents: cents })
    await refresh()
    setText(cents === null ? '' : centsToInput(cents))
    toast(cents === null ? 'Betrag entfernt. Es wird nichts mehr gebucht.' : `Ein Fehltag kostet jetzt ${euro(cents)}.`)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const r = parseEuro(text)
    if ('error' in r) { setError(r.error); return }
    if (r.cents === current) { setText(centsToInput(r.cents)); toast('Dieser Betrag gilt bereits.'); return }
    ask({
      title: `${euro(r.cents)} pro Fehltag?`, action: `${euro(r.cents)} festlegen`, run: () => save(r.cents),
      body: <>
        <p className="text-ink">{before ? 'Ab dem 1. Januar 2027 wird für jeden versäumten Tag automatisch eine Strafe gebucht.' : 'Mit dem Speichern werden alle bisher versäumten und noch nicht gebuchten Tage sofort nachgebucht, für alle Teilnehmer.'}</p>
        <p>Schon gebuchte Beträge bleiben, wie sie sind.</p>
      </>,
    })
  }
  const parsed = parseEuro(text)
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      {dialog}
      {current === null && <Notice>Der Betrag pro Fehltag ist noch nicht festgelegt. Bis dahin wird nichts gebucht.</Notice>}
      <Field label="Betrag pro Fehltag in Euro" inputMode="decimal" autoComplete="off" value={text} error={error} placeholder="z. B. 2,50" onChange={(e) => { setText(e.target.value); setError(undefined) }}
        hint={'cents' in parsed ? `Entspricht ${euro(parsed.cents)}` : 'Zum Beispiel 5 oder 2,50'} />
      <p className="border-l-2 border-wait pl-4 text-sm"><strong className="text-wait">Achtung:</strong> Sobald du speicherst, werden versäumte Tage nachgebucht. Bereits gebuchte Beträge ändern sich nicht.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="max-sm:w-full">Betrag speichern</Button>
        {current !== null && <Button variant="quiet" className="max-sm:w-full" onClick={() => ask({ title: 'Betrag entfernen?', danger: true, action: 'Betrag entfernen', run: () => save(null), body: <><p>Ohne Betrag wird nichts mehr gebucht. Vorhandene Buchungen bleiben bestehen.</p><p>Legst du später wieder einen Betrag fest, werden die Tage dazwischen nachgebucht.</p></> })}>Betrag entfernen</Button>}
      </div>
    </form>
  )
}

function WeekForm({ current }: { current: number | null }) {
  const { api, refresh } = useApp()
  const toast = useToast()
  const [ask, dialog] = useConfirm()
  const [on, setOn] = useState(current !== null)
  const [text, setText] = useState(centsToInput(current ?? 1000))
  const [error, setError] = useState<string>()
  const parsed = parseEuro(text)
  const next = on ? ('cents' in parsed ? parsed.cents : undefined) : null
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (next === undefined) { setError('error' in parsed ? parsed.error : undefined); return }
    ask({
      title: next === null ? 'Zuschlag abschalten?' : `${euro(next)} Zuschlag?`, action: next === null ? 'Zuschlag abschalten' : 'Zuschlag speichern',
      body: <p>{next === null ? 'Es werden keine neuen Zuschläge gebucht. Vorhandene bleiben bestehen.' : 'Noch nicht gebuchte Zuschläge für vergangene Wochen werden sofort nachgebucht. Schon gebuchte Beträge bleiben gleich.'}</p>,
      run: async () => { await api.adminUpdateSettings({ week_penalty_cents: next }); await refresh(); toast(next === null ? 'Kein Wochenzuschlag mehr.' : `Wochenzuschlag: ${euro(next)}.`) },
    })
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      {dialog}
      <Switch checked={on} onChange={(v) => { setOn(v); setError(undefined) }} label="Wochenzuschlag buchen" hint="Gilt nur, solange ein Betrag pro Fehltag festgelegt ist." />
      {on && <Field label="Zuschlag in Euro" inputMode="decimal" autoComplete="off" value={text} error={error} onChange={(e) => { setText(e.target.value); setError(undefined) }} hint="Wird zu den sieben Fehltagen addiert." />}
      <Button type="submit" disabled={next === current} className="justify-self-start max-sm:w-full">Zuschlag speichern</Button>
    </form>
  )
}

function RetentionForm({ current, onSaved }: { current: number | null; onSaved: () => Promise<unknown> }) {
  const { api, refresh } = useApp()
  const toast = useToast()
  const [on, setOn] = useState(current !== null)
  const [text, setText] = useState(String(current ?? 14))
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const days = /^\d{1,4}$/.test(text.trim()) ? Number(text) : 0
    if (on && (days < 1 || days > 3650)) { setError('Bitte gib eine ganze Zahl von 1 bis 3650 ein.'); return }
    setBusy(true); setError(undefined)
    try {
      await api.adminUpdateSettings({ video_retention_days: on ? days : null })
      await Promise.all([refresh(), onSaved()])
      toast(on ? `Aufbewahrung: ${days} ${days === 1 ? 'Tag' : 'Tage'}.` : 'Videos werden unbegrenzt aufbewahrt.')
    } catch (err) { toast(errorText(err), 'error') } finally { setBusy(false) }
  }
  const changed = on ? text.trim() !== String(current ?? '') : current !== null
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-4">
      <Switch checked={on} onChange={(v) => { setOn(v); setError(undefined) }} label="Alte Videos zum Löschen vorschlagen" hint="Aus: Videos bleiben unbegrenzt gespeichert." />
      {on && <Field label="Tage nach der Prüfung" inputMode="numeric" value={text} error={error} onChange={(e) => { setText(e.target.value); setError(undefined) }} hint="Gelöscht wird erst, wenn du es unten bestätigst." />}
      <Button type="submit" busy={busy} disabled={!changed} className="justify-self-start max-sm:w-full">Frist speichern</Button>
    </form>
  )
}

export function SettingsTab() {
  const { api, clock, settings, refresh } = useApp()
  const toast = useToast()
  const [ask, dialog] = useConfirm()
  const expired = useLoad(() => api.adminListExpiredVideos(), clock)
  const videos = expired.data ?? []
  const size = videos.reduce((a, v) => a + (v.size_bytes ?? 0), 0)
  // Pfad: Person/Tag/Datei
  const byDay = useMemo(() => [...groupBy(expired.data ?? [], (v) => /\/(\d{4}-\d\d-\d\d)\//.exec(v.path)?.[1] ?? '')].sort(([a], [b]) => a.localeCompare(b)), [expired.data])
  const count = videos.length === 1 ? '1 Video' : `${videos.length} Videos`
  const remove = () => ask({
    title: `${count} löschen?`, danger: true, action: `${count} endgültig löschen`,
    body: <p>{size > 0 && `Das gibt ${bytes(size)} frei. `}Die Dateien sind danach weg und lassen sich nicht wiederherstellen. Entscheidungen, Tage und Strafen bleiben erhalten.</p>,
    run: async () => {
      try { await api.adminDeleteVideos(videos); toast(`${count} gelöscht.`) } finally { await Promise.all([expired.reload(), refresh()]) }
    },
  })
  if (!settings) return <Loader label="Einstellungen werden geladen" />
  return (
    <>
      {dialog}
      <Block title="Betrag pro Fehltag" text="Wird für jeden Tag gebucht, an dem kein Video eingereicht wurde. Abgelehnte Videos kosten nur, wenn du die Strafe bei der Prüfung ausdrücklich buchst."><FeeForm current={settings.penalty_cents} /></Block>
      <Block title="Wochenzuschlag" text="Kommt dazu, wenn jemand sieben Tage am Stück kein Video einreicht, danach alle weiteren sieben Tage erneut."><WeekForm current={settings.week_penalty_cents} /></Block>
      <Block title="Aufbewahrung der Videos" text="Videos brauchen viel Speicherplatz. Nach der Frist kannst du sie gesammelt löschen."><RetentionForm current={settings.video_retention_days} onSaved={expired.reload} /></Block>
      <Block title="Abgelaufene Videos" text="Geprüfte Videos, deren Frist vorbei ist, und Reste abgebrochener Uploads.">
        {expired.error ? <LoadError error={expired.error} retry={() => void expired.reload()} /> : !expired.data ? <Loader /> : !videos.length
          ? <Empty title="Nichts zu löschen">{settings.video_retention_days === null ? 'Es ist keine Frist gesetzt.' : 'Kein Video ist älter als die eingestellte Frist.'}</Empty>
          : <>
            <p className="figure text-3xl">{count}{size > 0 && <span className="ml-3 text-xl text-mute">{bytes(size)}</span>}</p>
            <ul className="my-4 max-h-64 overflow-y-auto border-y border-line text-[15px]" tabIndex={0} aria-label="Abgelaufene Videos nach Tag">
              {byDay.map(([day, list]) => { const s = list.reduce((a, v) => a + (v.size_bytes ?? 0), 0); return <li key={day} className="flex justify-between gap-4 border-b border-line/60 py-2.5 last:border-0"><span>{day ? dayLabel(day, { day: 'numeric', month: 'long', year: 'numeric' }) : 'Ohne Datum'}</span><span className="text-mute">{list.length === 1 ? '1 Video' : `${list.length} Videos`}{s > 0 && `, ${bytes(s)}`}</span></li> })}
            </ul>
            <Button variant="danger" className="max-sm:w-full" onClick={remove}>{count} löschen</Button>
          </>}
      </Block>
    </>
  )
}
