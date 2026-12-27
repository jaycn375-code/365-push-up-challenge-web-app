import { createClient, type Session as SbSession } from '@supabase/supabase-js'
import type { DetailedError, HttpRequest } from 'tus-js-client'
import { ApiError } from './types'
import type { Api, CalendarDay, Clock, ExpiredVideo, Penalty, PoolSummary, Profile, PublicStats, ReviewItem, Session, Settings, TeamMember } from './types'

const BUCKET = 'proofs'
const MAX_BYTES = 50 * 1024 * 1024
const CHUNK_BYTES = 6 * 1024 * 1024 // von Supabase Storage fest vorgegeben
const SIGNED_URL_SECONDS = 300

const NETWORK = 'Keine Verbindung zum Server. Bitte prüfe dein Internet und versuche es erneut.'
const UNKNOWN = 'Das hat leider nicht geklappt. Bitte versuche es erneut.'

/** Fehlercodes der Datenbankfunktionen, der Anmeldung und des Uploads. */
const MESSAGES: Record<string, string> = {
  network: NETWORK,
  // Datenbankfunktionen
  not_logged_in: 'Bitte melde dich erneut an.',
  not_approved: 'Dein Konto wurde noch nicht freigeschaltet.',
  not_admin: 'Dafür brauchst du Admin-Rechte.',
  not_found: 'Der Eintrag wurde nicht gefunden.',
  invalid_name: 'Der Name muss 2 bis 40 Zeichen lang sein.',
  invalid_input: 'Die Eingabe ist ungültig.',
  invalid_settings: 'Diese Einstellung ist ungültig. Erlaubt sind 0,01 bis 1.000 € und 1 bis 3.650 Tage.',
  challenge_not_started: 'Die Challenge startet erst am 1. Januar 2027.',
  challenge_finished: 'Die Challenge ist beendet. Neue Videos sind nicht mehr möglich.',
  already_submitted: 'Für heute ist bereits ein Video eingereicht.',
  already_reviewed: 'Dieses Video wurde bereits geprüft.',
  unsupported_type: 'Dieses Videoformat wird nicht unterstützt. Bitte nutze MP4, MOV oder WebM.',
  empty_file: 'Die Videodatei ist leer.',
  too_large: 'Das Video ist zu groß. Erlaubt sind höchstens 50 MB.',
  upload_incomplete: 'Das Video ist nicht vollständig angekommen. Bitte lade es erneut hoch.',
  upload_expired: 'Der Upload hat zu lange gedauert. Die Frist für diesen Tag ist abgelaufen.',
  upload_failed: 'Der Upload wurde unterbrochen. Bitte versuche es erneut.',
  aborted: 'Der Upload wurde abgebrochen.',
  video_deleted: 'Dieses Video wurde nach der Prüfung gelöscht.',
  video_changed: 'Das Video wurde nach dem Einreichen verändert und kann nicht mehr angenommen werden.',
  video_unavailable: 'Das Video ist gerade nicht verfügbar.',
  note_too_long: 'Die Notiz darf höchstens 500 Zeichen lang sein.',
  last_admin: 'Der letzte Admin kann nicht entfernt werden. Ernenne zuerst eine weitere Person.',
  // Anmeldung
  invalid_credentials: 'E-Mail-Adresse oder Passwort ist falsch.',
  email_not_confirmed: 'Bitte bestätige zuerst deine E-Mail-Adresse. Den Link findest du in deinem Postfach.',
  user_already_exists: 'Für diese E-Mail-Adresse gibt es bereits ein Konto.',
  weak_password: 'Das Passwort ist zu schwach. Es braucht mindestens 8 Zeichen.',
  same_password: 'Das neue Passwort muss sich vom bisherigen unterscheiden.',
  email_address_invalid: 'Bitte gib eine gültige E-Mail-Adresse ein.',
  signup_disabled: 'Neue Registrierungen sind derzeit nicht möglich.',
  rate_limit: 'Zu viele Versuche. Bitte warte einen Moment.',
  user_banned: 'Dieses Konto ist gesperrt.',
}
const ALIAS: Record<string, string> = {
  PGRST301: 'not_logged_in', PGRST302: 'not_logged_in', PGRST303: 'not_logged_in', '42501': 'not_logged_in',
  session_not_found: 'not_logged_in', session_expired: 'not_logged_in', refresh_token_not_found: 'not_logged_in',
  refresh_token_already_used: 'not_logged_in', no_authorization: 'not_logged_in', bad_jwt: 'not_logged_in', user_not_found: 'not_logged_in',
  email_exists: 'user_already_exists', validation_failed: 'email_address_invalid', email_address_not_authorized: 'email_address_invalid',
  over_request_rate_limit: 'rate_limit', over_email_send_rate_limit: 'rate_limit', reauthentication_needed: 'not_logged_in',
}

