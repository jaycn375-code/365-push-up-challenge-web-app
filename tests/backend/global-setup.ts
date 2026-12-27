import { execFileSync } from 'node:child_process'
import type { TestProject } from 'vitest/node'
import { createClient } from '@supabase/supabase-js'
import { resetClock, sql, sqlJson } from './db'

declare module 'vitest' {
  export interface ProvidedContext { status: { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string; JWT_SECRET: string } }
}

export default function setup(project: TestProject) {
  const out = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  const status = JSON.parse(out)
  project.provide('status', status)
  return async () => {
    const names = sqlJson<{ name: string }>(`select name from storage.objects where bucket_id = 'proofs'`).map((o) => o.name)
    if (names.length) await createClient(status.API_URL, status.SERVICE_ROLE_KEY).storage.from('proofs').remove(names)
    sql('delete from auth.users; update public.settings set penalty_cents = null, week_penalty_cents = null, video_retention_days = 14, admin_claimed = false')
    resetClock()
  }
}
