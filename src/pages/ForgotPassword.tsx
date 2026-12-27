import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { AuthLayout, footLink } from '@/components/auth/AuthLayout'
import { checkEmail } from '@/components/auth/rules'
import { useForm } from '@/components/auth/useForm'
import { Button, Field, LinkButton, Notice } from '@/components/ui'
import { useApp } from '@/state/app'

export default function ForgotPassword() {
  const { api, session } = useApp()
  const [mail, setMail] = useState<string | null>(null)
  const f = useForm({ email: '' }, { email: checkEmail }, async (v) => { await api.requestPasswordReset(v.email.trim()); setMail(v.email.trim()) })
  if (session) return <Navigate to="/dashboard" replace />
  if (mail) return (
    <AuthLayout title="Schau in dein Postfach" intro={<p role="status">Falls es zu <strong className="break-all text-ink">{mail}</strong> ein Konto gibt, ist ein Link zum Zurücksetzen unterwegs.</p>}
      footer={<button type="button" className={footLink} onClick={() => setMail(null)}>Andere Adresse eingeben</button>}>
      <LinkButton to="/login">Zur Anmeldung</LinkButton>
    </AuthLayout>
  )
  return (
    <AuthLayout title="Passwort vergessen" intro="Wir schicken dir einen Link, mit dem du ein neues festlegst." footer={<Link to="/login" className={footLink}>Zurück zur Anmeldung</Link>}>
      <form {...f.form} className="space-y-4">
        {f.failure && <Notice tone="error">{f.failure}</Notice>}
        <Field label="E-Mail" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" required {...f.field('email')} />
        <Button type="submit" busy={f.busy} className="w-full">{f.busy ? 'Link wird angefordert' : 'Link anfordern'}</Button>
      </form>
    </AuthLayout>
  )
}
