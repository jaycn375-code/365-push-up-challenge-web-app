import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { dateOfDay, TOTAL_PUSHUPS } from '@/lib/challenge'
import type { CalendarDay, Clock, Penalty, PoolSummary, TeamMember } from '@/api/types'
import { berlin, resetClock, setNow, sql, sqlJson } from './db'
import { anon, begin, createUser, rpc, serviceClient, submit, upload, wipe, type User } from './helpers'

const clock = () => rpc<Clock>({ sb: anon() }, 'get_clock')
const calendar = (u: User) => rpc<CalendarDay[]>(u, 'get_calendar')
const statusOf = async (u: User, n: number) => (await calendar(u))[n - 1].status
const setPenalty = (cents: number | null) => sql(`update public.settings set penalty_cents = ${cents ?? 'null'}`)
const penalties = (u: User) => sqlJson<{ day: string; amount_cents: number; reason: string; status: string }>(
  `select day, amount_cents, reason, status from public.penalties where user_id = '${u.id}' order by day`)
const review = (admin: User, id: string, decision: string, book = false) =>
  rpc(admin, 'admin_review', { p_id: id, p_decision: decision, p_note: 'Notiz', p_book_penalty: book })

afterAll(() => { wipe(); resetClock() })

describe('Uhr und Tagesziele', () => {
  it.each([
    ['2026-12-31 23:59:59', '2026-12-31', 'before', 0, 0],
    ['2027-01-01 00:00:00', '2027-01-01', 'active', 1, 1],
    ['2027-03-27 23:59:59', '2027-03-27', 'active', 86, 86],
    ['2027-03-28 00:00:00', '2027-03-28', 'active', 87, 87],
    ['2027-03-28 23:59:59', '2027-03-28', 'active', 87, 87],
    ['2027-03-29 00:00:00', '2027-03-29', 'active', 88, 88],
    ['2027-10-30 23:59:59', '2027-10-30', 'active', 303, 303],
    ['2027-10-31 00:00:00', '2027-10-31', 'active', 304, 304],
    ['2027-10-31 23:59:59', '2027-10-31', 'active', 304, 304],
    ['2027-11-01 00:00:00', '2027-11-01', 'active', 305, 305],
    ['2027-12-31 23:59:59', '2027-12-31', 'active', 365, 365],
    ['2028-01-01 00:00:00', '2028-01-01', 'finished', 365, 0],
  ])('%s Berlin', async (time, today, phase, day_number, target) => {
    berlin(time)
    expect(await clock()).toMatchObject({ today, phase, day_number, target, start_date: '2027-01-01', end_date: '2027-12-31' })
  })

  it('rechnet in Berliner Zeit statt UTC', async () => {
    setNow('2026-12-31T22:59:59Z')
    expect((await clock()).phase).toBe('before')
    setNow('2026-12-31T23:00:00Z')
    expect(await clock()).toMatchObject({ phase: 'active', day_number: 1 })
    setNow('2027-07-01T22:00:00Z') // Sommerzeit: UTC+2
    expect((await clock()).today).toBe('2027-07-02')
  })

  it('liefert an allen 365 Tagen das richtige Ziel, morgens wie abends', () => {
    sql(`create or replace function private.now() returns timestamptz language sql stable set search_path = '' as $f$ select current_setting('test.now')::timestamptz $f$`)
    const rows = JSON.parse(sql(`do $$ declare r jsonb := '[]'; t text; begin
        for n in 0..364 loop foreach t in array array['00:00:00', '23:59:59'] loop
          perform set_config('test.now', (date '2027-01-01' + n) || ' ' || t || ' Europe/Berlin', false);
          r := r || jsonb_build_array(public.get_clock());
        end loop; end loop;
        perform set_config('test.result', r::text, false);
      end $$; select current_setting('test.result')`)) as Clock[]
    expect(rows).toHaveLength(730)
    rows.forEach((c, i) => {
      const n = Math.floor(i / 2) + 1
      expect(c).toMatchObject({ today: dateOfDay(n), day_number: n, target: n, phase: 'active' })
    })
  })
})

