import { createHmac, randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { inject } from 'vitest'
import { sql } from './db'

export const env = inject('status')
const options = { auth: { persistSession: false, autoRefreshToken: false } }
export const anon = () => createClient(env.API_URL, env.ANON_KEY, options)

export const serviceClient = () => createClient(env.API_URL, env.SERVICE_ROLE_KEY, options)

/** Gültiges Zugriffstoken ohne Login, damit das Anmeldelimit die Suite nicht bremst. */
export function token(id: string): string {
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const exp = Math.floor(Date.now() / 1000) + 3600
  const body = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: id, role: 'authenticated', aud: 'authenticated', exp })}`
  return `${body}.${createHmac('sha256', env.JWT_SECRET).update(body).digest('base64url')}`
}

export interface User { id: string; sb: SupabaseClient; token: string }
export function client(id: string): User {
  const jwt = token(id)
  return { id, token: jwt, sb: createClient(env.API_URL, env.ANON_KEY, { ...options, global: { headers: { Authorization: `Bearer ${jwt}` } } }) }
}

export function wipe() {
  sql(`delete from auth.users;
       update public.settings set penalty_cents = null, week_penalty_cents = null, video_retention_days = 14, admin_claimed = false`)
}

/** Legt einen Nutzer wie bei der Registrierung an; der Profil-Trigger läuft mit. */
export function createUser(name = 'Test Person', meta: Record<string, unknown> = {}): User {
  const id = randomUUID()
  const json = JSON.stringify({ display_name: name, ...meta }).replaceAll("'", "''")
  sql(`insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at)
       values ('00000000-0000-0000-0000-000000000000', '${id}', 'authenticated', 'authenticated', '${id}@example.com', '${json}', now(), now(), now())`)
  return client(id)
}

export async function rpc<T = unknown>(u: { sb: SupabaseClient }, fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await u.sb.rpc(fn, args)
  if (error) throw new Error(error.code === 'P0001' ? error.message : `${error.code}: ${error.message}`)
  return data as T
}

/** Kleinster gültiger MP4-Kopf (ftyp + leeres mdat). */
export const MP4 = Buffer.concat([Buffer.from('0000001866747970', 'hex'), Buffer.from('mp42'), Buffer.alloc(4), Buffer.from('mp42isom'),
  Buffer.from('00000008', 'hex'), Buffer.from('mdat')])

export const upload = (u: { sb: SupabaseClient }, path: string, body: Buffer = MP4, contentType = 'video/mp4') =>
  u.sb.storage.from('proofs').upload(path, body, { contentType })

export const begin = (u: User) => rpc<{ id: string; path: string }>(u, 'begin_submission', { p_mime: 'video/mp4', p_size: MP4.length })

export async function submit(u: User) {
  const r = await begin(u)
  const { error } = await upload(u, r.path)
  if (error) throw error
  await rpc(u, 'complete_submission', { p_id: r.id })
  return r
}
