import type { TeamMember } from '@/api/types'

export type SortKey = 'pushups' | 'streak'
export interface Ranked extends TeamMember { rank: number; shared: boolean }

/** Gleicher Wert, gleicher Platz. Innerhalb eines Platzes entscheidet nur das Alphabet über die Reihenfolge. */
export function rankMembers(members: TeamMember[], key: SortKey): Ranked[] {
  const sorted = [...members].sort((a, b) => b[key] - a[key] || a.display_name.localeCompare(b.display_name, 'de') || a.id.localeCompare(b.id))
  return sorted.map((m) => ({ ...m, rank: 1 + sorted.findIndex((x) => x[key] === m[key]), shared: sorted.filter((x) => x[key] === m[key]).length > 1 }))
}
