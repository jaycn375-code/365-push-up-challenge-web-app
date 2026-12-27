import { Check, SkipForward, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { ReviewItem } from '@/api/types'
import { Button, Notice, StatusBadge } from '@/components/ui'
import { dayLabel, euro, timeLabel } from '@/lib/format'
import { errorText, useApp } from '@/state/app'
import { VideoStage } from './VideoStage'

const REASONS = ['Das Video bricht vorher ab.', 'Nicht alle Wiederholungen sind zu sehen.', 'Du bist im Video nicht zu erkennen.']

export interface Decision { decision: 'accepted' | 'rejected'; note: string; book: boolean }
/** Inhalt der Prüfansicht. Aktionen kleben am unteren Rand, damit der Daumen sie erreicht. */
export function ReviewDialog({ item, left, last, startError, onDecide, onSkip }: { item: ReviewItem; left: number; last: string | null; startError: string | null; onDecide: (d: Decision) => Promise<void>; onSkip?: () => void }) {
  const { settings, clock } = useApp()
  const reviewed = item.status === 'accepted' || item.status === 'rejected'
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState(item.status === 'rejected' ? item.review_note ?? '' : '')
  const [book, setBook] = useState(false)
  const [busy, setBusy] = useState<Decision['decision'] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const lock = useRef(false)
  const area = useRef<HTMLTextAreaElement>(null)
  const form = useRef<HTMLDivElement>(null)
  const noteId = useId()
  const fee = settings?.penalty_cents ?? null
  // Nicht ins Textfeld springen: Am Handy verdeckt die Tastatur sonst die Vorschläge.
  useEffect(() => { if (rejecting) { form.current?.focus({ preventScroll: true }); form.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }) } }, [rejecting])

  const decide = async (decision: Decision['decision']) => {
    if (lock.current) return
    if (decision === 'rejected' && !note.trim()) { setError('Schreib kurz dazu, warum du ablehnst.'); area.current?.focus(); return }
    lock.current = true; setBusy(decision); setError(null)
    try { await onDecide({ decision, note: decision === 'rejected' ? note.trim() : '', book: decision === 'rejected' && book && fee !== null }) }
    catch (e) { setError(errorText(e)) } finally { lock.current = false; setBusy(null) }
  }
  return (
    <>
      {last && <p role="status" className="-mt-2 mb-4 flex items-start gap-2 text-sm text-mute"><Check className="mt-0.5 size-4 shrink-0 text-go" aria-hidden />{last}</p>}
      <div className="grid gap-5 sm:grid-cols-[1.15fr_1fr]">
        <VideoStage item={item} />
        <div>
          <p className="text-lg font-semibold wrap-anywhere">{item.display_name}</p>
          <p className="figure mt-2 text-4xl">{item.target} <span className="text-xl text-mute">Liegestütze</span></p>
          <p className="mt-3 text-mute">{dayLabel(item.day)}</p>
          <p className="text-sm text-mute">Eingereicht {timeLabel(item.submitted_at)}</p>
          {reviewed && <div className="mt-4 grid justify-items-start gap-2 text-sm text-mute"><StatusBadge status={item.status} />{item.reviewed_at && <p>Geprüft {timeLabel(item.reviewed_at)}</p>}{item.review_note && <p className="text-ink wrap-anywhere">„{item.review_note}“</p>}</div>}
          {!reviewed && left > 0 && <p className="mt-3 text-sm text-mute">Danach {left === 1 ? 'wartet noch 1 Video' : `warten noch ${left} Videos`}.</p>}
        </div>
      </div>
      {startError && <div className="mt-4"><Notice tone="error">{startError}</Notice></div>}
      {rejecting && (
        <div ref={form} tabIndex={-1} role="group" aria-label="Video ablehnen" className="mt-6 border-t border-line pt-5 outline-none">
          <label htmlFor={noteId} className="font-semibold">Grund der Ablehnung</label>
          <p className="text-sm text-mute">{item.display_name} liest diesen Text.</p>
          <div className="my-3 flex flex-wrap gap-2">{REASONS.map((r) => <button key={r} type="button" onClick={() => { setNote(r); setError(null) }} className="min-h-11 rounded-lg border border-line px-3 text-left text-sm text-mute transition-colors hover:border-lilac/60 hover:text-ink">{r}</button>)}</div>
          <textarea ref={area} id={noteId} value={note} maxLength={500} rows={3} aria-required onChange={(e) => { setNote(e.target.value); setError(null) }} className="w-full rounded-xl border border-line bg-black/40 px-4 py-3 text-base outline-none focus:border-lilac focus:shadow-[0_0_0_4px_rgb(139_61_255/0.22)]" />
          {fee !== null
            ? <label className="mt-2 flex min-h-12 items-center gap-3"><input type="checkbox" checked={book} onChange={(e) => setBook(e.target.checked)} className="size-6 shrink-0 accent-violet" /><span>Zusätzlich Strafe von {euro(fee)} buchen</span></label>
            : <p className="mt-2 text-sm text-mute">Eine Strafe kannst du erst buchen, wenn ein Betrag festgelegt ist.</p>}
          {item.day === clock?.today && <p className="mt-1 text-sm text-wait">Dieser Tag läuft noch: Bis Mitternacht ist ein neues Video möglich.</p>}
        </div>)}
      {error && <div className="mt-4"><Notice tone="error">{error}</Notice></div>}
      <div className="sticky -bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-10 -mx-5 -mb-[max(1.25rem,env(safe-area-inset-bottom))] mt-5 grid grid-cols-2 gap-3 border-t border-line bg-coal px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:-bottom-8 sm:-mx-8 sm:-mb-8 sm:px-8 sm:pb-6">
        {rejecting ? <>
          <Button variant="quiet" className="min-h-14 px-3" disabled={!!busy} onClick={() => { setRejecting(false); setError(null) }}>Zurück</Button>
          <Button variant="danger" className="min-h-14 px-3" busy={busy === 'rejected'} onClick={() => void decide('rejected')}>{book ? 'Ablehnen, Strafe buchen' : 'Video ablehnen'}</Button>
        </> : <>
          <Button variant="danger" className="min-h-14 px-3" disabled={!!busy} onClick={() => setRejecting(true)}><X className="size-5" aria-hidden />{item.status === 'rejected' ? 'Grund ändern' : item.status === 'accepted' ? 'Doch ablehnen' : 'Ablehnen'}</Button>
          <Button className="min-h-14 px-3" disabled={item.status === 'accepted'} busy={busy === 'accepted'} onClick={() => void decide('accepted')}><Check className="size-5" aria-hidden />{item.status === 'accepted' ? 'Akzeptiert' : item.status === 'rejected' ? 'Doch akzeptieren' : 'Akzeptieren'}</Button>
          {onSkip && <Button variant="quiet" className="col-span-2 min-h-11 py-2" disabled={!!busy} onClick={onSkip}><SkipForward className="size-4" aria-hidden />Erst das nächste Video</Button>}
        </>}
      </div>
    </>
  )
}
