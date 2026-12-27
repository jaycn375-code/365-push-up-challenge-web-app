import { ChevronLeft, ChevronRight, Play } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { CalendarDay } from '@/api/types'
import { Button, LinkButton, Loader, Modal, Notice, StatusBadge } from '@/components/ui'
import { TOTAL_DAYS } from '@/lib/challenge'
import { dayLabel, euro, timeLabel } from '@/lib/format'
import { errorText, useApp } from '@/state/app'
import { canSubmit, pushups, todayNumber } from './dayInfo'

const PENALTY: Record<NonNullable<CalendarDay['penalty_status']>, string> = { open: 'offen', paid: 'bezahlt', waived: 'erlassen' }

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex flex-wrap justify-between gap-x-6 gap-y-0.5 border-t border-white/8 py-3"><dt className="text-mute">{label}</dt><dd className="font-medium">{children}</dd></div>
}

/** Lädt die kurzlebige Adresse erst auf ausdrücklichen Klick. */
function ProofVideo({ id }: { id: string }) {
  const { api } = useApp()
  const [url, setUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const load = async () => {
    setBusy(true); setError(null); setUrl(null)
    try { const u = await api.getVideoUrl(id); if (alive.current) setUrl(u) }
    catch (e) { if (alive.current) setError(errorText(e)) }
    finally { if (alive.current) setBusy(false) }
  }
  if (url) return <video controls playsInline autoPlay src={url} onError={() => { setUrl(null); setError('Das Video lässt sich nicht abspielen. Lade es neu oder öffne es auf einem anderen Gerät.') }} className="max-h-[50dvh] w-full rounded-xl bg-black" />
  return (
    <div className="space-y-3">
      {error && <Notice tone="error">{error}</Notice>}
      <Button variant="ghost" className="w-full" busy={busy} onClick={() => void load()}><Play className="size-4" aria-hidden />{error ? 'Video neu laden' : 'Video ansehen'}</Button>
    </div>
  )
}

function Body({ d, today }: { d: CalendarDay; today: number }) {
  const { settings, clock } = useApp()
  const past = clock?.phase === 'finished' || d.day_number < today
  const missing = d.status === 'open' && past
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <p><span className="figure block text-[5.5rem] leading-[0.82]">{d.target}</span><span className="mt-3 block text-mute">{d.target === 1 ? 'Liegestütz' : 'Liegestütze'} an Tag {d.day_number}</span></p>
        <StatusBadge status={d.status} className="shrink-0" />
      </div>
      {d.review_note && <div className="mt-5"><Notice tone={d.status === 'rejected' || d.status === 'penalty' ? 'error' : 'info'}><span className="block text-[13px] text-mute">Notiz zur Prüfung</span>{d.review_note}</Notice></div>}
      <dl className="mt-5 text-[15px]">
        {d.status === 'not_started'
          ? <Row label="Video">{past ? 'Du warst noch nicht dabei' : 'Möglich, sobald der Tag beginnt'}</Row>
          : <Row label="Video">{!d.submitted_at ? (d.status === 'penalty' || missing ? 'Nicht eingereicht' : 'Fehlt noch') : d.has_video ? 'Gespeichert' : 'Nicht mehr gespeichert'}</Row>}
        {d.submitted_at && <Row label="Eingereicht">{timeLabel(d.submitted_at)}</Row>}
        {d.submitted_at && <Row label="Geprüft">{d.reviewed_at ? timeLabel(d.reviewed_at) : 'Noch nicht'}</Row>}
        {d.status !== 'not_started' && (
          <Row label="Strafe">
            {d.penalty_status ? <>{d.penalty_cents !== null && `${euro(d.penalty_cents)}, `}{PENALTY[d.penalty_status]}</>
              : settings?.penalty_cents == null && (missing || d.status === 'rejected') ? 'Nichts gebucht, Betrag noch nicht festgelegt' : 'Keine'}
          </Row>
        )}
      </dl>
      <div className="mt-3 space-y-3">
        {canSubmit(d, today) && <LinkButton to="/einreichen" className="w-full">{d.submission_id ? 'Neues Video einreichen' : 'Video einreichen'}</LinkButton>}
        {d.has_video && d.submission_id && <ProofVideo key={`${d.submission_id}${d.submitted_at}`} id={d.submission_id} />}
      </div>
    </>
  )
}

/** Alles zu einem Tag. Pfeiltasten und Knöpfe blättern durch das Jahr. */
export function DayDialog({ day, onChange, onClose }: { day: number | null; onChange: (n: number) => void; onClose: () => void }) {
  const { calendar, clock } = useApp()
  const d = day ? calendar?.[day - 1] : undefined
  useEffect(() => {
    if (!day) return
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLVideoElement || e.altKey || e.ctrlKey || e.metaKey) return
      const n = day + (e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0)
      if (n !== day && n >= 1 && n <= TOTAL_DAYS) { e.preventDefault(); onChange(n) }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [day, onChange])
  const step = (delta: number, label: string) => {
    const off = !day || day + delta < 1 || day + delta > TOTAL_DAYS
    return <Button variant="quiet" className="flex-1 whitespace-nowrap px-2 aria-disabled:opacity-40" aria-disabled={off || undefined} onClick={() => { if (!off) onChange(day + delta) }}>{delta < 0 && <ChevronLeft className="size-5" aria-hidden />}{label}{delta > 0 && <ChevronRight className="size-5" aria-hidden />}</Button>
  }
  return (
    <Modal open={day !== null} onClose={onClose} title={d ? dayLabel(d.day) : 'Tag'}>
      {d && clock ? <div aria-live="polite" aria-label={`Tag ${d.day_number}, ${pushups(d.target)}`}><Body d={d} today={todayNumber(clock)} /></div> : <Loader />}
      <div className="mt-4 flex gap-2 border-t border-white/8 pt-3">{step(-1, 'Tag davor')}{step(1, 'Tag danach')}</div>
    </Modal>
  )
}