const fail = (code: string) => new ApiError(MESSAGES[code] ?? UNKNOWN, code in MESSAGES ? code : 'unknown')

interface RawError { name?: string; message?: string; code?: string; status?: number }

/** Übersetzt Fehler, ohne technische Originaltexte an die Oberfläche durchzureichen. */
function toApiError(e: unknown, status?: number): ApiError {
  if (e instanceof ApiError) return e
  const { name = '', message = '', code = '', status: own } = (e ?? {}) as RawError
  const http = status ?? own
  if (code === 'P0001') return fail(message)
  const known = ALIAS[code] ?? code
  if (known in MESSAGES) return fail(known)
  if (name === 'AuthSessionMissingError') return fail('not_logged_in')
  if (name === 'AuthRetryableFetchError' || http === 0 || e instanceof TypeError || /fetch|network|load failed/i.test(message)) return fail('network')
  if (http === 401) return fail('not_logged_in')
  if (http === 429) return fail('rate_limit')
  return fail('unknown')
}

const TYPE_BY_EXTENSION: Record<string, string> = {
  mp4: 'video/mp4', m4v: 'video/x-m4v', mov: 'video/quicktime', qt: 'video/quicktime', webm: 'video/webm',
  '3gp': 'video/3gpp', '3g2': 'video/3gpp2', mkv: 'video/x-matroska',
}

/** Entfernt Codec-Angaben; fehlt der Typ, entscheidet die Dateiendung. */
export function videoType(file: { type?: string; name?: string }): string {
  const type = (file.type ?? '').split(';')[0].trim().toLowerCase()
  if (type && type !== 'application/octet-stream') return type
  return TYPE_BY_EXTENSION[file.name?.split('.').pop()?.toLowerCase() ?? ''] ?? type
}

