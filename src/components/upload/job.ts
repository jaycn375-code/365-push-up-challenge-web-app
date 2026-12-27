import { ApiError, type Api } from '@/api/types'
import { looksLikeVideo, prepareVideo, type Prepared } from '@/lib/video'
import { errorText } from '@/state/app'

export type Step = 'empty' | 'ready' | 'shrink' | 'upload' | 'finish' | 'error'
export interface Job {
  step: Step
  file: File | null
  url: string | null
  /** 0–1 innerhalb des laufenden Schritts. */
  progress: number
  error: string | null
  /** Kalendertag, an dem das Video ausgewählt wurde. */
  pickedOn: string | null
  prepared: Prepared | null
  /** Zuletzt erfolgreich eingereichter Tag, falls der Kalender noch nicht nachgeladen ist. */
  sent: { day: string; at: string } | null
}
interface Run {
  api: Api
  userId: string
  day: string
  /** Aktuelles Berliner Datum nach Serverzeit. */
  today: () => string
  now: () => number
  refresh: () => Promise<void>
  onSuccess: () => void
}

const EMPTY: Job = { step: 'empty', file: null, url: null, progress: 0, error: null, pickedOn: null, prepared: null, sent: null }
let job = EMPTY
let abort: AbortController | null = null
let owner: string | null = null
const subs = new Set<() => void>()
const set = (p: Partial<Job>) => { job = { ...job, ...p }; subs.forEach((f) => f()) }
const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }

export const isBusy = (s: Step) => s === 'shrink' || s === 'upload' || s === 'finish'

/** Lebt außerhalb der Seite: Der Upload läuft weiter, während man durch die App blättert. */
export const uploadJob = {
  get: () => job,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },

  /** Fremde Reste entfernen, wenn sich ein anderes Konto anmeldet. */
  claim(userId: string) { if (owner !== userId) { uploadJob.reset(); owner = userId } },

  pick(file: File, day: string) {
    if (isBusy(job.step)) return
    if (!file.size) return set({ error: 'Diese Datei ist leer. Wähle ein anderes Video.' })
    if (!looksLikeVideo(file.type, file.name)) return set({ error: 'Das ist kein Video. Wähle eine Datei wie MP4, MOV oder WebM.' })
    if (job.url) URL.revokeObjectURL(job.url)
    set({ step: 'ready', file, url: URL.createObjectURL(file), progress: 0, error: null, pickedOn: day, prepared: null })
  },

  reset() {
    abort?.abort(); abort = null
    if (job.url) URL.revokeObjectURL(job.url)
    job = EMPTY; subs.forEach((f) => f())
  },

  cancel() { abort?.abort() },

  async start(run: Run) {
    const { file } = job
    if (!file || isBusy(job.step)) return
    const ctl = (abort = new AbortController())
    const mine = () => abort === ctl
    // Fortschritt nur in ganzen Prozent, damit die Oberfläche nicht unnötig neu zeichnet.
    const progress = (p: number) => { const v = Math.floor(p * 100) / 100; if (mine() && !ctl.signal.aborted && v !== job.progress) set({ progress: v }) }
    let lock: WakeLockSentinel | null = null
    const off = run.api.onSessionChange((s) => { if (mine() && s?.user_id !== run.userId) uploadJob.reset() })
    window.addEventListener('beforeunload', warn)
    try {
      set({ step: job.prepared ? 'upload' : 'shrink', progress: 0, error: null })
      lock = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null
      const prepared = job.prepared ?? (await prepareVideo(file, { onProgress: progress, signal: ctl.signal }))
      if (!mine() || ctl.signal.aborted) throw new ApiError('Abgebrochen.', 'aborted')
      set({ prepared })
      // Der Server bucht auf den Tag, an dem der Upload beginnt.
      if (run.today() !== run.day) throw new ApiError('Inzwischen ist Mitternacht vorbei. Prüfe das neue Tagesziel, bevor du das Video einreichst.', 'day_changed')
      set({ step: 'upload', progress: 0 })
      await run.api.submitVideo(prepared.file, { signal: ctl.signal, onProgress: (p) => { progress(p); if (p >= 1 && mine() && job.step === 'upload') set({ step: 'finish' }) } })
      if (!mine()) return
      const at = new Date(run.now()).toISOString()
      set({ step: 'finish', progress: 1 })
      await run.refresh()
      if (!mine()) return
      if (job.url) URL.revokeObjectURL(job.url)
      set({ ...EMPTY, sent: { day: run.day, at } })
      run.onSuccess()
    } catch (e) {
      if (!mine()) return
      if (ctl.signal.aborted) set({ step: 'ready', progress: 0, error: null })
      else set({ step: 'error', progress: 0, error: errorText(e) })
      // Vielleicht ist das Video trotz verlorener Antwort angekommen: Der Server weiß es.
      await run.refresh()
    } finally {
      off(); void lock?.release().catch(() => {})
      if (mine()) abort = null
      if (!abort) window.removeEventListener('beforeunload', warn)
    }
  },
}
