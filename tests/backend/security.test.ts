import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { berlin, resetClock, sql, sqlJson } from './db'
import { anon, begin, createUser, env, MP4, rpc, submit, upload, wipe, type User } from './helpers'

const TABLES = ['settings', 'profiles', 'submissions', 'penalties']
const PARTICIPANT: [string, Record<string, unknown>?][] = [
  ['get_settings'], ['get_calendar'], ['get_team'], ['get_pool'], ['get_penalties', { p_scope: 'mine' }],
  ['begin_submission', { p_mime: 'video/mp4', p_size: 1 }], ['complete_submission', { p_id: crypto.randomUUID() }],
  ['get_video_path', { p_id: crypto.randomUUID() }],
]
const ADMIN: [string, Record<string, unknown>?][] = [
  ['get_penalties', { p_scope: 'all' }], ['get_penalties', { p_scope: 'ALL' }], ['get_penalties', { p_scope: null }],
  ['admin_list_submissions', { p_filter: 'pending' }], ['admin_start_review', { p_id: crypto.randomUUID() }],
  ['admin_review', { p_id: crypto.randomUUID(), p_decision: 'accepted', p_note: '', p_book_penalty: false }],
  ['admin_set_penalty_status', { p_id: crypto.randomUUID(), p_status: 'paid' }], ['admin_list_profiles'],
  ['admin_update_profile', { p_id: crypto.randomUUID(), p_role: 'admin' }], ['admin_update_settings', { p_patch: { penalty_cents: 1 } }],
  ['admin_list_expired_videos'], ['admin_mark_videos_deleted', { p_ids: [] }],
]

let admin: User, a: User, b: User, pending: User
let videoA: { id: string; path: string }

beforeAll(async () => {
  wipe()
  berlin('2027-01-10 12:00:00')
  admin = createUser('Admin'); a = createUser('Anna'); b = createUser('Ben')
  pending = createUser('Wartet', { role: 'admin', approved: true, is_admin: true })
  for (const u of [a, b]) await rpc(admin, 'admin_update_profile', { p_id: u.id, p_approved: true })
  videoA = await submit(a)
})
afterAll(() => { wipe(); resetClock() })

