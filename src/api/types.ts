/** Datenvertrag zwischen Oberfläche und Backend. Alle Kalendertage sind Berliner Tage (YYYY-MM-DD). */

export type Phase = 'before' | 'active' | 'finished'

/** Vom Server berechnet – nie aus der Geräteuhr ableiten. */
export interface Clock {
  now: string // ISO-Zeitpunkt des Servers
  today: string // Berliner Datum
  phase: Phase
  day_number: number // 0 vor dem Start, 1–365, 365 nach Ende
  target: number // Liegestütze heute, 0 außerhalb der Challenge
  start_date: string
  end_date: string
}

export type DayStatus =
  | 'not_started' // Tag liegt in der Zukunft
  | 'open' // heute, oder vergangen ohne Video und (noch) ohne Buchung
  | 'submitted'
  | 'in_review'
  | 'accepted'
  | 'rejected'
  | 'penalty'

export type PenaltyStatus = 'open' | 'paid' | 'waived'

export interface CalendarDay {
  day: string
  day_number: number
  target: number
  status: DayStatus
  submission_id: string | null
  submitted_at: string | null
  reviewed_at: string | null
  review_note: string | null
  has_video: boolean // false, wenn nie hochgeladen oder nach Aufbewahrungsfrist gelöscht
  penalty_cents: number | null
  penalty_status: PenaltyStatus | null
}

export interface Profile {
  id: string
  display_name: string
  role: 'participant' | 'admin'
  approved: boolean
  starts_on: string | null
  created_at: string
}

export interface TeamMember {
  id: string
  display_name: string
  accepted_days: number
  submitted_days: number // eingereicht + in Prüfung + akzeptiert
  pushups: number // Summe der akzeptierten Tagesziele
  streak: number
  today_done: boolean
}

export interface PublicStats {
  participants: number
  pushups: number
  accepted_days: number
  penalty_cents: number | null
  week_penalty_cents: number | null
}

export interface Penalty {
  id: string
  user_id: string
  display_name: string
  day: string
  day_number: number
  amount_cents: number
  reason: 'missing_video' | 'rejected_video' | 'missed_week'
  status: PenaltyStatus
  created_at: string
  settled_at: string | null
}

export interface PoolSummary {
  total_cents: number // offen + bezahlt, ohne erlassene
  open_cents: number
  paid_cents: number
  my_total_cents: number
  my_open_cents: number
  my_paid_cents: number
}

export interface Settings {
  penalty_cents: number | null // null = noch nicht festgelegt, dann wird nichts gebucht
  week_penalty_cents: number | null // Zuschlag je 7 Fehltage am Stück, null = aus
  video_retention_days: number | null // null = Videos nie zum Löschen vorschlagen
}

export interface ReviewItem {
  id: string
  user_id: string
  display_name: string
  day: string
  day_number: number
  target: number
  status: 'submitted' | 'in_review' | 'accepted' | 'rejected'
  submitted_at: string
  reviewed_at: string | null
  review_note: string | null
  size_bytes: number | null
  has_video: boolean
}

export interface ExpiredVideo { id: string; path: string; size_bytes: number | null }

export interface Session { user_id: string; email: string }

export interface UploadOptions {
  onProgress: (fraction: number) => void
  signal?: AbortSignal
}

/** Fehler mit deutschem, direkt anzeigbarem Text. */
export class ApiError extends Error {
  constructor(message: string, public code = 'unknown') { super(message); this.name = 'ApiError' }
}

export interface Api {
  // Anmeldung
  getSession(): Promise<Session | null>
  onSessionChange(cb: (s: Session | null) => void): () => void
  signUp(name: string, email: string, password: string): Promise<{ needsConfirmation: boolean }>
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  requestPasswordReset(email: string): Promise<void>
  updatePassword(password: string): Promise<void>

  // Öffentlich
  getClock(): Promise<Clock>
  getPublicStats(): Promise<PublicStats>

  // Teilnehmer
  getProfile(): Promise<Profile>
  updateDisplayName(name: string): Promise<void>
  getSettings(): Promise<Settings>
  getCalendar(): Promise<CalendarDay[]> // immer 365 Einträge, aufsteigend
  getTeam(): Promise<TeamMember[]>
  getPool(): Promise<PoolSummary>
  getPenalties(scope: 'mine' | 'all'): Promise<Penalty[]> // 'all' nur Admin
  /** Reserviert den heutigen Tag serverseitig, lädt hoch und schließt ab. */
  submitVideo(file: Blob, opts: UploadOptions): Promise<void>
  /** Kurzlebige, signierte Adresse; nur eigene Videos oder Admin. */
  getVideoUrl(submissionId: string): Promise<string>

  // Admin
  adminListSubmissions(filter: 'pending' | 'reviewed'): Promise<ReviewItem[]>
  adminStartReview(id: string): Promise<void>
  adminReview(id: string, decision: 'accepted' | 'rejected', note: string, bookPenalty: boolean): Promise<void>
  adminSetPenaltyStatus(id: string, status: PenaltyStatus): Promise<void>
  adminListProfiles(): Promise<Profile[]>
  adminUpdateProfile(id: string, patch: { approved?: boolean; role?: Profile['role'] }): Promise<void>
  adminUpdateSettings(patch: Partial<Settings>): Promise<void>
  adminListExpiredVideos(): Promise<ExpiredVideo[]>
  adminDeleteVideos(videos: ExpiredVideo[]): Promise<void>
}
