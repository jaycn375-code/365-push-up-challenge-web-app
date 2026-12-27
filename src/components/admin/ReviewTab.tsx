import { ChevronRight } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ReviewItem } from '@/api/types'
import { Button, Loader, Modal, StatusBadge, useToast } from '@/components/ui'
import { bytes, dayLabel, timeLabel } from '@/lib/format'
import { errorText, useApp } from '@/state/app'
import { Empty, LoadError, Segmented } from './parts'
import { ReviewDialog, type Decision } from './ReviewDialog'
import { useLoad } from './useLoad'

const PAGE = 40
interface Pending { data: ReviewItem[] | null; error: string | null; reload: () => Promise<ReviewItem[] | null> }

export function ReviewTab({ pending }: { pending: Pending }) {
  const { api, clock, session, refresh } = useApp()
  const toast = useToast()
  const reviewed = useLoad(() => api.adminListSubmissions('reviewed'), clock)
  const [view, setView] = useState<'pending' | 'reviewed'>('pending')
  const [shown, setShown] = useState(PAGE)
  const [item, setItem] = useState<ReviewItem | null>(null)
  const [open, setOpen] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  const [last, setLast] = useState<string | null>(null)
  const current = useRef<string | null>(null)
  const list = view === 'pending' ? pending : reviewed
  const queue = pending.data ?? []

  const show = (r: ReviewItem) => {
    current.current = r.id
    setItem(r); setStartError(null); setLast(null); setOpen(true)
    if (r.status === 'submitted') api.adminStartReview(r.id).then(
      () => { void pending.reload(); if (r.user_id === session?.user_id) void refresh() },
      (e: unknown) => { if (current.current === r.id) setStartError(errorText(e)) })
  }
  const close = () => { current.current = null; setOpen(false) }
  /** Nächstes Video hinter dem aktuellen, sonst das älteste verbleibende. */
  const after = (id: string, fresh: ReviewItem[]) => {
    const rest = fresh.filter((r) => r.id !== id)
    const behind = queue.slice(queue.findIndex((r) => r.id === id) + 1).map((r) => r.id)
    return rest.find((r) => behind.includes(r.id)) ?? rest[0] ?? null
  }
  const decide = async (r: ReviewItem, d: Decision) => {
    await api.adminReview(r.id, d.decision, d.note, d.book)
    const message = `Tag ${r.day_number} von ${r.display_name} ${d.decision === 'accepted' ? 'akzeptiert' : d.book ? 'abgelehnt, Strafe gebucht' : 'abgelehnt'}.`
    const correction = r.status === 'accepted' || r.status === 'rejected'
    const [fresh] = await Promise.all([pending.reload(), reviewed.reload(), r.user_id === session?.user_id ? refresh() : null])
    if (current.current !== r.id) { toast(message); return }
    const next = correction ? null : after(r.id, fresh ?? queue)
    // Im Dialog steht die Bestätigung oben; eine Kurzmeldung würde die Schaltflächen verdecken.
    if (next) { show(next); setLast(message) } else { close(); toast(message) }
  }
  const isPending = item?.status === 'submitted' || item?.status === 'in_review'
  const others = queue.filter((r) => r.id !== item?.id)
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Segmented label="Videos anzeigen" value={view} onChange={(v) => { setView(v); setShown(PAGE) }} options={[{ value: 'pending', label: 'Zu prüfen', count: pending.data?.length }, { value: 'reviewed', label: 'Geprüft', count: reviewed.data?.length }]} />
        {view === 'pending' && queue[0] && <Button className="w-full sm:w-auto" onClick={() => show(queue[0]!)}>Ältestes Video prüfen</Button>}
      </div>
      <div className="mt-6">
        {list.error && <div className="mb-4"><LoadError error={list.error} retry={() => void list.reload()} /></div>}
        {!list.data ? !list.error && <Loader label="Videos werden geladen" /> : !list.data.length
          ? view === 'pending'
            ? <Empty title={clock?.phase === 'before' ? 'Noch keine Videos' : 'Alles geprüft'}>{clock?.phase === 'before' ? 'Ab dem 1. Januar 2027 erscheinen hier die eingereichten Videos, das älteste zuerst.' : 'Neue Videos erscheinen hier, das älteste zuerst.'}</Empty>
            : <Empty title="Noch nichts geprüft">Geprüfte Videos bleiben hier, falls du eine Entscheidung korrigieren möchtest.</Empty>
          : (
            <ul className="border-t border-line">
              {list.data.slice(0, shown).map((r) => (
                <li key={r.id} className="border-b border-line">
                  <button type="button" onClick={() => show(r)} className="group grid w-full grid-cols-[4.5rem_1fr_auto] items-center gap-x-3 py-4 text-left transition-colors hover:bg-white/3 sm:grid-cols-[6rem_1.2fr_1.4fr_auto_auto] sm:gap-x-5">
                    <span className="figure text-lg sm:text-xl">Tag {r.day_number}</span>
                    <span className="font-semibold wrap-anywhere">{r.display_name}<span className="block text-sm font-normal text-mute">{dayLabel(r.day, { weekday: 'short', day: 'numeric', month: 'long' })}</span></span>
                    <span className="hidden text-sm text-mute sm:block">{view === 'pending' ? `Eingereicht ${timeLabel(r.submitted_at)}` : r.reviewed_at && `Geprüft ${timeLabel(r.reviewed_at)}`}<span className="block wrap-anywhere">{r.review_note ?? (r.size_bytes ? bytes(r.size_bytes) : '')}</span></span>
                    <span className="max-sm:hidden"><StatusBadge status={r.status} /></span>
                    <ChevronRight className="size-5 text-mute transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
                    <span className="col-span-2 col-start-2 mt-2 sm:hidden"><StatusBadge status={r.status} /></span>
                  </button>
                </li>))}
            </ul>)}
        {list.data && shown < list.data.length && <Button variant="ghost" className="mt-5 w-full sm:w-auto" onClick={() => setShown((n) => n + PAGE)}>Mehr anzeigen</Button>}
      </div>
      <Modal open={open} onClose={close} wide title={item ? `Tag ${item.day_number}` : ''}>
        {item && <ReviewDialog key={item.id} item={item} left={others.length} last={last} startError={startError} onDecide={(d) => decide(item, d)} onSkip={isPending && others.length ? () => { const n = after(item.id, queue); if (n) show(n) } : undefined} />}
      </Modal>
    </>
  )
}
