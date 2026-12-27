import type { CalendarDay, Clock, DayStatus } from '@/api/types'
import { num } from '@/lib/format'

export const STATUSES: DayStatus[] = ['accepted', 'submitted', 'in_review', 'open', 'rejected', 'penalty', 'not_started']
export const MONTH_NAMES = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']

export const pushups = (n: number) => `${num(n)} ${n === 1 ? 'Liegestütz' : 'Liegestütze'}`
export const daysWord = (n: number) => `${num(n)} ${n === 1 ? 'Tag' : 'Tage'}`

/** Pfeiler je Status: Körper und Lichtkante. Dieselbe Zeichnung in Jahresrampe, Kalenderzelle und Legende. */
export const PILLAR: Record<DayStatus, { body: string; cap: string }> = {
  accepted: { body: '#8b3dff', cap: '#6ff2c0' },
  submitted: { body: '#6a4a9e', cap: '#d9c2ff' },
  in_review: { body: '#7a5c2a', cap: '#ffc861' },
  open: { body: '#8f889e', cap: '#ffffff' },
  rejected: { body: '#5c2434', cap: '#ff6b81' },
  penalty: { body: '#c23b54', cap: '#ff9aaa' },
  not_started: { body: '#2b2440', cap: '#4a4160' },
}

export const byMonth = (days: CalendarDay[]) => {
  const out: CalendarDay[][] = Array.from({ length: 12 }, () => [])
  for (const d of days) out[+d.day.slice(5, 7) - 1]?.push(d)
  return out
}
/** Tagesnummer, die als „heute“ gilt; 0 außerhalb der laufenden Challenge. */
export const todayNumber = (c: Clock) => (c.phase === 'active' ? c.day_number : 0)
/** Der Server nimmt nur für heute Videos an: solange keins da ist oder das letzte abgelehnt wurde, auch wenn dafür schon eine Strafe gebucht ist. */
export const canSubmit = (d: CalendarDay, today: number) =>
  d.day_number === today && (d.status === 'open' || d.status === 'rejected' || d.status === 'penalty')
