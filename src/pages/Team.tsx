import { useMemo, useState } from 'react'
import { LoadError, Segmented } from '@/components/admin/parts'
import { useLoad } from '@/components/admin/useLoad'
import { Lane } from '@/components/team/Lane'
import { rankMembers, type SortKey } from '@/components/team/rank'
import { TodayGate } from '@/components/team/TodayGate'
import { CountUp, Loader } from '@/components/ui'
import { pushupsThrough, TOTAL_PUSHUPS } from '@/lib/challenge'
import { num } from '@/lib/format'
import { useApp } from '@/state/app'

export default function Team() {
  const { api, clock, profile } = useApp()
  const { data: team, error, reload } = useLoad(() => api.getTeam(), clock)
  const [sort, setSort] = useState<SortKey>('pushups')
  const lanes = useMemo(() => rankMembers(team ?? [], sort), [team, sort])
  const title = <h1 className="display text-[clamp(2.1rem,6vw,3.6rem)]">Team</h1>
  if (!team || !clock) return <>{title}<div className="mt-6">{error ? <LoadError error={error} retry={() => void reload()} /> : <Loader label="Team wird geladen" />}</div></>

  const { phase, day_number: day } = clock
  const total = team.reduce((a, m) => a + m.pushups, 0)
  const done = team.filter((m) => m.today_done).length
  const n = team.length
  const full = sort === 'streak' ? day : pushupsThrough(day)
  const people = n === 1 ? 'Eine Person' : `${n} Leute`
  const gate = phase === 'before' ? (n === 1 ? 'Bisher bist nur du dabei.' : `${n} Leute stehen bereit.`)
    : phase === 'active' ? (n > 0 && done === n ? 'Alle haben heute eingereicht.' : `${done} von ${n} ${done === 1 ? 'hat' : 'haben'} heute eingereicht.`)
      : 'Jeder Pfeiler zeigt, wie viele der 365 Tage akzeptiert wurden.'
  return (
    <>
      {error && <div className="mb-6"><LoadError error={error} retry={() => void reload()} /></div>}
      <section className="grid gap-x-16 gap-y-9 lg:grid-cols-[1.1fr_1fr] lg:items-end">
        <div>
          {title}
          <CountUp value={total} className="figure mt-6 block text-[clamp(4rem,19vw,8.5rem)]" />
          <p className="mt-2 text-lg">{phase === 'before' ? 'Liegestütze. Ab dem 1. Januar 2027 wächst diese Zahl.' : 'Liegestütze habt ihr gemeinsam geschafft.'}</p>
          <p className="mt-1 text-mute">{people}, Jahresziel {num(n * TOTAL_PUSHUPS)}. Gezählt werden akzeptierte Tage.</p>
        </div>
        <div>
          <TodayGate team={team} myId={profile?.id} phase={phase} />
          <p className="mt-6 text-center font-medium">{gate}</p>
        </div>
      </section>
      <section aria-labelledby="bahnen" className="mt-14 lg:mt-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="bahnen" className="display text-3xl">{phase === 'before' ? 'An der Startlinie' : 'Die Bahnen'}</h2>
            <p className="mt-2 max-w-xl text-mute">{phase === 'before' ? 'Alle beginnen bei null. Am 1. Januar 2027 geht es los.'
              : sort === 'pushups' ? `Am Ende der Bahn liegen ${num(full)} Liegestütze: jeder Tag bis ${phase === 'finished' ? 'zum Schluss' : 'heute'} akzeptiert.`
                : `Am Ende der Bahn: ${num(day)} ${day === 1 ? 'Tag' : 'Tage'} ohne Lücke.`}</p>
          </div>
          {phase !== 'before' && n > 1 && <Segmented label="Sortieren nach" value={sort} onChange={setSort} options={[{ value: 'pushups', label: 'Liegestütze' }, { value: 'streak', label: 'Serie' }]} />}
        </div>
        {n ? <ol className="relative isolate mt-5 divide-y divide-line/60">{lanes.map((m, i) => <Lane key={m.id} m={m} index={i} sort={sort} full={full} me={m.id === profile?.id} phase={phase} />)}</ol>
          : <p className="mt-6 text-mute">Noch ist niemand freigeschaltet.</p>}
      </section>
    </>
  )
}
