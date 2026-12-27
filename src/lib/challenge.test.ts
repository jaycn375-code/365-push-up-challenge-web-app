import { describe, expect, it } from 'vitest'
import type { CalendarDay, DayStatus } from '@/api/types'
import { addDays, berlinDate, dateOfDay, dayNumberOf, END_DATE, progressOf, pushupsThrough, remaining, START_INSTANT, TOTAL_DAYS, TOTAL_PUSHUPS } from './challenge'

const cal = (st: DayStatus[]): CalendarDay[] => st.map((status, i) => ({ day: dateOfDay(i + 1), day_number: i + 1, target: i + 1, status, submission_id: null, submitted_at: null, reviewed_at: null, review_note: null, has_video: false, penalty_cents: null, penalty_status: null }))

describe('Kalenderrechnung', () => {
  it('hat 365 Tage und 66.795 Liegestütze', () => {
    expect(dateOfDay(TOTAL_DAYS)).toBe(END_DATE)
    expect(TOTAL_PUSHUPS).toBe(66795)
    expect(pushupsThrough(365)).toBe(TOTAL_PUSHUPS)
    for (let n = 1; n <= 365; n++) expect(dayNumberOf(dateOfDay(n))).toBe(n)
  })
  it('läuft über beide Zeitumstellungen', () => {
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29')
    expect(addDays('2027-10-31', 1)).toBe('2027-11-01')
  })
  it('zählt bis Mitternacht in Berlin', () => {
    expect(new Date(START_INSTANT).toISOString()).toBe('2026-12-31T23:00:00.000Z')
    expect(remaining(START_INSTANT - 90_061_000)).toEqual({ days: 1, hours: 1, minutes: 1, seconds: 1, done: false })
    expect(remaining(START_INSTANT).done).toBe(true)
    expect(berlinDate(new Date(START_INSTANT - 1000))).toBe('2026-12-31')
    expect(berlinDate(new Date(START_INSTANT))).toBe('2027-01-01')
  })
})
describe('Fortschritt', () => {
  it('lässt den offenen heutigen Tag die Serie nicht brechen', () => {
    const p = progressOf(cal(['accepted', 'penalty', 'accepted', 'submitted', 'open']), 5)
    expect(p).toMatchObject({ acceptedDays: 2, acceptedPushups: 4, pendingPushups: 4, streak: 2, bestStreak: 2, nextMilestone: 7 })
  })
  it('bricht die Serie an einem versäumten Tag', () => expect(progressOf(cal(['accepted', 'open', 'open']), 3).streak).toBe(0))
  it('ist vor dem Start leer', () => expect(progressOf(cal(['not_started']), 0)).toMatchObject({ acceptedDays: 0, streak: 0 }))
})
