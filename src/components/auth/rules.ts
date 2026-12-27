export const MIN_PASSWORD = 8
export const checkEmail = (v: string) => (/^\S+@\S+\.\S+$/.test(v.trim()) ? undefined : v.trim() ? 'Prüfe die E-Mail-Adresse, sie ist unvollständig.' : 'Gib deine E-Mail-Adresse ein.')
export const checkPassword = (v: string) => (v.length >= MIN_PASSWORD ? undefined : v ? `Noch ${MIN_PASSWORD - v.length} Zeichen, dann passt es.` : 'Wähle ein Passwort.')
export const checkName = (v: string) => { const n = v.trim().length; return n < 2 ? 'Der Name braucht mindestens 2 Zeichen.' : n > 40 ? 'Der Name darf höchstens 40 Zeichen haben.' : undefined }
/** Nur Pfade innerhalb der App, sonst die Zentrale. */
export const safeFrom = (state: unknown) => {
  const from = (state as { from?: unknown } | null)?.from
  return typeof from === 'string' && /^\/(?![/\\])/.test(from) ? from : '/dashboard'
}
