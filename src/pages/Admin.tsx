import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { MembersTab, isWaiting } from '@/components/admin/MembersTab'
import { PenaltiesTab } from '@/components/admin/PenaltiesTab'
import { ReviewTab } from '@/components/admin/ReviewTab'
import { SettingsTab } from '@/components/admin/SettingsTab'
import { useLoad } from '@/components/admin/useLoad'
import { cx } from '@/components/ui'
import { useApp } from '@/state/app'

type Tab = 'review' | 'penalties' | 'members' | 'settings'
const TABS: { id: Tab; label: string }[] = [{ id: 'review', label: 'Prüfung' }, { id: 'penalties', label: 'Strafen' }, { id: 'members', label: 'Teilnehmer' }, { id: 'settings', label: 'Einstellungen' }]

export default function Admin() {
  const { api, clock } = useApp()
  const [tab, setTab] = useState<Tab>('review')
  const pending = useLoad(() => api.adminListSubmissions('pending'), clock)
  const members = useLoad(() => api.adminListProfiles(), clock)
  const refs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({})
  const id = useId()
  const open = pending.data?.length ?? 0, waiting = members.data?.filter(isWaiting).length ?? 0
  const badge: Partial<Record<Tab, { n: number; text: string }>> = { review: { n: open, text: 'zu prüfen' }, members: { n: waiting, text: 'warten auf Freischaltung' } }
  const select = (t: Tab) => { setTab(t); refs.current[t]?.scrollIntoView({ block: 'nearest', inline: 'center' }) }
  const keys = (e: KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.id === tab)
    const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null
    if (n === null) return
    e.preventDefault()
    const t = TABS[(n + TABS.length) % TABS.length]!.id
    select(t); refs.current[t]?.focus()
  }
  const status = [open > 0 && (open === 1 ? '1 Video wartet auf deine Prüfung.' : `${open} Videos warten auf deine Prüfung.`), waiting > 0 && (waiting === 1 ? '1 Person wartet auf Freischaltung.' : `${waiting} Personen warten auf Freischaltung.`)].filter(Boolean).join(' ')
  return (
    <>
      <h1 className="display text-[clamp(2.1rem,6vw,3.6rem)]">Verwaltung</h1>
      <p className="mt-3 min-h-6 text-mute">{pending.data && members.data ? status || 'Gerade ist nichts zu tun.' : ''}</p>
      <div className="-mx-[18px] mb-8 mt-6 overflow-x-auto border-b border-line [scrollbar-width:none] sm:mx-0">
        <div role="tablist" aria-label="Bereiche der Verwaltung" onKeyDown={keys} className="flex w-max min-w-full px-[6px] sm:gap-3 sm:px-0">
          {TABS.map((t) => {
            const b = badge[t.id], on = tab === t.id
            return (
              <button key={t.id} ref={(el) => { refs.current[t.id] = el }} type="button" role="tab" id={`${id}-${t.id}`} aria-selected={on} aria-controls={`${id}-panel`} tabIndex={on ? 0 : -1} onClick={() => select(t.id)}
                className={cx('relative flex min-h-13 items-center gap-2 whitespace-nowrap px-3 text-[15px] font-semibold transition-colors -outline-offset-4 sm:px-4 sm:text-base', on ? 'text-ink after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-full after:bg-violet after:shadow-[0_0_16px_2px_rgb(139_61_255/0.8)]' : 'text-mute hover:text-ink')}>
                {t.label}{!!b?.n && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-violet px-1.5 text-[13px] tabular-nums text-white">{b.n}<span className="sr-only"> {b.text}</span></span>}
              </button>)
          })}
        </div>
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`}>
        <h2 className="sr-only">{TABS.find((t) => t.id === tab)!.label}</h2>
        {tab === 'review' && <ReviewTab pending={pending} />}
        {tab === 'penalties' && <PenaltiesTab />}
        {tab === 'members' && <MembersTab list={members} />}
        {tab === 'settings' && <SettingsTab />}
      </div>
    </>
  )
}
