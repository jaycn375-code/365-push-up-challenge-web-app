import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Api } from '@/api/types'
import { berlin, resetClock, sql } from './db'
import { env, MP4, wipe } from './helpers'

/** tus nutzt unter Node Buffer statt Blob; im Browser wird das echte File übergeben. */
const video = (body: Buffer, type: string, name = '') =>
  Object.assign(Buffer.from(body), { type, name, size: body.length }) as unknown as File

async function api(): Promise<Api> {
  const { createSupabaseApi } = await import('@/api/supabase')
  return createSupabaseApi()
}

beforeAll(() => {
  vi.stubEnv('VITE_SUPABASE_URL', env.API_URL)
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', env.ANON_KEY)
  vi.stubGlobal('location', { origin: 'http://localhost:5173', href: 'http://localhost:5173/' })
  wipe()
  berlin('2027-01-05 12:00:00')
})
afterAll(() => { wipe(); resetClock(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('createSupabaseApi', () => {
  it('durchläuft Registrierung, Freischaltung, Upload, Prüfung, Strafkasse und Löschung', async () => {
    const boss = await api()
    expect(await boss.getSession()).toBeNull()
    expect(await boss.getClock()).toMatchObject({ day_number: 5, target: 5 })
    expect(await boss.signUp('Chefin', 'chefin@example.com', 'passwort123')).toEqual({ needsConfirmation: false })
    expect(await boss.getProfile()).toMatchObject({ display_name: 'Chefin', role: 'admin', approved: true })

    const user = await api()
    await user.signUp(' Max  Muster ', 'max@example.com', 'passwort123')
    const { user_id } = (await user.getSession())!
    await expect(user.getCalendar()).rejects.toMatchObject({ name: 'ApiError', code: 'not_approved' })
    await boss.adminUpdateProfile(user_id, { approved: true })
    expect((await boss.adminListProfiles()).find((p) => p.id === user_id)).toMatchObject({ display_name: 'Max Muster', approved: true, starts_on: '2027-01-05' })

    const progress: number[] = []
    // Größer als ein Block, damit die Übertragung wirklich in Teilen läuft.
    const big = Buffer.concat([MP4, Buffer.alloc(7 * 1024 * 1024, 7)])
    await user.submitVideo(video(big, 'video/webm;codecs=vp9,opus'), { onProgress: (f) => progress.push(f) })
    expect(progress.at(-1)).toBe(1)
    expect(progress.some((f) => f > 0 && f < 1)).toBe(true)
    await expect(user.submitVideo(video(MP4, 'video/mp4'), { onProgress() {} })).rejects.toMatchObject({ code: 'already_submitted' })

    const [item] = await boss.adminListSubmissions('pending')
    expect(item).toMatchObject({ user_id, display_name: 'Max Muster', day: '2027-01-05', day_number: 5, target: 5, status: 'submitted', size_bytes: big.length, has_video: true })
    await boss.adminStartReview(item.id)
    const res = await fetch(await boss.getVideoUrl(item.id))
    expect(res.headers.get('content-type')).toBe('video/webm')
    expect((await res.arrayBuffer()).byteLength).toBe(big.length)
    await boss.adminReview(item.id, 'rejected', 'Bitte ganz ins Bild', false)
    expect((await user.getCalendar())[4]).toMatchObject({ status: 'rejected', review_note: 'Bitte ganz ins Bild' })

    // Android/iPhone ohne Typangabe: Endung entscheidet
    await user.submitVideo(video(MP4, '', 'IMG_0001.MOV'), { onProgress() {} })
    await boss.adminReview(item.id, 'accepted', '', false)
    expect((await user.getCalendar())[4]).toMatchObject({ status: 'accepted', target: 5, has_video: true, review_note: null })
    expect((await user.getTeam()).find((m) => m.id === user_id)).toMatchObject({ pushups: 5, streak: 1, today_done: true })
    expect(await boss.getPublicStats()).toEqual({ participants: 2, pushups: 5, accepted_days: 1, penalty_cents: null, week_penalty_cents: null })
    expect(await boss.adminListSubmissions('pending')).toEqual([])
    expect(await boss.adminListSubmissions('reviewed')).toHaveLength(1)

    await boss.adminUpdateSettings({ penalty_cents: 500 })
    berlin('2027-01-06 12:00:00')
    expect(await user.getPool()).toMatchObject({ total_cents: 500, my_total_cents: 0 }) // die Chefin hat Tag 5 versäumt
    const [penalty] = await boss.getPenalties('all')
    await boss.adminSetPenaltyStatus(penalty.id, 'paid')
    expect(await boss.getPool()).toMatchObject({ my_paid_cents: 500, open_cents: 0 })
    await expect(user.getPenalties('all')).rejects.toMatchObject({ code: 'not_admin' })

    // Aufbewahrung: am 14. Tag noch nicht, danach das geprüfte Video
    berlin('2027-01-19 11:59:00')
    const listed = async () => (await boss.adminListExpiredVideos()).filter((v) => v.id === item.id)
    expect(await listed()).toEqual([])
    berlin('2027-01-19 12:01:00')
    expect(await listed()).toHaveLength(1)
    await expect(user.adminDeleteVideos(await boss.adminListExpiredVideos())).rejects.toMatchObject({ code: 'not_admin' })
    expect(await listed()).toHaveLength(1)
    // Enthält auch das zuvor abgelehnte, ersetzte Video
    const expired = await boss.adminListExpiredVideos()
    expect(expired.some((v) => v.id !== item.id && v.path.startsWith(user_id))).toBe(true)
    await boss.adminDeleteVideos(expired)
    expect(await boss.adminListExpiredVideos()).toEqual([])
    expect(sql(`select count(*) from storage.objects where bucket_id = 'proofs' and name like '${user_id}/%'`)).toBe('0')
    expect((await user.getCalendar())[4]).toMatchObject({ status: 'accepted', has_video: false })
    await expect(user.getVideoUrl(item.id)).rejects.toMatchObject({ code: 'video_deleted' })
  })

  it('bricht Uploads auf Wunsch ab, ohne dass der Tag zählt', async () => {
    berlin('2027-01-20 12:00:00')
    const user = await api()
    await user.signIn('max@example.com', 'passwort123')
    const ctl = new AbortController()
    const big = Buffer.alloc(20 * 1024 * 1024, 1)
    await expect(user.submitVideo(video(big, 'video/mp4'), { onProgress: () => ctl.abort(), signal: ctl.signal })).rejects.toMatchObject({ code: 'aborted' })
    expect((await user.getCalendar())[19]).toMatchObject({ status: 'open', submission_id: null })
    await user.submitVideo(video(MP4, 'video/mp4'), { onProgress() {} })
    expect((await user.getCalendar())[19].status).toBe('submitted')
  })

  it('meldet verständliche deutsche Fehler', async () => {
    const user = await api()
    await expect(user.signIn('max@example.com', 'falsch123')).rejects.toMatchObject({ code: 'invalid_credentials', message: 'E-Mail-Adresse oder Passwort ist falsch.' })
    await expect(user.signUp('Max', 'max@example.com', 'passwort123')).rejects.toMatchObject({ code: 'user_already_exists' })
    await expect(user.signUp('Max', 'neu@example.com', 'kurz')).rejects.toMatchObject({ code: 'weak_password' })
    await expect(user.signUp('M', 'neu@example.com', 'passwort123')).rejects.toMatchObject({ code: 'invalid_name' })
    await expect(user.getProfile()).rejects.toMatchObject({ code: 'not_logged_in' })
    await user.signIn('max@example.com', 'passwort123')
    await expect(user.submitVideo(video(Buffer.alloc(0), 'video/mp4'), { onProgress() {} })).rejects.toMatchObject({ code: 'empty_file' })
    await expect(user.submitVideo({ size: 51 * 1024 * 1024, type: 'video/mp4' } as File, { onProgress() {} })).rejects.toMatchObject({ code: 'too_large' })
    await expect(user.updatePassword('passwort123')).rejects.toMatchObject({ code: 'same_password' })
    vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:9')
    await expect((await api()).getClock()).rejects.toMatchObject({ code: 'network' })
    await expect((await api()).signIn('max@example.com', 'passwort123')).rejects.toMatchObject({ code: 'network' })
    vi.stubEnv('VITE_SUPABASE_URL', env.API_URL)
  })

  it('führt den Passwort-Reset über die E-Mail auf /passwort und setzt ein neues Passwort', async () => {
    const mail = env.API_URL.replace(/:\d+$/, ':54324')
    await fetch(`${mail}/api/v1/messages`, { method: 'DELETE' })
    const user = await api()
    await user.requestPasswordReset('max@example.com')
    let id = ''
    await vi.waitFor(async () => {
      const box = await (await fetch(`${mail}/api/v1/messages`)).json() as { messages: { ID: string }[] }
      id = box.messages[0].ID
    }, { timeout: 10_000, interval: 250 })
    const { HTML } = await (await fetch(`${mail}/api/v1/message/${id}`)).json() as { HTML: string }
    const link = HTML.match(/href="([^"]*verify[^"]*)"/)![1].replaceAll('&amp;', '&')
    const target = (await fetch(link, { redirect: 'manual' })).headers.get('location')!
    expect(target.startsWith('http://localhost:5173/passwort#')).toBe(true)
    const access = new URLSearchParams(target.split('#')[1]).get('access_token')!
    const { createClient } = await import('@supabase/supabase-js')
    const sb = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } })
    await sb.auth.setSession({ access_token: access, refresh_token: new URLSearchParams(target.split('#')[1]).get('refresh_token')! })
    expect((await sb.auth.updateUser({ password: 'neuespasswort' })).error).toBeNull()
    await user.signIn('max@example.com', 'neuespasswort')
    await user.signOut()
    expect(await user.getSession()).toBeNull()
  })
})
