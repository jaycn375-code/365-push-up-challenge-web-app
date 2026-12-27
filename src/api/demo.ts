/** Vorführ-Backend im Arbeitsspeicher. Alle Personen und Zahlen sind erfunden; nichts wird gespeichert oder versendet. */
import { addDays, dateOfDay, END_DATE, isDelivered, progressOf, pushupsThrough, START_DATE, START_INSTANT, TOTAL_DAYS } from '@/lib/challenge'
import { ApiError, type Api, type CalendarDay, type DayStatus, type Penalty, type PenaltyStatus, type Profile, type ReviewItem, type Session, type Settings } from './types'

export type Scene = 'before' | 'mid' | 'final'
const SCENE_DAY: Record<Scene, number> = { before: 0, mid: 47, final: 365 }
const wait = (ms = 220) => new Promise((r) => setTimeout(r, ms))

let scene: Scene = 'before'
let offset = 0 // Demo-Uhr minus Geräteuhr
let session: Session | null = null
let days: CalendarDay[] = []
let penalties: Penalty[] = []
let reviews: ReviewItem[] = []
let settings: Settings = { penalty_cents: 200, week_penalty_cents: 1000, video_retention_days: 14 }
let profiles: Profile[] = []
const videos = new Map<string, string>()
const sessionSubs = new Set<(s: Session | null) => void>()
const sceneSubs = new Set<() => void>()

const NAMES = ['Du', 'Mika', 'Jona', 'Alex', 'Sam', 'Robin']
const now = () => new Date(Date.now() + offset)
const at = (day: string, h: number) => new Date(Date.parse(`${day}T00:00:00Z`) + h * 3_600_000).toISOString()

function dayStatusFor(person: number, n: number, today: number): DayStatus {
  if (n > today || today === 0) return 'not_started'
  if (n === today) return person === 0 ? 'open' : person % 2 ? 'submitted' : 'open'
  const x = (n * 37 + person * 101) % 97
  if (person === 0 ? n === 12 || n === 200 : x < 3) return 'penalty'
  if (person === 0 && n === 29) return 'rejected'
  if (n > today - 2) return n === today - 1 ? 'submitted' : 'in_review'
  return 'accepted'
}

function build(next: Scene) {
  scene = next
  const today = SCENE_DAY[scene]
  // Demo-Uhr: vor dem Start läuft der echte Countdown, sofern er noch nicht abgelaufen ist.
  offset = today ? Date.parse(`${dateOfDay(today)}T17:20:00Z`) - Date.now() : Date.now() < START_INSTANT ? 0 : START_INSTANT - 5 * 86_400_000 - Date.now()
  days = []; penalties = []; reviews = []
  profiles = NAMES.map((display_name, i) => ({
    id: `p${i}`, display_name, role: i === 0 ? 'admin' : 'participant', approved: i < 5, starts_on: i < 5 ? START_DATE : null, created_at: '2026-12-20T10:00:00Z',
  }))
  NAMES.slice(0, 5).forEach((name, p) => {
    for (let n = 1; n <= TOTAL_DAYS; n++) {
      const day = dateOfDay(n)
      const status = dayStatusFor(p, n, today)
      const delivered = isDelivered(status) || status === 'rejected'
      const id = `s${p}-${n}`
      let pen: PenaltyStatus | null = null
      if (status === 'penalty') {
        pen = n < today - 20 ? 'paid' : 'open'
        penalties.push({ id: `f${p}-${n}`, user_id: `p${p}`, display_name: name, day, day_number: n, amount_cents: 200, reason: 'missing_video', status: pen, created_at: at(addDays(day, 1), 0), settled_at: pen === 'paid' ? at(addDays(day, 4), 12) : null })
      }
      if (delivered && n > today - 20) reviews.push({ id, user_id: `p${p}`, display_name: name, day, day_number: n, target: n, status: status as ReviewItem['status'], submitted_at: at(day, 17), reviewed_at: status === 'accepted' || status === 'rejected' ? at(day, 20) : null, review_note: status === 'rejected' ? 'Video bricht nach der Hälfte ab.' : null, size_bytes: 9_400_000 + n * 31_000, has_video: delivered && n > today - 14 })
      if (p === 0) days.push({ day, day_number: n, target: n, status, submission_id: delivered ? id : null, submitted_at: delivered ? at(day, 17) : null, reviewed_at: status === 'accepted' || status === 'rejected' ? at(day, 20) : null, review_note: status === 'rejected' ? 'Video bricht nach der Hälfte ab.' : null, has_video: delivered && n > today - 14, penalty_cents: pen ? 200 : null, penalty_status: pen })
    }
  })
}
build('before')

