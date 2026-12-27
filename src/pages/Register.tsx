import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { AuthLayout, footLink } from '@/components/auth/AuthLayout'
import { PasswordField } from '@/components/auth/PasswordField'
import { checkEmail, checkName, checkPassword, safeFrom } from '@/components/auth/rules'
import { useForm } from '@/components/auth/useForm'
import { Button, Field, LinkButton, Notice } from '@/components/ui'
import { useApp } from '@/state/app'

export default function Register() {
  const { api, session } = useApp()
  const { state } = useLocation()
  const [mail, setMail] = useState<string | null>(null)
  const f = useForm({ name: '', email: '', password: '' }, { name: checkName, email: checkEmail, password: checkPassword }, async (v) => {
    const { needsConfirmation } = await api.signUp(v.name.trim(), v.email.trim(), v.password)
    if (needsConfirmation) setMail(v.email.trim())
  })
  if (session) return <Navigate to={safeFrom(state)} replace />
  if (mail) return (
    <AuthLayout title="Bestätige deine E-Mail" intro={<p role="status">Wir haben einen Link an <strong className="break-all text-ink">{mail}</strong> geschickt. Öffne ihn, dann ist dein Konto aktiv.</p>}>
      <p className="mb-6 text-mute">Nichts angekommen? Schau im Spam-Ordner nach. Falls du mit dieser Adresse schon ein Konto hast, melde dich einfach an.</p>
      <LinkButton to="/login">Zur Anmeldung</LinkButton>
    </AuthLayout>
  )
  return (
    <AuthLayout title="Sei dabei" intro="365 Tage. Jeden Tag ein Liegestütz mehr."
      footer={<Link to="/login" state={state} className={footLink}>Ich habe schon ein Konto</Link>}>
      <form {...f.form} className="space-y-4">
        {f.failure && <Notice tone="error">{f.failure}</Notice>}
        <Field label="Anzeigename" autoComplete="nickname" maxLength={40} required {...f.field('name')} />
        <Field label="E-Mail" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" required {...f.field('email')} />
        <PasswordField label="Passwort" autoComplete="new-password" ramp required {...f.field('password')} />
        <Button type="submit" busy={f.busy} className="w-full">{f.busy ? 'Konto wird erstellt' : 'Konto erstellen'}</Button>
      </form>
    </AuthLayout>
  )
}
