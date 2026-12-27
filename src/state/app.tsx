import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Api, CalendarDay, Clock, Profile, Session, Settings } from '@/api/types'
import { berlinDate, progressOf, type Progress } from '@/lib/challenge'

interface AppState {
  api: Api
  session: Session | null
  clock: Clock | null
  /** Nur bei angemeldeten Nutzern gefüllt. */
  profile: Profile | null
  settings: Settings | null
  calendar: CalendarDay[] | null
  progress: Progress | null
  /** Erster Ladevorgang läuft noch. */
  loading: boolean
  error: string | null
  /** Serverzeit in ms, aus der Geräteuhr plus gemessenem Versatz. */
  serverNow: () => number
  refresh: () => Promise<void>
}

const Ctx = createContext<AppState | null>(null)
export function useApp(): AppState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp außerhalb von AppProvider')
  return v
}
export const errorText = (e: unknown) => (e instanceof Error && e.name === 'ApiError' ? e.message : 'Etwas ist schiefgelaufen. Bitte versuche es noch einmal.')

interface Data { clock: Clock | null; profile: Profile | null; settings: Settings | null; calendar: CalendarDay[] | null }
const EMPTY: Data = { clock: null, profile: null, settings: null, calendar: null }

export function AppProvider({ api, children }: { api: Api; children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [data, setData] = useState<Data>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const offset = useRef(0)
  const run = useRef(0)
  const userId = session?.user_id ?? null

  const load = useCallback(async (uid: string | null) => {
    const id = ++run.current
    try {
      const sent = Date.now()
      const clock = await api.getClock()
      if (id !== run.current) return
      offset.current = Date.parse(clock.now) - (sent + Date.now()) / 2
      setData((d) => ({ ...d, clock }))
      if (uid) {
        const profile = await api.getProfile()
        const [settings, calendar] = profile.approved ? await Promise.all([api.getSettings(), api.getCalendar()]) : [null, null]
        if (id !== run.current) return
        setData({ clock, profile, settings, calendar })
      } else setData({ ...EMPTY, clock })
      setError(null)
    } catch (e) {
      if (id === run.current) setError(errorText(e))
    } finally {
      if (id === run.current) setLoading(false)
    }
  }, [api])

  const [ready, setReady] = useState(false)
  useEffect(() => {
    let alive = true
    const apply = (s: Session | null) => { if (alive) { setSession((p) => (p?.user_id === s?.user_id && p?.email === s?.email ? p : s)); setReady(true) } }
    api.getSession().then(apply, () => apply(null))
    const off = api.onSessionChange(apply)
    return () => { alive = false; off() }
  }, [api])

  useEffect(() => { if (ready) { setLoading(true); if (!userId) setData((d) => ({ ...EMPTY, clock: d.clock })); void load(userId) } }, [ready, userId, load])
  const refresh = useCallback(() => load(userId), [load, userId])

  // Tageswechsel in Berlin und Rückkehr zum Tab laden den Serverstand neu.
  const today = data.clock?.today
  useEffect(() => {
    if (!today) return
    const check = () => { if (!document.hidden && berlinDate(new Date(Date.now() + offset.current)) !== today) void refresh() }
    const back = () => { if (!document.hidden) void refresh() }
    const t = setInterval(check, 15_000)
    document.addEventListener('visibilitychange', back)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', back) }
  }, [today, refresh])

  const serverNow = useCallback(() => Date.now() + offset.current, [])
  const progress = useMemo(() => (data.calendar && data.clock ? progressOf(data.calendar, data.clock.day_number) : null), [data.calendar, data.clock])
  // Zwischen Anmeldung und erstem Profil gilt weiter „lädt“, sonst blitzt der falsche Zustand auf.
  const pending = loading || !ready || (!!userId && !data.profile && !error)
  const value = useMemo(() => ({ api, session, ...data, progress, loading: pending, error, serverNow, refresh }), [api, session, data, progress, pending, error, serverNow, refresh])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
