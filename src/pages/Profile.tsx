import { Eye, EyeOff, LogOut } from 'lucide-react'
import { useId, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { Switch } from '@/components/admin/parts'
import { Button, Field, Loader, Notice, useToast } from '@/components/ui'
import { TOTAL_DAYS } from '@/lib/challenge'
import { dayLabel, initials } from '@/lib/format'
import { sound } from '@/lib/sound'
import { errorText, useApp } from '@/state/app'

const LONG = { day: 'numeric', month: 'long', year: 'numeric' } as const

function Row({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="grid gap-x-12 gap-y-5 border-t border-line py-8 md:grid-cols-[15rem_1fr]">
      <div><h2 id={id} className="text-lg font-semibold">{title}</h2>{text && <p className="mt-1 text-sm text-mute">{text}</p>}</div>
      <div className="max-w-xl">{children}</div>
    </section>
  )
}

function NameForm({ current }: { current: string }) {
  const { api, refresh } = useApp()
  const toast = useToast()
  const [name, setName] = useState(current)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const clean = name.trim().replace(/\s+/g, ' ')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const length = [...clean].length
    if (length < 2 || length > 40) { setError('Der Name braucht 2 bis 40 Zeichen.'); return }
    setBusy(true); setError(undefined)
    try { await api.updateDisplayName(clean); await refresh(); setName(clean); toast('Name gespeichert.') } catch (err) { setError(errorText(err)) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-4">
      <Field label="Anzeigename" value={name} maxLength={60} autoComplete="nickname" error={error} hint="2 bis 40 Zeichen" onChange={(e) => { setName(e.target.value); setError(undefined) }} />
      <Button type="submit" busy={busy} disabled={clean === current} className="justify-self-start max-sm:w-full">Name speichern</Button>
    </form>
  )
}

function PasswordForm({ email }: { email: string }) {
  const { api } = useApp()
  const toast = useToast()
  const [value, setValue] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (value.length < 8) { setError('Das Passwort braucht mindestens 8 Zeichen.'); return }
    setBusy(true); setError(undefined)
    try { await api.updatePassword(value); setValue(''); setVisible(false); toast('Passwort geändert.') } catch (err) { setError(errorText(err)) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-4">
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <Field label="Neues Passwort" type={visible ? 'text' : 'password'} value={value} autoComplete="new-password" error={error} hint="Mindestens 8 Zeichen" onChange={(e) => { setValue(e.target.value); setError(undefined) }} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy} disabled={!value} className="max-sm:w-full">Passwort ändern</Button>
        <Button variant="quiet" aria-pressed={visible} className="max-sm:w-full" onClick={() => setVisible((v) => !v)}>{visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}{visible ? 'Passwort verbergen' : 'Passwort anzeigen'}</Button>
      </div>
    </form>
  )
}

export default function ProfilePage() {
  const { api, profile, session, progress, clock } = useApp()
  const soundOn = useSyncExternalStore(sound.subscribe, () => sound.on)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!profile || !session) return <Loader label="Profil wird geladen" />
  const joined = new Intl.DateTimeFormat('de-DE', { ...LONG, timeZone: 'Europe/Berlin' }).format(new Date(profile.created_at))
  const late = !!profile.starts_on && !!clock && profile.starts_on > clock.start_date
  const share = Math.max(0.04, (progress?.acceptedDays ?? 0) / TOTAL_DAYS)
  const signOut = async () => { setBusy(true); setError(null); try { await api.signOut() } catch (e) { setError(errorText(e)); setBusy(false) } }
  return (
    <>
      <header className="flex items-stretch gap-5 pb-9 sm:gap-8">
        {/* Eigener Pfeiler: Füllung = akzeptierte Tage */}
        <div aria-hidden className="relative w-16 shrink-0 overflow-hidden rounded-t-md border border-b-2 border-lilac/40 border-b-white bg-violet/8 sm:w-24">
          <div className="absolute inset-x-0 bottom-0 border-t-2 border-white bg-[linear-gradient(90deg,#4a1b9c,#8b3dff_40%,#b98aff_55%,#4a1b9c)]" style={{ height: `${share * 100}%` }} />
          <span className="figure absolute inset-x-0 top-4 text-center text-2xl sm:text-4xl">{initials(profile.display_name)}</span>
        </div>
        <div className="flex min-h-36 flex-1 flex-col justify-end sm:min-h-48">
          <h1 className="display text-[clamp(1.9rem,6vw,3.6rem)] wrap-anywhere">{profile.display_name}</h1>
          <p className="mt-3 text-mute">Dabei seit {joined}{profile.role === 'admin' && ', Admin'}</p>
          {late && <p className="text-mute">Deine Challenge zählt ab dem {dayLabel(profile.starts_on!, LONG)}.</p>}
          {clock?.phase !== 'before' && progress && <p className="text-mute">{progress.acceptedDays} von {TOTAL_DAYS} Tagen akzeptiert</p>}
        </div>
      </header>
      <Row title="Name" text="So sehen dich die anderen im Team."><NameForm key={profile.display_name} current={profile.display_name} /></Row>
      <Row title="Anmeldung" text="Deine E-Mail sehen andere Teilnehmer hier nicht.">
        <p className="text-sm font-medium text-mute">E-Mail</p><p className="mb-7 mt-1 wrap-anywhere">{session.email}</p>
        <PasswordForm email={session.email} />
      </Row>
      <Row title="Klang"><Switch checked={soundOn} onChange={() => sound.toggle()} label="Soundeffekte" hint="Kurze Töne beim Tippen und wenn du etwas schaffst. Gilt nur auf diesem Gerät." /></Row>
      <Row title="Abmelden" text="Du meldest dich auf diesem Gerät ab.">
        {error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}
        <Button variant="ghost" busy={busy} onClick={() => void signOut()} className="max-sm:w-full"><LogOut className="size-4" aria-hidden />Abmelden</Button>
      </Row>
    </>
  )
}