describe('Kalender, Nachweise und Strafen', () => {
  let admin: User, a: User, b: User
  beforeEach(async () => {
    wipe()
    berlin('2026-12-20 12:00:00')
    admin = createUser('Admin')
    a = createUser('Anna')
    b = createUser('Ben')
    await rpc(admin, 'admin_update_profile', { p_id: a.id, p_approved: true })
  })

  it('zeigt vor dem Start 365 Tage, nichts versäumt, nichts gebucht, kein Upload', async () => {
    setPenalty(500)
    berlin('2026-12-31 23:59:59')
    const days = await calendar(a)
    expect(days).toHaveLength(365)
    expect(days.every((d) => d.status === 'not_started')).toBe(true)
    expect(days.map((d) => d.day)).toEqual(Array.from({ length: 365 }, (_, i) => dateOfDay(i + 1)))
    expect(days.reduce((s, d) => s + d.target, 0)).toBe(TOTAL_PUSHUPS)
    expect(TOTAL_PUSHUPS).toBe(66795)
    expect(penalties(a)).toEqual([])
    await expect(begin(a)).rejects.toThrow('challenge_not_started')
  })

  it('bucht am ersten Tag nichts und ab Tag 2 genau den versäumten Tag, beliebig oft aufgerufen', async () => {
    setPenalty(500)
    berlin('2027-01-01 23:59:59')
    expect(await statusOf(a, 1)).toBe('open')
    expect(penalties(a)).toEqual([])
    berlin('2027-01-02 00:00:00')
    await Promise.all([1, 2, 3, 4, 5].map(() => calendar(a)))
    sql('select private.book_missing_penalties(); select private.book_missing_penalties()')
    expect(penalties(a)).toEqual([{ day: '2027-01-01', amount_cents: 500, reason: 'missing_video', status: 'open' }])
    expect(await statusOf(a, 1)).toBe('penalty')
    expect(await statusOf(a, 2)).toBe('open')
    expect(await statusOf(a, 3)).toBe('not_started')
    expect(penalties(b)).toEqual([]) // nicht freigeschaltet
  })

  it('bucht ohne Betrag nichts, holt nach dem Festlegen nach und lässt Gebuchtes unverändert', async () => {
    berlin('2027-01-04 10:00:00')
    expect((await calendar(a)).slice(0, 5).map((d) => d.status)).toEqual(['open', 'open', 'open', 'open', 'not_started'])
    expect(penalties(a)).toEqual([])
    await rpc(admin, 'admin_update_settings', { p_patch: { penalty_cents: 200 } })
    expect(penalties(a).map((p) => p.day)).toEqual(['2027-01-01', '2027-01-02', '2027-01-03'])
    await rpc(admin, 'admin_update_settings', { p_patch: { penalty_cents: 900 } })
    berlin('2027-01-05 10:00:00')
    await calendar(a)
    expect(penalties(a).map((p) => p.amount_cents)).toEqual([200, 200, 200, 900])
    await rpc(admin, 'admin_update_settings', { p_patch: { video_retention_days: null } })
    expect(await rpc(a, 'get_settings')).toEqual({ penalty_cents: 900, week_penalty_cents: null, video_retention_days: null })
    await rpc(admin, 'admin_update_settings', { p_patch: { penalty_cents: null } })
    berlin('2027-01-06 10:00:00')
    await calendar(a)
    expect(penalties(a)).toHaveLength(4)
    for (const p_patch of [{ penalty_cents: 0 }, { penalty_cents: -5 }, { penalty_cents: 'x' }, { penalty_cents: 1.5 }, { penalty_cents: 99999999999 }])
      await expect(rpc(admin, 'admin_update_settings', { p_patch })).rejects.toThrow('invalid_settings')
  })

  const week = (cents: number | null) => sql(`update public.settings set week_penalty_cents = ${cents ?? 'null'}`)
  const extra = (u: User) => penalties(u).filter((p) => p.reason === 'missed_week').map((p) => [p.day, p.amount_cents])

  it('bucht den Zuschlag erst nach sieben Fehltagen am Stück, je volle Woche einmal', async () => {
    setPenalty(200); week(1000)
    berlin('2027-01-07 23:59:59')
    await calendar(a)
    expect(extra(a)).toEqual([])
    berlin('2027-01-08 00:00:00')
    await Promise.all([1, 2, 3, 4].map(() => calendar(a)))
    expect(extra(a)).toEqual([['2027-01-07', 1000]])
    expect(penalties(a).reduce((s, p) => s + p.amount_cents, 0)).toBe(2400)
    expect((await calendar(a))).toHaveLength(365)
    berlin('2027-01-14 12:00:00')
    await calendar(a)
    expect(extra(a)).toHaveLength(1)
    berlin('2027-01-15 12:00:00')
    await calendar(a)
    expect(extra(a)).toEqual([['2027-01-07', 1000], ['2027-01-14', 1000]])
    expect(await rpc(a, 'get_pool')).toMatchObject({ my_open_cents: 4800 })
  })

  it('beginnt die Reihe nach einem Video neu und bucht erlassene Zuschläge nicht erneut', async () => {
    setPenalty(200); week(1000)
    berlin('2027-01-04 12:00:00')
    await submit(a)
    berlin('2027-01-11 12:00:00')
    await calendar(a)
    expect(extra(a)).toEqual([])
    berlin('2027-01-12 00:00:00')
    await calendar(a)
    expect(extra(a)).toEqual([['2027-01-11', 1000]])
    sql(`update public.penalties set status = 'waived', settled_at = private.now() where kind = 'week' or day = '2027-01-06'`)
    berlin('2027-01-14 12:00:00')
    await calendar(a)
    expect(extra(a)).toHaveLength(1)
  })

  it('prüft den Zuschlag und lässt sich abschalten', async () => {
    for (const week_penalty_cents of [0, -1, 'x', 1.5])
      await expect(rpc(admin, 'admin_update_settings', { p_patch: { week_penalty_cents } })).rejects.toThrow('invalid_settings')
    await rpc(admin, 'admin_update_settings', { p_patch: { penalty_cents: 200, week_penalty_cents: null } })
    berlin('2027-01-09 12:00:00')
    await calendar(a)
    expect(extra(a)).toEqual([])
    await rpc(admin, 'admin_update_settings', { p_patch: { week_penalty_cents: 1000 } })
    expect(extra(a)).toEqual([['2027-01-07', 1000]])
  })

  it('beginnt für später Freigeschaltete erst am Tag der Freischaltung', async () => {
    setPenalty(500)
    berlin('2027-02-10 09:00:00')
    await rpc(admin, 'admin_update_profile', { p_id: b.id, p_approved: true })
    expect(await rpc(b, 'get_profile')).toMatchObject({ approved: true, starts_on: '2027-02-10' })
    expect(await rpc(a, 'get_profile')).toMatchObject({ starts_on: '2027-01-01' })
    berlin('2027-02-12 09:00:00')
    expect((await calendar(b)).slice(39, 44).map((d) => d.status)).toEqual(['not_started', 'penalty', 'penalty', 'open', 'not_started'])
    expect(penalties(b)).toHaveLength(2)
  })

  it('bucht das ganze Jahr genau einmal je Tag und danach nichts mehr', async () => {
    setPenalty(100)
    berlin('2028-03-01 12:00:00')
    await calendar(a)
    expect(penalties(a)).toHaveLength(365)
    expect(await rpc<PoolSummary>(a, 'get_pool')).toMatchObject({ my_total_cents: 36500, total_cents: 73000 })
    expect(await rpc<Penalty[]>(admin, 'get_penalties', { p_scope: 'all' })).toHaveLength(730)
    await expect(begin(a)).rejects.toThrow('challenge_finished')
  })

  it('zählt einen nur begonnenen Upload nicht, lässt ihn aber bis 2 Stunden über Mitternacht zu', async () => {
    setPenalty(500)
    berlin('2027-01-01 23:59:00')
    const r = await begin(a)
    berlin('2027-01-02 00:30:00')
    expect(await statusOf(a, 1)).toBe('open')
    expect(penalties(a)).toEqual([])
    await expect(rpc(a, 'complete_submission', { p_id: r.id })).rejects.toThrow('upload_incomplete')
    expect((await upload(a, r.path)).error).toBeNull()
    berlin('2027-01-02 01:59:00')
    await rpc(a, 'complete_submission', { p_id: r.id })
    await rpc(a, 'complete_submission', { p_id: r.id }) // wiederholbar
    expect(await statusOf(a, 1)).toBe('submitted')
    expect(await statusOf(a, 2)).toBe('open')
    berlin('2027-01-02 12:00:00')
    await calendar(a)
    expect(penalties(a)).toEqual([])
  })

  it('verwirft einen Upload nach Ablauf der 2 Stunden', async () => {
    setPenalty(500)
    berlin('2027-01-01 23:59:00')
    const r = await begin(a)
    await upload(a, r.path)
    berlin('2027-01-02 01:59:01')
    await expect(rpc(a, 'complete_submission', { p_id: r.id })).rejects.toThrow('upload_expired')
    expect(await statusOf(a, 1)).toBe('penalty')
  })

  it('erlaubt am selben Tag auch nach mehr als 2 Stunden den Abschluss', async () => {
    berlin('2027-01-01 08:00:00')
    const r = await begin(a)
    await upload(a, r.path)
    berlin('2027-01-01 20:00:00')
    await rpc(a, 'complete_submission', { p_id: r.id })
    expect(await statusOf(a, 1)).toBe('submitted')
  })

  it('nimmt den letzten Tag auch nach Jahreswechsel noch an', async () => {
    berlin('2027-12-31 23:59:59')
    const r = await begin(a)
    await upload(a, r.path)
    berlin('2028-01-01 00:10:00')
    await rpc(a, 'complete_submission', { p_id: r.id })
    expect(await statusOf(a, 365)).toBe('submitted')
  })

  it('erlaubt Ersetzen nur bei laufendem Upload oder Ablehnung', async () => {
    berlin('2027-01-01 10:00:00')
    const first = await begin(a)
    const second = await begin(a)
    expect(second.id).toBe(first.id)
    expect(second.path).not.toBe(first.path)
    expect((await upload(a, first.path)).error).not.toBeNull()
    await upload(a, second.path)
    await rpc(a, 'complete_submission', { p_id: second.id })
    await expect(begin(a)).rejects.toThrow('already_submitted')
    await rpc(admin, 'admin_start_review', { p_id: second.id })
    expect(await statusOf(a, 1)).toBe('in_review')
    await expect(begin(a)).rejects.toThrow('already_submitted')
    await review(admin, second.id, 'rejected')
    await begin(a)
    expect(await statusOf(a, 1)).toBe('rejected') // bis der neue Upload fertig ist
    await submit(a)
    expect((await calendar(a))[0]).toMatchObject({ status: 'submitted', reviewed_at: null, review_note: null, has_video: true })
    await review(admin, second.id, 'accepted')
    await expect(begin(a)).rejects.toThrow('already_submitted')
  })

  it('bucht bei Ablehnung nur auf Wunsch des Admins und erlässt bei späterer Annahme', async () => {
    setPenalty(300)
    berlin('2027-01-01 10:00:00')
    const ra = await submit(a)
    const rAdmin = await submit(admin)
    await review(admin, ra.id, 'rejected', false)
    await review(admin, rAdmin.id, 'rejected', true)
    berlin('2027-01-02 10:00:00')
    expect(await statusOf(a, 1)).toBe('rejected')
    expect(penalties(a)).toEqual([])
    expect(await statusOf(admin, 1)).toBe('penalty')
    expect(penalties(admin)).toEqual([{ day: '2027-01-01', amount_cents: 300, reason: 'rejected_video', status: 'open' }])
    await review(admin, rAdmin.id, 'accepted')
    expect((await calendar(admin))[0]).toMatchObject({ status: 'accepted', penalty_status: 'waived' })
    expect(await rpc(a, 'get_pool')).toMatchObject({ total_cents: 0 })
    await review(admin, rAdmin.id, 'rejected', true)
    expect(penalties(admin)[0].status).toBe('open')
  })

  it('merkt eine Ablehnung mit Strafe vor, solange kein Betrag feststeht', async () => {
    berlin('2027-01-01 10:00:00')
    const r = await submit(a)
    await review(admin, r.id, 'rejected', true)
    berlin('2027-01-02 10:00:00')
    expect(await statusOf(a, 1)).toBe('rejected')
    await rpc(admin, 'admin_update_settings', { p_patch: { penalty_cents: 250 } })
    expect(penalties(a)).toEqual([{ day: '2027-01-01', amount_cents: 250, reason: 'rejected_video', status: 'open' }])
  })

  it('führt die Strafkasse über offen, bezahlt und erlassen', async () => {
    setPenalty(100)
    berlin('2027-01-04 10:00:00')
    const mine = await rpc<Penalty[]>(a, 'get_penalties', { p_scope: 'mine' })
    expect(mine.map((p) => p.day_number)).toEqual([3, 2, 1])
    await rpc(admin, 'admin_set_penalty_status', { p_id: mine[0].id, p_status: 'paid' })
    await rpc(admin, 'admin_set_penalty_status', { p_id: mine[1].id, p_status: 'waived' })
    expect(await rpc(a, 'get_pool')).toEqual({ total_cents: 500, open_cents: 400, paid_cents: 100, my_total_cents: 200, my_open_cents: 100, my_paid_cents: 100 })
    const days = await calendar(a) // Erlassenes wird nicht erneut gebucht
    expect(days.slice(0, 3).map((d) => [d.status, d.penalty_status])).toEqual([['penalty', 'open'], ['open', 'waived'], ['penalty', 'paid']])
  })

  it('berechnet Team, Serie und öffentliche Zahlen', async () => {
    const ids: string[] = []
    for (const n of [1, 2, 3]) { berlin(`2027-01-0${n} 10:00:00`); ids.push((await submit(a)).id) }
    await review(admin, ids[1], 'accepted')
    await review(admin, ids[2], 'accepted')
    let me = (await rpc<TeamMember[]>(a, 'get_team')).find((m) => m.id === a.id)
    expect(me).toEqual({ id: a.id, display_name: 'Anna', accepted_days: 2, submitted_days: 3, pushups: 5, streak: 3, today_done: true })
    berlin('2027-01-04 10:00:00')
    me = (await rpc<TeamMember[]>(a, 'get_team')).find((m) => m.id === a.id)
    expect(me).toMatchObject({ streak: 3, today_done: false })
    berlin('2027-01-05 10:00:00')
    const team = await rpc<TeamMember[]>(a, 'get_team')
    expect(team.find((m) => m.id === a.id)).toMatchObject({ streak: 0 })
    expect(team).toHaveLength(2) // Ben ist nicht freigeschaltet
    expect(await rpc({ sb: anon() }, 'get_public_stats')).toEqual({ participants: 2, pushups: 5, accepted_days: 2, penalty_cents: null, week_penalty_cents: null })
  })

  it('beginnt nach Sperre und erneuter Freischaltung neu, ohne Tage dazwischen zu bestrafen', async () => {
    setPenalty(100)
    berlin('2027-01-03 10:00:00')
    await rpc(admin, 'admin_update_profile', { p_id: a.id, p_approved: false })
    expect(penalties(a)).toHaveLength(2)
    berlin('2027-01-10 10:00:00')
    await rpc(admin, 'admin_update_profile', { p_id: a.id, p_approved: true })
    await calendar(a)
    expect(penalties(a)).toHaveLength(2)
  })
})

