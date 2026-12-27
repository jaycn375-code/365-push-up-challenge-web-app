import { TIME_ZONE } from './challenge'

const nf = new Intl.NumberFormat('de-DE')
const ef = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })
export const num = (n: number) => nf.format(n)
export const euro = (cents: number) => ef.format(cents / 100)
/** Datum eines Kalendertags (YYYY-MM-DD), ohne Zeitzonenverschiebung. */
export const dayLabel = (iso: string, o: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  new Intl.DateTimeFormat('de-DE', { ...o, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
/** Zeitpunkt in Berliner Zeit. */
export const timeLabel = (iso: string) =>
  new Intl.DateTimeFormat('de-DE', { timeZone: TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) + ' Uhr'
export const bytes = (n: number) => (n >= 1e6 ? `${nf.format(Math.round(n / 1e5) / 10)} MB` : `${nf.format(Math.max(1, Math.round(n / 1e3)))} KB`)
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('')
