import { useEffect } from 'react'
import type { CalendarDay } from '@/api/types'
import { useCelebrate } from '@/components/cinematics/Celebration'
import { MILESTONES, TOTAL_DAYS, isDelivered } from '@/lib/challenge'

/**
 * Feiert erreichte Meilensteine und das Finale je Konto genau einmal pro Gerät.
 * Der Merker wird vor dem Feiern geschrieben, daher löst auch StrictMode nicht doppelt aus.
 */
export function useMilestones(userId: string | undefined, acceptedDays: number | undefined, last: CalendarDay | undefined) {
  const celebrate = useCelebrate()
  const finished = !!last && isDelivered(last.status)
  useEffect(() => {
    if (!userId || acceptedDays === undefined) return
    const key = `pushup-celebrated:${userId}`
    const reached = MILESTONES.filter((m) => m <= acceptedDays).at(-1) ?? 0
    try {
      const raw = localStorage.getItem(key)
      const seen = raw ? (JSON.parse(raw) as { milestone: number; finale: boolean }) : null
      const milestone = Math.max(seen?.milestone ?? 0, reached), finale = finished || !!seen?.finale
      if (seen && seen.milestone === milestone && seen.finale === finale) return
      localStorage.setItem(key, JSON.stringify({ milestone, finale }))
      if (!seen) return
      if (finale && !seen.finale) celebrate({ kind: 'finale', value: acceptedDays })
      // Der letzte Meilenstein ist das Finale selbst.
      else if (milestone > seen.milestone && !(milestone === TOTAL_DAYS && finale)) celebrate({ kind: 'milestone', value: milestone })
    } catch { /* Ohne Speicher lässt sich nicht erkennen, was schon gefeiert wurde. */ }
  }, [userId, acceptedDays, finished, celebrate])
}
