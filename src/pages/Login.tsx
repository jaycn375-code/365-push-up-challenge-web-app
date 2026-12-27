import { Link, Navigate, useLocation } from 'react-router-dom'
import { AuthLayout, footLink } from '@/components/auth/AuthLayout'
import { PasswordField } from '@/components/auth/PasswordField'
import { checkEmail, safeFrom } from '@/components/auth/rules'
import { useForm } from '@/components/auth/useForm'
import { Button, Field, Notice } from '@/components/ui'
import { useApp } from '@/state/app'

export default function Login() {
  const { api, session } = useApp()
  const { state } = useLocation()
  const f = useForm({ email: '', password: '' }, { email: checkEmail, password: (v) => (v ? undefined : 'Gib dein Passwort ein.') }, (v) => api.signIn(v.email.trim(), v.password))
  if (session) return <Navigate to={safeFrom(state)} replace />
  return (
    <AuthLayout title="Weiter geht’s" intro="Melde dich mit deiner E-Mail an."
      footer={<><Link to="/passwort-vergessen" className={footLink}>Passwort vergessen</Link><Link to="/registrieren" state={state} className={footLink}>Konto erstellen</Link></>}>
      <form {...f.form} className="space-y-4">
        {f.failure && <Notice tone="error">{f.failure}</Notice>}
        <Field label="E-Mail" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" required {...f.field('email')} />
        <PasswordField label="Passwort" autoComplete="current-password" required {...f.field('password')} />
        <Button type="submit" busy={f.busy} className="w-full">{f.busy ? 'Du wirst angemeldet' : 'Anmelden'}</Button>
      </form>
    </AuthLayout>
  )
}
