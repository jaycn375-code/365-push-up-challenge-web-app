import { expect, it } from 'vitest'
import type { TeamMember } from '@/api/types'
import { rankMembers } from './rank'

const m = (id: string, pushups: number, streak: number): TeamMember => ({ id, display_name: id, pushups, streak, accepted_days: 0, submitted_days: 0, today_done: false })
it('teilt Plätze bei Gleichstand und überspringt danach', () => {
  const list = [m('c', 10, 1), m('a', 10, 5), m('b', 20, 1), m('d', 3, 0)]
  expect(rankMembers(list, 'pushups').map((x) => [x.id, x.rank, x.shared])).toEqual([['b', 1, false], ['a', 2, true], ['c', 2, true], ['d', 4, false]])
  expect(rankMembers(list, 'streak').map((x) => [x.id, x.rank])).toEqual([['a', 1], ['b', 2], ['c', 2], ['d', 4]])
})
