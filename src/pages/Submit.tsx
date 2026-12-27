import { motion } from 'framer-motion'
import { Camera, FolderOpen, RotateCcw, Upload, X } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore, type DragEvent, type ReactNode } from 'react'
import { useCelebrate } from '@/components/cinematics/Celebration'
import { isBusy, uploadJob, type Step } from '@/components/upload/job'
import { Preview } from '@/components/upload/Preview'
import { Ramp, type Glow } from '@/components/upload/Ramp'
import { Button, EASE, LinkButton, Loader, Notice, StatusBadge, cx } from '@/components/ui'
import { berlinDate, isDelivered } from '@/lib/challenge'
import { dayLabel, num, timeLabel } from '@/lib/format'
import { needsCompression } from '@/lib/video'
import { useApp } from '@/state/app'

const BUSY_TEXT: Partial<Record<Step, string>> = { shrink: 'Video wird verkleinert', upload: 'Video wird hochgeladen', finish: 'Einreichung wird abgeschlossen' }
const RAMP = 'h-24 sm:h-36 lg:h-44'
const TITLE = 'display max-w-3xl text-[clamp(2.4rem,7.5vw,5.4rem)]'

interface Drag { onDragOver?: (e: DragEvent) => void; onDragLeave?: (e: DragEvent) => void; onDrop?: (e: DragEvent) => void }
/** Eine Fläche ohne Kartenrand: oben die Aussage, unten über die volle Breite die Rampe. */
function Stage({ ramp, children, drag }: { ramp: ReactNode; children: ReactNode; drag?: Drag }) {
  return (
    <section {...drag} className="relative flex min-h-[calc(100dvh-15rem)] flex-col lg:min-h-[calc(100dvh-11.5rem)]">
      <div className="relative z-10 flex flex-1 flex-col justify-center">{children}</div>
      <div className="relative mt-6">
        {ramp}
        <div aria-hidden className="h-px bg-linear-to-r from-violet/20 via-lilac/70 to-white/80" />
      </div>
    </section>
  )
}

function Target({ value, small }: { value: number; small?: boolean }) {
  return (
    <h1 className="display">
      <motion.span className={cx('block leading-[0.8] tracking-[-0.04em]', small ? 'text-[clamp(3.6rem,17vw,12rem)]' : 'text-[clamp(5.4rem,17vw,12rem)]')} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: EASE }}>{num(value)}</motion.span>{' '}
      <span className="mt-3 block text-[clamp(1.5rem,4vw,2.6rem)] text-frost">{value === 1 ? 'Liegestütz' : 'Liegestütze'}</span>
    </h1>
  )
}

