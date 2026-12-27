import { useNavigate } from 'react-router-dom'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { PasswordField } from '@/components/auth/PasswordField'
import { checkPassword } from '@/components/auth/rules'
import { useForm } from '@/components/auth/useForm'
import { Button, LinkButton, Loader, Notice, useToast } from '@/components/ui'
import { useApp } from '@/state/app'

export default function NewPassword() {
  const { api, session, loading } = useApp()
  const navigate = useNavigate()
  const toast = useToast()
  const f = useForm({ password: '' }, { password: checkPassword }, async (v) => {
    await api.updatePassword(v.password)
    toast('Neues Passwort gespeichert')
    navigate('/dashboard', { replace: true })
  })
  if (!session && loading) return <main id="inhalt"><Loader label="Link wird geprüft" /></main>
  if (!session) return (
    <AuthLayout title="Dieser Link gilt nicht mehr" intro="Links zum Zurücksetzen funktionieren einmal und nur für kurze Zeit. Fordere einfach einen neuen an.">
      <div className="flex flex-wrap gap-3"><LinkButton to="/passwort-vergessen">Neuen Link anfordern</LinkButton><LinkButton to="/login" variant="ghost">Zur Anmeldung</LinkButton></div>
    </AuthLayout>
  )
  return (
    <AuthLayout title="Neues Passwort" intro={<p>Für dein Konto <strong className="break-all text-ink">{session.email}</strong></p>}>
      <form {...f.form} className="space-y-4">
        {f.failure && <Notice tone="error">{f.failure}</Notice>}
        <input type="email" name="email" autoComplete="username" value={session.email} readOnly hidden />
        <PasswordField label="Neues Passwort" autoComplete="new-password" ramp required {...f.field('password')} />
        <Button type="submit" busy={f.busy} className="w-full">{f.busy ? 'Wird gespeichert' : 'Passwort speichern'}</Button>
      </form>
    </AuthLayout>
  )
}
