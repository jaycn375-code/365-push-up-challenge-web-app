import { useEffect, useState, useSyncExternalStore } from 'react'
import { addDays, berlinDate } from '@/lib/challenge'
import { useApp } from '@/state/app'

/** Zeitpunkt, an dem in Berlin der Tag nach `iso` beginnt. Berücksichtigt Sommer- und Winterzeit. */
export function berlinMidnightAfter(iso: string) {
  const next = addDays(iso, 1), utc = Date.parse(`${next}T00:00:00Z`)
  const summer = utc - 7_200_000
  return berlinDate(new Date(summer)) === next ? summer : utc - 3_600_000
}

/** Restzeit bis zu einem Zeitpunkt, sekündlich nach Serveruhr. */
export function useSecondsUntil(target: number) {
  const { serverNow } = useApp()
  const [now, setNow] = useState(serverNow)
  useEffect(() => {
    setNow(serverNow())
    const t = setInterval(() => setNow(serverNow()), 1000)
    return () => clearInterval(t)
  }, [serverNow, target])
  return Math.max(0, Math.ceil((target - now) / 1000))
}
const p2 = (n: number) => String(n).padStart(2, '0')
export const hms = (s: number) => `${p2(Math.floor(s / 3600))}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}`

const mq = typeof matchMedia === 'function' ? matchMedia('(min-width: 1024px)') : null
export const useDesktop = () => useSyncExternalStore((f) => { mq?.addEventListener('change', f); return () => mq?.removeEventListener('change', f) }, () => !!mq?.matches)