const toSession = (s: SbSession | null): Session | null => (s ? { user_id: s.user.id, email: s.user.email ?? '' } : null)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function createSupabaseApi(): Api {
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, '')
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  if (!url || !key) throw new ApiError('Die App ist noch nicht mit dem Server verbunden.', 'not_configured')
  const sb = createClient(url, key)

  async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    const { data, error, status } = await sb.rpc(fn, args)
    if (error) throw toApiError(error, status)
    return data as T
  }

  /** Führt einen Auth-Aufruf aus und übersetzt gemeldete wie geworfene Fehler. */
  async function auth<R extends { error: unknown }>(call: Promise<R>): Promise<R> {
    const result = await call.catch((e: unknown) => { throw toApiError(e) })
    if (result.error) throw toApiError(result.error)
    return result
  }

  async function accessToken(): Promise<string> {
    const { data } = await auth(sb.auth.getSession())
    if (!data.session) throw fail('not_logged_in')
    return data.session.access_token
  }

  async function uploadResumable(file: Blob, path: string, type: string, onProgress: (f: number) => void, signal?: AbortSignal) {
    const { Upload } = await import('tus-js-client')
    if (signal?.aborted) throw fail('aborted')
    await new Promise<void>((resolve, reject) => {
      const statusOf = (e: Error | DetailedError) => ('originalResponse' in e ? e.originalResponse?.getStatus() ?? 0 : 0)
      const upload = new Upload(file as File, {
        endpoint: `${url}/storage/v1/upload/resumable`,
        chunkSize: CHUNK_BYTES,
        retryDelays: [0, 1000, 3000, 5000, 10000, 20000],
        uploadDataDuringCreation: true,
        storeFingerprintForResuming: false, // jeder Versuch hat einen neuen Pfad
        headers: { apikey: key!, 'x-upsert': 'false' },
        metadata: { bucketName: BUCKET, objectName: path, contentType: type, cacheControl: '3600' },
        onBeforeRequest: async (req: HttpRequest) => { req.setHeader('Authorization', `Bearer ${await accessToken()}`) },
        // Auch ohne Netz weiter versuchen: Mobilfunk reißt oft nur kurz ab.
        onShouldRetry: (e) => { const s = statusOf(e); return s === 0 || s === 409 || s === 423 || s === 429 || s >= 500 },
        onProgress: (sent, total) => onProgress(total ? Math.min(1, sent / total) : 0),
        onSuccess: () => { signal?.removeEventListener('abort', onAbort); resolve() },
        onError: (e) => {
          signal?.removeEventListener('abort', onAbort)
          const s = statusOf(e)
          reject(fail(s === 413 ? 'too_large' : s === 415 ? 'unsupported_type' : s === 401 ? 'not_logged_in' : s === 0 ? 'network' : 'upload_failed'))
        },
      })
      function onAbort() {
        void upload.abort().catch(() => {})
        reject(fail('aborted'))
      }
      signal?.addEventListener('abort', onAbort, { once: true })
      upload.start()
    })
  }

  return {
    async getSession() {
      const { data } = await auth(sb.auth.getSession())
      return toSession(data.session)
    },
    onSessionChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_event, s) => cb(toSession(s)))
      return () => data.subscription.unsubscribe()
    },
    async signUp(name, email, password) {
      const display_name = name.trim().replace(/\s+/g, ' ')
      if (display_name.length < 2 || display_name.length > 40) throw fail('invalid_name')
      if (password.length < 8) throw fail('weak_password')
      const { data } = await auth(sb.auth.signUp({
        email: email.trim(), password,
        options: { data: { display_name }, emailRedirectTo: `${location.origin}/dashboard` },
      }))
      return { needsConfirmation: !data.session }
    },
    async signIn(email, password) { await auth(sb.auth.signInWithPassword({ email: email.trim(), password })) },
    async signOut() { await auth(sb.auth.signOut({ scope: 'local' })) },
    async requestPasswordReset(email) {
      await auth(sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/passwort` }))
    },
    async updatePassword(password) {
      if (password.length < 8) throw fail('weak_password')
      await auth(sb.auth.updateUser({ password }))
    },

    getClock: () => rpc<Clock>('get_clock'),
    getPublicStats: () => rpc<PublicStats>('get_public_stats'),

    getProfile: () => rpc<Profile>('get_profile'),
    updateDisplayName: (name) => rpc<void>('update_display_name', { p_name: name }),
    getSettings: () => rpc<Settings>('get_settings'),
    getCalendar: () => rpc<CalendarDay[]>('get_calendar'),
    getTeam: () => rpc<TeamMember[]>('get_team'),
    getPool: () => rpc<PoolSummary>('get_pool'),
    getPenalties: (scope) => rpc<Penalty[]>('get_penalties', { p_scope: scope }),

    async submitVideo(file, { onProgress, signal }) {
      const type = videoType(file)
      if (file.size <= 0) throw fail('empty_file')
      if (file.size > MAX_BYTES) throw fail('too_large')
      if (signal?.aborted) throw fail('aborted')
      const { id, path } = await rpc<{ id: string; path: string }>('begin_submission', { p_mime: type, p_size: file.size })
      await uploadResumable(file, path, type, onProgress, signal)
      // Das Video liegt sicher auf dem Server; ein kurzer Netzausfall soll den Tag nicht kosten.
      for (let attempt = 0; ; attempt++) {
        if (signal?.aborted) throw fail('aborted')
        try { await rpc<void>('complete_submission', { p_id: id }); break } catch (e) {
          if (attempt >= 4 || !(e instanceof ApiError) || e.code !== 'network') throw e
          await wait(1000 * 2 ** attempt)
        }
      }
      onProgress(1)
    },
    async getVideoUrl(submissionId) {
      const path = await rpc<string>('get_video_path', { p_id: submissionId })
      const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS)
      if (error) {
        const known = toApiError(error)
        throw known.code === 'network' ? known : fail('video_unavailable')
      }
      return data.signedUrl
    },

    adminListSubmissions: (filter) => rpc<ReviewItem[]>('admin_list_submissions', { p_filter: filter }),
    adminStartReview: (id) => rpc<void>('admin_start_review', { p_id: id }),
    adminReview: (id, decision, note, bookPenalty) =>
      rpc<void>('admin_review', { p_id: id, p_decision: decision, p_note: note, p_book_penalty: bookPenalty }),
    adminSetPenaltyStatus: (id, status) => rpc<void>('admin_set_penalty_status', { p_id: id, p_status: status }),
    adminListProfiles: () => rpc<Profile[]>('admin_list_profiles'),
    adminUpdateProfile: (id, patch) =>
      rpc<void>('admin_update_profile', { p_id: id, p_approved: patch.approved ?? null, p_role: patch.role ?? null }),
    adminUpdateSettings: (patch) => rpc<void>('admin_update_settings', { p_patch: patch }),
    adminListExpiredVideos: () => rpc<ExpiredVideo[]>('admin_list_expired_videos'),
    async adminDeleteVideos(videos) {
      for (let i = 0; i < videos.length; i += 100) {
        const part = videos.slice(i, i + 100)
        const { error } = await sb.storage.from(BUCKET).remove(part.map((v) => v.path))
        if (error) throw toApiError(error)
        // Der Server vermerkt nur, was im Speicher wirklich nicht mehr vorhanden ist.
        await rpc<number>('admin_mark_videos_deleted', { p_ids: part.map((v) => v.id) })
      }
    },
  }
}