describe('Tabellen', () => {
  it.each(TABLES)('%s ist für niemanden direkt lesbar oder schreibbar', async (table) => {
    for (const sb of [anon(), pending.sb, a.sb, admin.sb]) {
      for (const r of [
        await sb.from(table).select('*'),
        await sb.from(table).insert({}),
        await sb.from(table).update({ approved: true }).not('created_at', 'is', null),
        await sb.from(table).delete().not('created_at', 'is', null),
      ]) expect(r.error).not.toBeNull()
    }
  })

  it('hat RLS überall an und keinerlei Client-Rechte', () => {
    expect(sqlJson(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`)).toEqual([])
    expect(sqlJson(`select table_name, grantee, privilege_type from information_schema.role_table_grants
      where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC')`)).toEqual([])
  })

  it('gibt nur die vorgesehenen Funktionen frei', () => {
    const allowed = (role: string, schema: string) => sqlJson<{ proname: string }>(
      `select distinct p.proname from pg_proc p where p.pronamespace = '${schema}'::regnamespace
       and has_function_privilege('${role}', p.oid, 'execute') and has_schema_privilege('${role}', '${schema}', 'usage') order by 1`).map((r) => r.proname)
    expect(allowed('anon', 'public')).toEqual(['get_clock', 'get_public_stats'])
    expect(allowed('anon', 'private')).toEqual([])
    expect(allowed('authenticated', 'private')).toEqual(['can_read_proof', 'can_upload_proof', 'is_admin'])
  })

  it('setzt bei allen security-definer-Funktionen einen leeren search_path', () => {
    expect(sqlJson(`select proname from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
      and prosecdef and not coalesce('search_path=""' = any (proconfig), false)`)).toEqual([])
  })

  it('exponiert das Schema private nicht', async () => {
    expect((await admin.sb.schema('private' as never).rpc('book_missing_penalties' as never)).error).not.toBeNull()
  })
})

describe('Rollen', () => {
  it('ignoriert Rollenangaben in den Metadaten', async () => {
    expect(await rpc(pending, 'get_profile')).toMatchObject({ role: 'participant', approved: false })
  })
  it('lässt anon nur Uhr und öffentliche Zahlen', async () => {
    for (const [fn, args] of [['get_profile'], ...PARTICIPANT, ...ADMIN] as typeof ADMIN)
      await expect(rpc({ sb: anon() }, fn, args), fn).rejects.toThrow('42501')
    await rpc({ sb: anon() }, 'get_clock')
    const stats = await rpc<object>({ sb: anon() }, 'get_public_stats')
    expect(Object.keys(stats).sort()).toEqual(['accepted_days', 'participants', 'penalty_cents', 'pushups', 'week_penalty_cents'])
  })
  it('sperrt nicht Freigeschaltete aus', async () => {
    for (const [fn, args] of PARTICIPANT) await expect(rpc(pending, fn, args), fn).rejects.toThrow('not_approved')
    for (const [fn, args] of ADMIN) await expect(rpc(pending, fn, args), fn).rejects.toThrow(/not_approved|not_admin/)
  })
  it('verweigert Teilnehmern alle Admin-Funktionen, auch für sich selbst', async () => {
    for (const [fn, args] of ADMIN) await expect(rpc(a, fn, args), fn).rejects.toThrow('not_admin')
    await expect(rpc(a, 'admin_update_profile', { p_id: a.id, p_role: 'admin' })).rejects.toThrow('not_admin')
    await expect(rpc(a, 'admin_review', { p_id: videoA.id, p_decision: 'accepted', p_note: '', p_book_penalty: false })).rejects.toThrow('not_admin')
  })
  it('schützt den letzten Admin', async () => {
    await expect(rpc(admin, 'admin_update_profile', { p_id: admin.id, p_role: 'participant' })).rejects.toThrow('last_admin')
    await expect(rpc(admin, 'admin_update_profile', { p_id: admin.id, p_approved: false })).rejects.toThrow('last_admin')
    await rpc(admin, 'admin_update_profile', { p_id: b.id, p_role: 'admin' })
    const both = await Promise.allSettled([
      rpc(admin, 'admin_update_profile', { p_id: b.id, p_role: 'participant' }),
      rpc(b, 'admin_update_profile', { p_id: admin.id, p_role: 'participant' }),
    ])
    expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(sql(`select count(*) from public.profiles where role = 'admin' and approved`)).toBe('1')
    sql(`update public.profiles set role = case when id = '${admin.id}' then 'admin' else 'participant' end`)
  })
})

describe('Videos', () => {
  const list = async (u: User, prefix: string) => (await u.sb.storage.from('proofs').list(prefix)).data ?? []
  const folder = () => videoA.path.split('/').slice(0, 2).join('/')

  it('lassen sich nur von der eigenen Person und Admins lesen', async () => {
    for (const u of [a, admin]) {
      expect(await rpc(u, 'get_video_path', { p_id: videoA.id })).toBe(videoA.path)
      const { data } = await u.sb.storage.from('proofs').createSignedUrl(videoA.path, 60)
      expect(Buffer.from(await (await fetch(data!.signedUrl)).arrayBuffer()).equals(MP4)).toBe(true)
      expect(await list(u, folder())).toHaveLength(1)
    }
    await expect(rpc(b, 'get_video_path', { p_id: videoA.id })).rejects.toThrow('not_found')
    for (const sb of [b.sb, pending.sb, anon()]) {
      expect((await sb.storage.from('proofs').createSignedUrl(videoA.path, 60)).error).not.toBeNull()
      expect((await sb.storage.from('proofs').download(videoA.path)).error).not.toBeNull()
      expect((await sb.storage.from('proofs').list(folder())).data ?? []).toEqual([])
      expect((await sb.storage.from('proofs').list('')).data ?? []).toEqual([])
    }
    expect((await fetch(`${env.API_URL}/storage/v1/object/public/proofs/${videoA.path}`)).ok).toBe(false)
  })

  it('lassen sich nicht löschen, überschreiben oder verschieben', async () => {
    for (const u of [a, b, pending]) {
      await u.sb.storage.from('proofs').remove([videoA.path])
      expect((await u.sb.storage.from('proofs').update(videoA.path, Buffer.from('anders'), { contentType: 'video/mp4' })).error).not.toBeNull()
      expect((await u.sb.storage.from('proofs').upload(videoA.path, Buffer.from('anders'), { contentType: 'video/mp4', upsert: true })).error).not.toBeNull()
      expect((await u.sb.storage.from('proofs').move(videoA.path, `${u.id}/x.mp4`)).error).not.toBeNull()
      expect((await u.sb.storage.from('proofs').copy(videoA.path, `${u.id}/x.mp4`)).error).not.toBeNull()
    }
    expect(await list(admin, folder())).toHaveLength(1)
  })

  it('landen nur unter dem eigenen reservierten Pfad und nur als Video', async () => {
    const r = await begin(b)
    for (const [u, path] of [
      [b, `${b.id}/2027-01-10/frei.mp4`], [b, `${a.id}/2027-01-10/fremd.mp4`], [b, `${r.path}/x`], [b, 'x.mp4'],
      [a, r.path], [pending, r.path], [admin, r.path],
    ] as [User, string][]) expect((await upload(u, path)).error, path).not.toBeNull()
    expect((await upload({ sb: anon() }, r.path)).error).not.toBeNull()
    expect((await upload(b, r.path, Buffer.from('<html>'), 'text/html')).error).not.toBeNull()
    await expect(rpc(a, 'complete_submission', { p_id: r.id })).rejects.toThrow('not_found')
    await expect(rpc(b, 'complete_submission', { p_id: r.id })).rejects.toThrow('upload_incomplete')
    for (const [p_mime, p_size, code] of [['text/html', 5, 'unsupported_type'], ['video/mp4', 0, 'empty_file'], ['video/mp4', 52428801, 'too_large']] as const)
      await expect(rpc(b, 'begin_submission', { p_mime, p_size })).rejects.toThrow(code)
  })

  it('lassen sich nicht über einen zweiten, vorher begonnenen Upload austauschen', async () => {
    const r = await begin(b)
    const other = Buffer.concat([MP4, Buffer.from('ausgetauscht')])
    const headers = { Authorization: `Bearer ${b.token}`, 'x-upsert': 'false', 'Tus-Resumable': '1.0.0' }
    const enc = (s: string) => Buffer.from(s).toString('base64')
    const created = await fetch(`${env.API_URL}/storage/v1/upload/resumable`, { method: 'POST', headers: {
      ...headers, 'Upload-Length': String(other.length),
      'Upload-Metadata': `bucketName ${enc('proofs')},objectName ${enc(r.path)},contentType ${enc('video/mp4')}` } })
    expect(created.status).toBe(201)
    expect((await upload(b, r.path)).error).toBeNull()
    await rpc(b, 'complete_submission', { p_id: r.id })
    const patched = await fetch(created.headers.get('location')!, { method: 'PATCH', body: other, headers: {
      ...headers, 'Upload-Offset': '0', 'Content-Type': 'application/offset+octet-stream' } })
    expect(patched.ok).toBe(false)
    expect(await rpc(admin, 'get_video_path', { p_id: r.id })).toBe(r.path)
    // Rückhalt, falls der Austausch genau zwischen Prüfung und Abschluss doch gelänge
    sql(`update storage.objects set version = 'anders' where name = '${r.path}'`)
    await expect(rpc(admin, 'get_video_path', { p_id: r.id })).rejects.toThrow('video_changed')
    await expect(rpc(admin, 'admin_review', { p_id: r.id, p_decision: 'accepted', p_note: '', p_book_penalty: false })).rejects.toThrow('video_changed')
  })
})