describe('Registrierung', () => {
  beforeAll(() => berlin('2026-12-20 12:00:00'))
  beforeEach(wipe)

  it('macht nur den ersten Nutzer zum Admin, auch wenn dieser später gelöscht wird', async () => {
    const first = createUser('Erste')
    const second = createUser('Zweite')
    expect(await rpc(first, 'get_profile')).toMatchObject({ role: 'admin', approved: true, starts_on: '2027-01-01' })
    expect(await rpc(second, 'get_profile')).toMatchObject({ role: 'participant', approved: false, starts_on: null })
    sql(`delete from auth.users where id = '${first.id}'`)
    expect(await rpc(createUser('Dritte'), 'get_profile')).toMatchObject({ role: 'participant', approved: false })
  })

  it('vergibt die Admin-Rolle bei gleichzeitigen Registrierungen genau einmal', async () => {
    const service = serviceClient()
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) =>
      service.auth.admin.createUser({ email: `race${i}@example.com`, password: 'passwort123', email_confirm: true })))
    expect(results.filter((r) => r.error)).toEqual([])
    expect(sql(`select count(*) from public.profiles where role = 'admin'`)).toBe('1')
    expect(sql('select count(*) from public.profiles')).toBe('8')
  })

  it('wartet bei Bestätigungspflicht mit der Admin-Rolle auf die Bestätigung', () => {
    const insert = (n: number) => sql(`insert into auth.users (id, aud, role, email) values ('00000000-0000-4000-8000-00000000000${n}', 'authenticated', 'authenticated', 'u${n}@example.com')`)
    insert(1); insert(2)
    expect(sql('select count(*) from public.profiles where approved')).toBe('0')
    sql(`update auth.users set email_confirmed_at = now() where email = 'u2@example.com'`)
    sql(`update auth.users set email_confirmed_at = now() where email = 'u1@example.com'`)
    expect(sql(`select string_agg(id::text, ',') from public.profiles where role = 'admin'`)).toBe('00000000-0000-4000-8000-000000000002')
  })

  it.each([
    ['  Max   Muster ', 'Max Muster'], ['', 'Teilnehmer'], ['A', 'Teilnehmer'], ['x'.repeat(60), 'x'.repeat(40)], ['O\'Neil <b>', 'O\'Neil <b>'],
  ])('bereinigt den Namen %j', async (raw, expected) => {
    expect(await rpc(createUser(raw), 'get_profile')).toMatchObject({ display_name: expected })
  })

  it('prüft Namensänderungen', async () => {
    const u = createUser()
    await rpc(u, 'update_display_name', { p_name: '  Neuer  Name ' })
    expect(await rpc(u, 'get_profile')).toMatchObject({ display_name: 'Neuer Name' })
    for (const p_name of ['', ' a ', 'x'.repeat(41)]) await expect(rpc(u, 'update_display_name', { p_name })).rejects.toThrow('invalid_name')
  })
})
