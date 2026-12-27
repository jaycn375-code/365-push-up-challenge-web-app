import type { Api } from './types'

export const IS_DEMO = import.meta.env.VITE_DEMO === 'true'
export const IS_CONFIGURED = IS_DEMO || Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY)

/** Lädt nur das Backend, das wirklich gebraucht wird. */
export async function loadApi(): Promise<Api> {
  if (IS_DEMO) return (await import('./demo')).demoApi
  return (await import('./supabase')).createSupabaseApi()
}