export const demoControl = {
  get scene() { return scene },
  setScene(s: Scene) { build(s); sceneSubs.forEach((f) => f()) },
  onScene(f: () => void) { sceneSubs.add(f); return () => { sceneSubs.delete(f) } },
}

const setSession = (s: Session | null) => { session = s; sessionSubs.forEach((f) => f(s)) }
const today = () => SCENE_DAY[scene]
const patchDay = (n: number, p: Partial<CalendarDay>) => { days = days.map((d) => (d.day_number === n ? { ...d, ...p } : d)) }
const patchReview = (id: string, p: Partial<ReviewItem>) => { reviews = reviews.map((r) => (r.id === id ? { ...r, ...p } : r)) }

export const demoApi: Api = {
  async getSession() { return session },
  onSessionChange(cb) { sessionSubs.add(cb); return () => { sessionSubs.delete(cb) } },
  async signUp(name) { await wait(); profiles[0] = { ...profiles[0]!, display_name: name.trim() || 'Du' }; setSession({ user_id: 'p0', email: 'demo@example.com' }); return { needsConfirmation: false } },
  async signIn() { await wait(); setSession({ user_id: 'p0', email: 'demo@example.com' }) },
  async signOut() { setSession(null) },
  async requestPasswordReset() { await wait() },
  async updatePassword() { await wait() },

  async getClock() {
    const n = today()
    return { now: now().toISOString(), today: n ? dateOfDay(n) : addDays(START_DATE, -Math.max(1, Math.ceil((START_INSTANT - now().getTime()) / 86_400_000))), phase: n ? 'active' : 'before', day_number: n, target: n, start_date: START_DATE, end_date: END_DATE }
  },
  async getPublicStats() { const t = await this.getTeam(); return { participants: t.length, pushups: t.reduce((a, m) => a + m.pushups, 0), accepted_days: t.reduce((a, m) => a + m.accepted_days, 0), penalty_cents: settings.penalty_cents, week_penalty_cents: settings.week_penalty_cents } },
  async getProfile() { return profiles[0]! },
  async updateDisplayName(name) { await wait(); profiles[0] = { ...profiles[0]!, display_name: name } },
  async getSettings() { return settings },
  async getCalendar() { await wait(120); return days },
  async getTeam() {
    const n = today()
    return profiles.filter((p) => p.approved).map((p, i) => {
      if (i === 0) { const g = progressOf(days, n); return { id: p.id, display_name: p.display_name, accepted_days: g.acceptedDays, submitted_days: days.filter((d) => isDelivered(d.status)).length, pushups: g.acceptedPushups, streak: g.streak, today_done: n > 0 && isDelivered(days[n - 1]!.status) } }
      let accepted = 0, sub = 0, push = 0, streak = 0
      for (let d = 1; d <= n; d++) { const s = dayStatusFor(i, d, n); if (s === 'accepted') { accepted++; push += d } if (isDelivered(s)) { sub++; streak++ } else if (d < n) streak = 0 }
      return { id: p.id, display_name: p.display_name, accepted_days: accepted, submitted_days: sub, pushups: Math.min(push, pushupsThrough(n)), streak, today_done: n > 0 && isDelivered(dayStatusFor(i, n, n)) }
    })
  },
  async getPool() {
    const sum = (f: (p: Penalty) => boolean) => penalties.filter(f).reduce((a, p) => a + p.amount_cents, 0)
    const mine = (p: Penalty) => p.user_id === 'p0'
    return { total_cents: sum((p) => p.status !== 'waived'), open_cents: sum((p) => p.status === 'open'), paid_cents: sum((p) => p.status === 'paid'), my_total_cents: sum((p) => mine(p) && p.status !== 'waived'), my_open_cents: sum((p) => mine(p) && p.status === 'open'), my_paid_cents: sum((p) => mine(p) && p.status === 'paid') }
  },
  async getPenalties(scope) { return penalties.filter((p) => scope === 'all' || p.user_id === 'p0').sort((a, b) => b.day_number - a.day_number) },
  async submitVideo(file, { onProgress, signal }) {
    const n = today()
    if (!n) throw new ApiError('Die Challenge startet am 1. Januar 2027. Vorher sind keine Einreichungen möglich.', 'not_active')
    for (let i = 1; i <= 24; i++) { await wait(70); if (signal?.aborted) throw new ApiError('Upload abgebrochen.', 'aborted'); onProgress(i / 24) }
    const id = `s0-${n}`
    videos.set(id, URL.createObjectURL(file))
    const sent = now().toISOString()
    patchDay(n, { status: 'submitted', submission_id: id, submitted_at: sent, reviewed_at: null, review_note: null, has_video: true })
    reviews = [{ id, user_id: 'p0', display_name: profiles[0]!.display_name, day: dateOfDay(n), day_number: n, target: n, status: 'submitted', submitted_at: sent, reviewed_at: null, review_note: null, size_bytes: file.size, has_video: true }, ...reviews.filter((r) => r.id !== id)]
  },
  async getVideoUrl(id) { const v = videos.get(id) ?? (days.some((d) => d.submission_id === id && d.has_video) || reviews.some((r) => r.id === id && r.has_video) ? `${import.meta.env.BASE_URL}media/hero.mp4` : null); if (!v) throw new ApiError('In der Demo ist für diesen Tag kein Video hinterlegt.', 'no_video'); return v },

  async adminListSubmissions(f) { return reviews.filter((r) => (r.status === 'submitted' || r.status === 'in_review') === (f === 'pending')).sort((a, b) => (f === 'pending' ? 1 : -1) * (a.day_number - b.day_number)) },
  async adminStartReview(id) { patchReview(id, { status: 'in_review' }); if (id.startsWith('s0-')) patchDay(+id.slice(3), { status: 'in_review' }) },
  async adminReview(id, decision, note, book) {
    await wait()
    const r = reviews.find((x) => x.id === id); if (!r) return
    const t = now().toISOString()
    patchReview(id, { status: decision, review_note: note || null, reviewed_at: t })
    const booked = decision === 'rejected' && book && settings.penalty_cents !== null
    if (booked) penalties.push({ id: `f-${id}`, user_id: r.user_id, display_name: r.display_name, day: r.day, day_number: r.day_number, amount_cents: settings.penalty_cents!, reason: 'rejected_video', status: 'open', created_at: t, settled_at: null })
    if (r.user_id === 'p0') patchDay(r.day_number, { status: booked ? 'penalty' : decision, reviewed_at: t, review_note: note || null, penalty_cents: booked ? settings.penalty_cents : null, penalty_status: booked ? 'open' : null })
  },
  async adminSetPenaltyStatus(id, status) {
    await wait()
    penalties = penalties.map((p) => (p.id === id ? { ...p, status, settled_at: status === 'open' ? null : now().toISOString() } : p))
    const p = penalties.find((x) => x.id === id)
    if (p?.user_id === 'p0') patchDay(p.day_number, { penalty_status: status })
  },
  async adminListProfiles() { return profiles },
  async adminUpdateProfile(id, patch) { await wait(); if (id === 'p0' && patch.role === 'participant') throw new ApiError('Der letzte Admin kann seine Rolle nicht abgeben.', 'last_admin'); profiles = profiles.map((p) => (p.id === id ? { ...p, ...patch } : p)) },
  async adminUpdateSettings(patch) { await wait(); settings = { ...settings, ...patch } },
  async adminListExpiredVideos() { return [] },
  async adminDeleteVideos() {},
}
