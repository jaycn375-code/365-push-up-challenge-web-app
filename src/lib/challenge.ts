import type { CalendarDay, DayStatus } from '@/api/types'

export const TOTAL_DAYS = 365
export const START_DATE = '2027-01-01'
export const END_DATE = '2027-12-31'
export const TIME_ZONE = 'Europe/Berlin'
/** 1 + 2 + … + 365 */
export const TOTAL_PUSHUPS = (TOTAL_DAYS * (TOTAL_DAYS + 1)) / 2
/** 1. Januar 2027, 00:00 Uhr in Berlin (Winterzeit, UTC+1). */
export const START_INSTANT = Date.parse('2027-01-01T00:00:00+01:00')
export const MILESTONES = [7, 30, 50, 100, 150, 182, 200, 250, 300, 365] as const

/** Reine Kalenderrechnung in UTC, damit Sommerzeit keine Rolle spielt. */
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`)
export const addDays = (iso: string, n: number) =>
  new Date(utc(iso) + n * 86_400_000).toISOString().slice(0, 10)
export const dayNumberOf = (iso: string) => Math.round((utc(iso) - utc(START_DATE)) / 86_400_000) + 1
export const dateOfDay = (n: number) => addDays(START_DATE, n - 1)
export const pushupsThrough = (n: number) => (n * (n + 1)) / 2

/** Berliner Kalenderdatum eines Zeitpunkts. Nur für die Demo und Anzeigen; maßgeblich ist der Server. */
export const berlinDate = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)

export interface Remaining { days: number; hours: number; minutes: number; seconds: number; done: boolean }
export function remaining(nowMs: number, targetMs = START_INSTANT): Remaining {
  const s = Math.max(0, Math.ceil((targetMs - nowMs) / 1000))
  return { days: Math.floor(s / 86400), hours: Math.floor(s / 3600) % 24, minutes: Math.floor(s / 60) % 60, seconds: s % 60, done: s === 0 }
}

const DELIVERED: DayStatus[] = ['submitted', 'in_review', 'accepted']
export const isDelivered = (s: DayStatus) => DELIVERED.includes(s)

export interface Progress {
  acceptedDays: number
  acceptedPushups: number
  pendingPushups: number
  streak: number
  bestStreak: number
  nextMilestone: number | null
}

/** Kennzahlen aus dem serverseitig bestimmten Kalender. `today` = Tagesnummer (0 vor Start). */
export function progressOf(days: CalendarDay[], today: number): Progress {
  let acceptedDays = 0, acceptedPushups = 0, pendingPushups = 0, run = 0, bestStreak = 0, streak = 0
  for (const d of days) {
    if (d.day_number > today) break
    if (d.status === 'accepted') { acceptedDays++; acceptedPushups += d.target }
    else if (isDelivered(d.status)) pendingPushups += d.target
    if (isDelivered(d.status)) { run++; bestStreak = Math.max(bestStreak, run) }
    // Der heutige, noch offene Tag bricht die Serie nicht.
    else if (d.day_number < today || d.status !== 'open') run = 0
    streak = run
  }
  return {
    acceptedDays, acceptedPushups, pendingPushups, streak, bestStreak,
    nextMilestone: MILESTONES.find((m) => m > acceptedDays) ?? null,
  }
}

export const STATUS_LABEL: Record<DayStatus, string> = {
  not_started: 'Noch nicht gestartet', open: 'Offen', submitted: 'Video eingereicht',
  in_review: 'In Prüfung', accepted: 'Akzeptiert', rejected: 'Abgelehnt', penalty: 'Strafbuchung',
}