export default function Submit() {
  const { api, session, clock, calendar, progress, error, refresh, serverNow } = useApp()
  const celebrate = useCelebrate()
  const job = useSyncExternalStore(uploadJob.subscribe, uploadJob.get)
  const [over, setOver] = useState(false)
  const pickInput = useRef<HTMLInputElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)
  const status = useRef<HTMLParagraphElement>(null)
  const userId = session?.user_id
  const today = calendar?.find((d) => d.day === clock?.today)
  const busy = isBusy(job.step)
  const sent = !!today && job.sent?.day === today.day
  const delivered = !!today && (isDelivered(today.status) || (sent && today.status === 'open'))

  useEffect(() => { if (userId) uploadJob.claim(userId) }, [userId])
  // Angekommen, obwohl die Antwort verloren ging: Die Auswahl wird nicht mehr gebraucht.
  useEffect(() => { if (delivered && !busy && job.file) uploadJob.reset() }, [delivered, busy, job.file])
  // Ein daneben fallen gelassenes Video soll die App nicht verdrängen.
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault()
    window.addEventListener('dragover', stop); window.addEventListener('drop', stop)
    return () => { window.removeEventListener('dragover', stop); window.removeEventListener('drop', stop) }
  }, [])
  // Bei einem Fehler müssen Meldung und „Erneut versuchen“ ohne Suchen sichtbar sein.
  const actions = useRef<HTMLDivElement>(null)
  useEffect(() => { if (job.step === 'error') actions.current?.scrollIntoView({ block: 'center' }) }, [job.step])
  // Verschwindet der gedrückte Knopf, geht der Fokus auf die Statuszeile.
  const mounted = useRef(false)
  useEffect(() => {
    if (mounted.current && document.activeElement === document.body) status.current?.focus({ preventScroll: true })
    mounted.current = true
  }, [job.step])

  if (!clock || !calendar) return error ? <><h1 className="display mb-6 text-4xl">Video einreichen</h1><Notice tone="error" action={<Button variant="ghost" onClick={() => void refresh()}>Erneut laden</Button>}>{error}</Notice></> : <Loader />

  /* ---------- Läuft gerade: hat Vorrang vor jedem Kalenderstand ---------- */
  if (busy) {
    const p = Math.round(job.progress * 100), shrink = job.step === 'shrink'
    const compressing = shrink && !!job.file && needsCompression(job.file)
    const label = shrink && !compressing ? 'Video wird vorbereitet' : BUSY_TEXT[job.step]
    return (
      <Stage ramp={<Ramp className={RAMP} glow="run" base={shrink ? job.progress : 1} fill={shrink ? 0 : job.progress} />}>
        <div className="grid items-center gap-8 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <h1 className="display text-[clamp(1.6rem,4.4vw,2.8rem)]"><span ref={status} tabIndex={-1} role="status" className="outline-none">{label}</span></h1>
            <p className="figure mt-3 text-[clamp(5rem,15vw,10rem)] leading-[0.85]" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p}>{p}<span className="text-[0.45em] text-lilac"> %</span></p>
            <p className="mt-4 max-w-md text-mute">{compressing ? 'Das passiert auf deinem Gerät. Danach startet der Upload von allein. Lass die App so lange offen.' : 'Du kannst weiter durch die App blättern. Schließ sie nur nicht.'}</p>
            {job.step !== 'finish' && <Button variant="ghost" className="mt-6" onClick={() => uploadJob.cancel()}><X className="size-4" aria-hidden />Abbrechen</Button>}
          </div>
          <div className="hidden justify-end lg:flex">{job.url && job.file && <Preview key={job.url} url={job.url} file={job.file} busy />}</div>
        </div>
      </Stage>
    )
  }

  if (clock.phase === 'before') return (
    <Stage ramp={<Ramp className={RAMP} />}>
      <h1 className={TITLE}>Ab 1. Januar zählt dein Video</h1>
      <p className="mt-6 max-w-xl text-lg text-mute">Um 0 Uhr Berliner Zeit öffnet sich hier die Einreichung für Tag 1: ein Liegestütz, ein Video. Bis dahin kannst du nichts verpassen.</p>
      <div className="mt-8 flex flex-wrap gap-3"><LinkButton to="/dashboard">Zur Zentrale</LinkButton><LinkButton to="/kalender" variant="ghost">Kalender ansehen</LinkButton></div>
    </Stage>
  )
  if (clock.phase === 'finished') return (
    <Stage ramp={<Ramp className={RAMP} glow="violet" fill={(progress?.acceptedDays ?? 0) / 365} />}>
      <h1 className={TITLE}>Das Jahr ist vorbei</h1>
      <p className="mt-6 max-w-xl text-lg text-mute">Seit Ende des 31. Dezember 2027 nehmen wir keine Videos mehr an. {num(progress?.acceptedDays ?? 0)} deiner 365 Tage sind akzeptiert.</p>
      <div className="mt-8 flex flex-wrap gap-3"><LinkButton to="/kalender">Kalender ansehen</LinkButton><LinkButton to="/dashboard" variant="ghost">Zur Zentrale</LinkButton></div>
    </Stage>
  )
  if (!today || today.status === 'not_started') return (
    <Stage ramp={<Ramp className={RAMP} />}>
      <h1 className={TITLE}>Heute zählt für dich noch nicht</h1>
      <p className="mt-6 max-w-xl text-lg text-mute">Deine Teilnahme beginnt später. Im Kalender siehst du deinen ersten Tag.</p>
      <div className="mt-8"><LinkButton to="/kalender">Kalender ansehen</LinkButton></div>
    </Stage>
  )

  /* ---------- Heute erledigt ---------- */
  if (delivered) {
    const s = today.status === 'open' ? 'submitted' : today.status
    const at = today.submitted_at ?? (sent ? job.sent!.at : null)
    const glow: Glow = s === 'accepted' ? 'go' : s === 'in_review' ? 'wait' : 'violet'
    return (
      <Stage ramp={<Ramp className={RAMP} glow={glow} fill={1} />}>
        <StatusBadge status={s} className="mb-6 self-start" />
        <Target value={today.target} />
        <p ref={status} tabIndex={-1} role="status" className="mt-6 max-w-xl text-lg outline-none">{s === 'accepted' ? 'Dein Video ist akzeptiert. Der Tag gehört dir.' : s === 'in_review' ? 'Dein Video wird gerade geprüft.' : 'Dein Video ist angekommen und wartet auf die Prüfung.'}</p>
        {at && <p className="mt-1.5 text-mute">Eingereicht am {timeLabel(at)}</p>}
        {today.review_note && <p className="mt-3 max-w-xl text-mute">Notiz: {today.review_note}</p>}
        <div className="mt-8 flex flex-wrap gap-3"><LinkButton to="/dashboard">Zur Zentrale</LinkButton><LinkButton to="/kalender" variant="ghost">Kalender ansehen</LinkButton></div>
      </Stage>
    )
  }

  /* ---------- Heute offen, oder nach Ablehnung (auch mit gebuchter Strafe) erneut offen ---------- */
  const take = (f?: File | null) => { if (f) uploadJob.pick(f, today.day) }
  const start = () => void uploadJob.start({
    api, userId: userId!, day: today.day, now: serverNow, today: () => berlinDate(new Date(serverNow())), refresh,
    onSuccess: () => celebrate({ kind: 'success', value: today.target }),
  })
  const retry = today.status === 'rejected' || today.status === 'penalty'
  const chosen = job.file && job.url
  const drag: Drag = {
    onDragOver: (e) => { e.preventDefault(); if (!over) setOver(true) },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false) },
    onDrop: (e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]) },
  }
  const input = (ref: typeof pickInput, capture?: 'environment') => <input ref={ref} type="file" accept="video/*" capture={capture} hidden data-testid={capture ? 'kamera' : 'datei'} onChange={(e) => { take(e.target.files?.[0]); e.target.value = '' }} />

  return (
    <Stage drag={drag} ramp={<Ramp className={RAMP} glow={over || chosen ? 'armed' : 'idle'} base={job.prepared?.compressed ? 1 : 0} />}>
      {input(pickInput)}{input(cameraInput, 'environment')}
      <div className="grid items-center gap-6 lg:grid-cols-[1.1fr_1fr] lg:gap-10">
        <div className={cx(chosen && 'contents lg:block')}>
          <div className={cx(chosen && 'max-lg:order-1')}>
            <p className="mb-4 text-mute">{dayLabel(today.day)}, Tag {today.day_number}</p>
            <Target value={today.target} small={!!chosen} />
          </div>
          <div className={cx('max-w-xl', chosen && 'max-lg:order-3')}>
            {retry && (
              <div className="mt-6 border-l-2 border-stop pl-4">
                <p className="font-semibold text-stop">Dein letztes Video wurde abgelehnt</p>
                <p className="mt-1 text-mute">{today.review_note ? `Notiz: ${today.review_note}` : 'Es wurde keine Notiz hinterlassen.'} Du kannst heute noch ein neues einreichen.</p>
              </div>
            )}
            {chosen && job.pickedOn !== today.day && <div className="mt-5"><Notice>Seit deiner Auswahl hat ein neuer Tag begonnen. Dieses Video würde jetzt für Tag {today.day_number} zählen.</Notice></div>}
            {job.error && <div className="mt-5 max-lg:mt-0"><Notice tone="error">{job.error}</Notice></div>}
            {chosen ? (
              <>
                <p ref={status} tabIndex={-1} className={cx('mt-5 text-mute outline-none', !job.error && 'max-lg:mt-0')}>{job.step === 'error' ? 'Dein Video ist noch hier, du musst es nicht neu auswählen.' : job.prepared?.compressed ? 'Dein Video ist schon verkleinert und bereit zum Hochladen.' : job.file && needsCompression(job.file) ? 'Das Video ist groß. Es wird vor dem Upload auf deinem Gerät verkleinert.' : 'Prüf kurz, ob alle Wiederholungen zu sehen sind.'}</p>
                <div ref={actions} className="mt-5 flex flex-wrap gap-3">
                  <Button className="max-sm:w-full" onClick={start}>{job.step === 'error' ? <><RotateCcw className="size-5" aria-hidden />Erneut versuchen</> : <><Upload className="size-5" aria-hidden />Video einreichen</>}</Button>
                  <Button className="max-sm:w-full" variant="ghost" onClick={() => pickInput.current?.click()}>Anderes Video wählen</Button>
                </div>
              </>
            ) : (
              <>
                <div className="mt-7 flex flex-wrap gap-3 lg:hidden">
                  <Button className="hidden max-sm:w-full pointer-coarse:inline-flex" onClick={() => cameraInput.current?.click()}><Camera className="size-5" aria-hidden />Jetzt aufnehmen</Button>
                  <Button variant="ghost" className="max-sm:w-full" onClick={() => pickInput.current?.click()}><FolderOpen className="size-5" aria-hidden />Video auswählen</Button>
                </div>
                <p className="mt-6 max-w-md text-mute">{today.target === 1 ? 'Zeig deinen Liegestütz im Video.' : `Zeig alle ${num(today.target)} in einem Video.`} Es zählt für heute, wenn der Upload vor 24 Uhr Berliner Zeit beginnt.</p>
              </>
            )}
          </div>
        </div>
        {chosen ? <div className="max-lg:order-2"><Preview key={job.url} url={job.url!} file={job.file!} busy={false} /></div> : (
          <div className={cx('hidden min-h-[19rem] flex-col items-center justify-center rounded-panel border-2 border-dashed p-8 text-center transition-[background,border-color,transform] duration-500 ease-cine lg:flex', over ? 'scale-[1.02] border-white bg-violet/25' : 'border-lilac/35 bg-violet/6')}>
            <Upload className={cx('size-10 transition-transform duration-500 ease-cine', over ? '-translate-y-2 text-white' : 'text-lilac')} aria-hidden />
            <p className="display mt-5 text-2xl">{over ? 'Loslassen' : 'Video hierher ziehen'}</p>
            <p className="mt-2 text-mute">oder von deinem Gerät nehmen</p>
            <Button className="mt-6" onClick={() => pickInput.current?.click()}><FolderOpen className="size-5" aria-hidden />Video auswählen</Button>
          </div>
        )}
      </div>
    </Stage>
  )
}
